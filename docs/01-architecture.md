# System architecture — Entre nos

Status: implementation baseline for M0–M8. Everything here runs on free tiers.

## 1. Architecture decision

**A modular monolith with a separate realtime service, and CQRS only where reads dominate.**

| Option | Verdict | Why |
| --- | --- | --- |
| Microservices per context | No | 8 contexts, one developer, one database. Network hops buy nothing at this scale. |
| Plain N-tier monolith | Partly | The HTTP side fits. The 20 Hz room loop does not fit inside a request/response pipeline. |
| **Modular monolith + realtime worker** | **Yes** | One deployable for REST, one for rooms. Modules have hard boundaries and can be split later without a rewrite. |
| CQRS everywhere | No | Only match history, leaderboards and analytics need separate read models. |
| Event sourcing | No | A match is already a deterministic function of inputs. Storing every input is the event log we need; a general ES framework is overhead. |

### 1.1 Two deployables

```
┌──────────────────────────────┐        ┌───────────────────────────────┐
│  apps/web (static, Vercel)   │        │  services/EntreNos.Api (Koyeb│
│  React 19 + Vite 8           │◀──WS──▶│  / Fly / Render free plan)    │
│  Canvas 2D world             │  REST  │  REST + room loop, 20 Hz      │
└──────────────────────────────┘        └──────────────┬────────────────┘
                                                       │ Npgsql (pooled)
                                              ┌────────▼────────┐
                                              │  Neon Postgres  │
                                              │  free tier      │
                                              └─────────────────┘
```

Vercel cannot host the room loop: a serverless function stops between requests and cannot keep a 20 Hz tick. So the client is static on Vercel and the game server runs on a free container host.

### 1.2 Why the room loop is its own process boundary

- One tick loop per process serves many rooms with a single timer. That is cheaper and more predictable than one task per room.
- A deploy or crash takes every room with it. That is acceptable: rooms are ephemeral, matches are 8 minutes long, and the protocol already survives a disconnect.
- It keeps the REST API stateless. Scale the API by adding instances; scale rooms by adding realtime nodes.

## 2. Bounded contexts

The product brief lists Habits, Learning, Focus/Screen-Time and AI Onboarding. Those belong to a habit-tracking product, not to this game. Here is the mapping we build:

| Brief context | Context in Entre nos | What it owns |
| --- | --- | --- |
| Identity | **Identity** | Guest session tokens, nickname, optional account, block list |
| Notifications | **Notifications** | Invite links, reconnect nudges; no push in v1 |
| Analytics | **Analytics** | Match events, funnel, balance metrics |
| Learning | **Progression** | Cosmetics, unlocks, match history |
| Habits | **Social** | Meetings, votes, chat, reports, moderation |
| Focus/Screen-Time | **Session limits** | Daily play-time cap for minors, room idle limits |
| AI Onboarding | **Bot fill** | Server-side bots that make a small lobby playable, plus a safety classifier for chat |
| — | **Lobby** | Room codes, settings, host, seat colours |
| — | **Match** | The simulation: roles, movement, kills, tasks, sabotages, win check |

### 2.1 Context map

```
Identity ──session──▶ Lobby ──start──▶ Match ──events──▶ Analytics
    │                   │                │
    │                   └──settings──────┘
    │                                    │
    └──blocks────────────────▶ Social ◀──┘
                                 │
                    Progression ◀┘  (match end only)
```

Rules:

- **Match never writes to the database during play.** It emits events at match end. A database outage cannot stall a match.
- **Social** owns chat and reports. Match asks Social to filter a line; Social never touches game state.
- **Lobby** owns settings. Match receives a frozen settings object at start.
- **Identity** is the only context that knows a player across rooms.

## 3. Layering (backend)

```
services/EntreNos.Api/
  Program.cs            composition root, endpoints, WS entry
  Game/                 Domain: rules, map, room state (no I/O)
    Room.cs             one match, one state machine
    MapData.cs          geometry, line of sight, collision
    Models.cs           Player, Body, TaskState, NetClient
  Realtime/             Application: tick scheduler, room registry
    RoomRegistry.cs     room lifecycle, 20 Hz loop, cleanup
  Infrastructure/       (target) Npgsql store, cache, chat filter
  Api/                  (target) REST endpoints, OpenAPI, rate limiting
```

The dependency rule: `Game` references nothing outside itself and never does I/O. That is why the rules can be tested with a plain object and a fake clock.

| Layer | May depend on | Must not |
| --- | --- | --- |
| Domain (`Game`) | BCL only | HTTP, DB, clock, randomness from the environment |
| Application (`Realtime`) | Domain | HTTP details, SQL |
| API | Application, Domain | SQL strings, business rules |
| Infrastructure | Domain interfaces | API types |

The tick loop is the composition point: it advances rooms and never blocks on a socket. Socket writes go through a per-client channel, so a slow peer cannot stall a room.

## 4. Sequence diagrams

### 4.1 Join and onboarding

```
Player        Web            API              Lobby            Match
  │  open /     │              │                │                │
  │────────────▶│ GET /api/map │                │                │
  │             │─────────────▶│                │                │
  │             │◀── map JSON ─│                │                │
  │  create     │              │                │                │
  │────────────▶│ POST /api/rooms               │                │
  │             │─────────────▶│ create room ──▶│                │
  │             │◀── {code} ───│                │                │
  │             │ WS /ws?room&name              │                │
  │             │─────────────▶│ accept ───────▶│ seat, colour   │
  │             │◀─ welcome ───│                │                │
  │             │◀─ lobby ─────│◀── broadcast ──│                │
  │  start (host)│             │                │                │
  │────────────▶│ {t:start} ──▶│───────────────▶│ assign roles ─▶│
  │             │◀─ start ─────│                │                │
  │             │◀─ snap 10 Hz─│◀───────────────┼────────────────│
```

Notes: no account is required. The session id is a random 8-hex string held by the socket. An optional account adds a signed cookie and history.

### 4.2 Task check-in (the "habit check-in" flow)

```
Client                     Server (Room)                  Neon
  │ press Use near task        │                             │
  │ minigame runs locally      │                             │
  │ {t:taskDone, id}          │                             │
  │──────────────────────────▶│ validate:                   │
  │                           │  phase=play, alive, not imp │
  │                           │  owns task, not done        │
  │                           │  distance ≤ 2.2             │
  │                           │ mark done, tasksDone++      │
  │◀── {t:taskOk} ────────────│ check task-win             │
  │◀── snap (taskBar) ────────│                             │
  │                           │ at match end ──────────────▶│ INSERT match_result
```

The local minigame is cosmetic. The server accepts the completion only if the player is standing at the task. That stops "complete every task from the cafeteria".

### 4.3 Sabotage enforcement sync (the "weekend lock" flow)

```
Impostor       Server                     All clients
  │ {t:sabotage}│                            │
  │────────────▶│ check phase, role, cooldown │
  │             │ lightsUntil = now + 30 s    │
  │             │────────────────────────────▶│ event: sabotage
  │             │                            │ vision drops to 3.2
  │             │  every tick: timer check    │
  │             │  at 0: broadcast restore    │
  │             │────────────────────────────▶│ event: sabotage over
  │             │                            │
  │             │ critical variant (reactor): │
  │             │ at 0 → match over, impostor win
```

The timer is server time only. A client that changes its clock changes nothing.

### 4.4 Offline and reconnect sync

```
Player (lost link)      Server                       Neon
  │  socket close            │                          │
  │                          │ mark frozen 45 s          │
  │                          │ keep body, no actions     │
  │  reopen, same token      │                          │
  │─────────────────────────▶│ token → player            │
  │                          │ if frozen: unfreeze       │
  │◀── welcome + snapshot ───│                          │
  │◀── start (role, tasks) ──│                          │
  │                          │ 45 s no return: death     │
```

v1 keeps a reconnect window of 45 s. A reconnect inside the window restores the player. Outside it, the player is dead and the round continues.

### 4.5 Bot conversation (AI onboarding)

```
Host            Server                 Bot brain
  │ bots: on       │                      │
  │───────────────▶│ spawn 6 bots         │
  │ start          │ assign roles         │
  │───────────────▶│─────────────────────▶│ crew: pick task, walk, dwell 2.5 s
  │                │◀── move/task intent ─│ imp: seek nearest crew, kill
  │                │                      │ meeting: vote skip after 4 s
  │                │ filter chat lines ──▶│ preset quick chat only
```

v1 bots are server-side actors with no LLM. The "AI" in the brief is applied as **bot backfill** (so 2 friends can play) and as a **chat classifier** for the safety queue. A free-tier model (Groq, Gemini free) is used offline in batch, never in the match loop.

## 5. Scalability

### 5.1 Units

| Unit | Bound by | Scale by |
| --- | --- | --- |
| HTTP API | requests/s | add stateless instances behind the host's load balancer |
| Room | 15 players, 20 Hz | add realtime nodes |
| Database | connections, writes at match end | pool, batch, read replicas (paid) |

### 5.2 Consistent hashing for room placement

Rooms are sticky: all players in a room must reach the same node. The gateway maps `hash(roomCode) → node` on a 256-slot ring.

```
slot = fnv1a(roomCode) % 256
node = ring[first vnode >= slot]        (clockwise)
```

- Adding a node moves about `1/N` of rooms; those rooms are drained, not killed: stop new joins, let the match finish, close.
- Room codes are random, so the ring stays balanced without a coordinator.
- In v1 there is one realtime node. The ring exists in code and in the deploy config so scale-out is a config change, not a rewrite.

### 5.3 Sharding

| Data | Shard key | Why |
| --- | --- | --- |
| Match results | `created_at` (monthly partitions) | Append-only, queried by date |
| Player profiles | `player_id` | Single-row reads |
| Analytics events | `created_at` | Write-heavy, batch-read |

No sharding in v1: Neon free tier holds millions of rows. Partitioning is a migration, not a schema rewrite, because every table has a natural time column.

### 5.4 Service discovery

- Vercel and the container host give stable hostnames. DNS is the registry.
- `GET /api/health` returns `{status, rooms, tps, version}`. The platform probes it every 30 s.
- The client discovers the realtime host from a single `GET /api/config` (or a build-time env var). No client ever hard-codes a node.
- Inside a node, modules talk through interfaces. There is no service mesh and no need for one yet.

## 6. Reliability

| Concern | Design |
| --- | --- |
| Timeouts | HTTP client 3 s, WebSocket idle 30 s, task request 5 s |
| Retries | Only idempotent calls: 3 tries, exponential 200/600/1800 ms with jitter |
| Circuit breaker | Open after 5 failures in 30 s; half-open probe after 20 s; per dependency |
| Bulkhead | Room loop never awaits network or DB; sockets have their own send queues with a 256-frame cap |
| Graceful drain | SIGTERM → stop joins, finish match, flush results, close |
| Backpressure | Slow client: drop snapshots, never input. 256-frame queue cap |
| Failure of Neon | Match continues in memory; results queue and retry; UI shows "history unavailable" |
| Failure of one room | The loop catches per-room exceptions; the room is reset to lobby with an error frame |

## 7. Idempotency, feature flags, alerting

- **Idempotency keys** on POST (see `02-api.md`). A retried `POST /api/v1/matches/{id}/result` writes once.
- **Feature flags** live in a `feature_flags` table plus an in-memory snapshot refreshed every 30 s (`IMemoryCache`, 30 s TTL). Flags: `hide_n_seek`, `free_chat`, `bots`, `new_map`, `tournament_banner`. Default off, evaluated server-side; the client receives the resolved set in `/api/config`.
- **Alerting (free):** health probe on the host, UptimeRobot free monitor on `/api/health` every 5 min, Better Stack free log drain, GitHub issue created by a workflow when the probe fails 3 times. Alert routes: email + Discord webhook.
- **Secrets:** never in code or the repo. Owners: GitHub Actions secrets (CI), Vercel env vars (client build), host env vars (server), Neon connection string as a host secret. Optional manager: Infisical free or Doppler free. Azure Key Vault is not free, so it is not used here.
- **Auto-scaling:** Vercel scales the static client by default. The realtime host scales on CPU > 65% for 3 min: min 1, max 3 on the free plan; beyond that, add nodes manually through the ring config. Room count, not player count, is the scaling signal.

## 8. Caching

`IMemoryCache` on the API node:

| Key | TTL | Invalidate on |
| --- | --- | --- |
| `map:lanave:v1` | ∞ | restart only (immutable file) |
| `flags:all` | 30 s | TTL only |
| `leaderboard:weekly:{n}` | 60 s | TTL only |
| `profile:{playerId}` | 5 min | write-through on update |
| `room:{code}:exists` | 10 s | room close |

Never cache: role assignment, live room state, votes. Those are security-relevant.

## 9. Free-tier service choices

| Need | Service | Free tier | Notes |
| --- | --- | --- | --- |
| Client hosting | **Vercel Hobby** | 100 GB bandwidth | Static Vite build, preview per PR |
| Realtime + API | **Koyeb** (or Fly.io / Render free) | 1 web service, 512 MB | Long-lived process, WS supported |
| Database | **Neon Free** | 0.5 GB, autosuspend | Branch per PR for schema tests |
| CI | **GitHub Actions** | 2,000 min public repo | Build, test, SAST, preview |
| Error tracking | **Sentry free** | 5k events/mo | Client + server |
| Uptime | **UptimeRobot free** | 50 monitors | `/api/health` |
| Logs | **Better Stack free** | 1 GB/mo | NDJSON drain |
| Feature flags | own table + `IMemoryCache` | — | no vendor needed |
| Secrets | GitHub + Vercel + host env | — | Infisical free optional |
| Container image | **GHCR** | free for public | one image per release |
| Screenshots/visual QA | Playwright in CI | — | no vendor |

## 10. Trade-offs we accept

1. **In-memory rooms.** A restart drops open matches. Acceptable for 8-minute games; documented, and the client recovers to the lobby.
2. **One loop for all rooms.** A pathological room can delay others by milliseconds. Mitigated by per-room try/catch and a slow-room log line.
3. **Per-client snapshot filtering is O(players²) per room.** 15² = 225 distance checks at 10 Hz. That is nothing. It becomes a cost only above ~100 players per room, which is not the game.
4. **No Redis.** Rate limits and cache are per node. With more than one API node, limits are approximate. That is fine for a party game; the strict limits are on the room socket, which is single-node anyway.
5. **JSON on the wire.** MessagePack would cut bytes ~40%. Not worth the debugging cost at 10 Hz and 15 players; revisit only if a mobile profile shows a problem.
