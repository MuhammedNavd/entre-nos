# Entre nos

A complete browser social-deduction game for 4–15 players. Crewmates finish tasks. Impostors kill, vent, sabotage and lie. Meetings and votes decide who leaves the ship.

The name means “between us” in Portuguese. This is a standalone codebase with its own git history. It uses no other project in this workspace.

© 2026 Naveeduuu. Powered by MDN.

## What is in v1.0

- **One map, La Nave**: 14 rooms, 18 corridors, 17 tasks, 2 vent networks, Admin table and MedBay Vitals.
- **Full match loop**: lobby → role reveal → play → report or emergency meeting → discussion → vote → eject → win/lose → lobby.
- **Tasks**: common, long and short types; eight minigames (wires, swipe card, keypad, sequence, slider, targets, hold, scan).
- **Four sabotages**: lights, reactor, oxygen and communications. Reactor and O₂ are critical and end the match if the crew is too slow.
- **Host settings**: impostor count, ejects, emergency meetings, times, speed, vision, kill cooldown and distance, task bar mode, visual tasks, task mix and anonymous votes. Every value is validated on the server.
- **Meetings**: named or anonymous votes, skip, ties, one vote per player, ghost chat, eject reveal and a full ejection animation.
- **Ghosts**: pass through walls, see all roles, chat only with other ghosts.
- **Bots** for testing with fewer than four people, plus an idle-player helper for UI tests.
- **Built-in manual** in the **How to play** tab, and a markdown copy in [docs/08-manual.md](docs/08-manual.md).
- **Server-authoritative**: 20 Hz simulation, 10 Hz filtered snapshots. The browser never decides a kill, task, vote or win.

## Stack

| Part | Tech | Where |
| --- | --- | --- |
| Client | React 19, Vite 8, TypeScript, Canvas 2D | `apps/web`, static on Vercel |
| Server | .NET 10 minimal API, raw WebSockets, no NuGet packages | `services/EntreNos.Api`, container host |
| Map | one JSON file shared by both sides | `shared/lanave.json` |
| Tests | Node E2E over a real socket | `scripts/smoke.mjs` |

Rooms live in memory. There is no account system or database in v1.0; the designs for them are in `docs/`.

## Run locally

You need the **.NET 10 SDK**, **Node 22+** and **Bun**.

```bash
# terminal 1 — server
cd services/EntreNos.Api
ASPNETCORE_URLS=http://127.0.0.1:5180 dotnet run

# terminal 2 — client
cd apps/web
bun install
bun run dev
```

Open <http://127.0.0.1:5174>. Vite proxies `/api` and `/ws` to port 5180. No CORS setup is needed in development.

To play on one origin, build the client. The server then serves `apps/web/dist`:

```bash
cd apps/web && bun run build
cd ../../services/EntreNos.Api && ASPNETCORE_URLS=http://127.0.0.1:5180 dotnet run -c Release
```

Open <http://127.0.0.1:5180>.

## How to play

1. Type a name. Press **Create room**. Share the six-letter code or the invite link.
2. The host can fill empty seats with bots, change the settings, then press **Start match**.
3. Move with **WASD** or the arrow keys. On touch, use the joystick.

| Key | Action |
| --- | --- |
| `W A S D` | Move |
| `E` | Use a task or repair point |
| `R` | Report a body |
| `Q` | Kill (impostor) |
| `F` | Enter or leave a vent (impostor) |
| `G` | Sabotage menu (impostor) |
| `M` | Ship map |
| `Esc` | Game menu |

The full rules, role guides, sabotage table, settings list, map notes and fair-play rules are in the **How to play** tab in the game.

## Check it

With the server running on 5180:

```bash
node scripts/smoke.mjs
```

The test creates a room, joins four players, starts a match, and checks roles, task counts, fake impostor tasks, task range rejection, lights sabotage, emergency cooldown, meeting, voting and the return to play. It exits with code 1 on the first failure.

```bash
cd services/EntreNos.Api && dotnet build -c Release -warnaserror
cd apps/web && bun run build
```

## Intro video

`marketing/intro.html` is a 20-second vertical intro (1080 × 1920) with the ship, the crew, one liar, a kill and the end card. Record it again with:

```bash
node scripts/record-intro.mjs
```

This writes `marketing/entre-nos-intro.webm` with headless Chrome. Set `CHROME` if Chrome is not at the default Windows path. Open `marketing/intro.html?t=9` to freeze one frame for a still.

The intro has an audio track: a browser-made score of ambience, a pulse, a heartbeat, the kill stab, the title hit and the end-card chord, all built with the Web Audio API in `intro.html`. The recorder prints the audio track count, the loudest sample and whether the Opus header is in the file. No music file and no ffmpeg are needed.

## Deploy

**Server on Render (free).** The repository has a `render.yaml` blueprint. Open
<https://render.com/deploy?repo=https://github.com/MuhammedNavd/entre-nos>, sign in with GitHub, and apply the
blueprint. Render builds the root `Dockerfile` and gives a stable URL such as `https://entre-nos-api.onrender.com`.
The free plan sleeps after 15 minutes without traffic. The first visit then waits about one minute.
A free uptime ping stops that wait; see [Keep the server awake](#keep-the-server-awake).

**Client on Vercel.** Import the repository, set the project root to `apps/web`, build with `bun run build`, output
`dist`. The client reads `apps/web/public/api-host.json` at start-up, so a new server URL needs only an edit of that
file and a new deploy. No client code change and no build variable are needed. `VITE_API_URL` is a fallback for
special builds. `apps/web/vercel.json` supplies the SPA rewrite.

Set `ENTRENOS_ORIGINS` on the server to the Vercel URL (comma-separated for previews). `render.yaml` already lists
the production aliases.

> Vercel cannot host the game server. A match needs a 20 Hz loop and long-lived WebSocket connections. Vercel serves only the static client. This is why the two parts deploy separately.

### Keep the server awake

`.github/workflows/keep-awake.yml` is already in the repository. It sends a request to `/api/health` every 10 minutes, so the free server does not sleep. It needs no account and no secret. Run it by hand once from the **Actions** tab to start it.

UptimeRobot (free plan) is the second choice. It also sends an email when the server is down. It checks `https://entre-nos-api-4kno.onrender.com/api/health` every 5 minutes. This traffic stops the 15-minute sleep, so players do not wait a minute at the start. The same check also sends an email when the server is down. No card is needed.

1. Open <https://dashboard.uptimerobot.com/sign-up> and make a free account.
2. Press **+ Add New Monitor**.
3. Set **Monitor Type** to **Keyword**.
4. Set **Friendly Name** to `Entre nos API`.
5. Set **URL** to `https://entre-nos-api-4kno.onrender.com/api/health`.
6. Set **Keyword** to `ok` and **Keyword Type** to `exists`.
7. Set **Monitoring Interval** to **5 minutes**.
8. Press **Create Monitor**.

Use a Keyword monitor, not a Website monitor. A Website monitor sends `HEAD` by default. The API now answers `HEAD` too, but the keyword also proves that the server returns the right JSON.

Notes:

- Only one free service fits the 750-hour monthly limit. 24/7 use is about 744 hours in a 31-day month.
- The client still retries a slow start. A ping is not a guarantee; a deploy or a Render restart can still take a minute.
- If you change the server URL, change the monitor URL too.

`.github/workflows/ci.yml` checks every push. `.github/workflows/deploy.yml` runs after `ci` passes on `main`: it deploys the API from its host hook, waits for `/api/health`, deploys the client to Vercel with `VITE_API_URL`, checks that production answers `/api/health`, `/api/map` and a new room, and tags the release. The full four-player match runs in `ci`, not on production: a deploy restarts the free server and that ends the sockets.

Secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `RENDER_DEPLOY_HOOK`. Variable: `API_URL`.

**Vercel auto-deploy.** The Vercel project has no Git link, so a push does not make a new site deploy. Open the project in Vercel, then **Settings → Git → Connect Git Repository** and pick `MuhammedNavd/entre-nos` with root `apps/web`. After that, every push to `main` deploys the client. The other way is to set `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` as secrets so the deploy workflow ships the client.

**Render auto-deploy.** `render.yaml` sets `branch: main` and `autoDeployTrigger: commit`, so every push to `main` rebuilds the server. If the service was made from a public repository URL, Render cannot watch the repo. Then add the
Render deploy hook as the secret `RENDER_DEPLOY_HOOK` (Service → Settings → Deploy Hook). The deploy workflow then calls it after CI, and it also works with a service Render cannot watch.

## Layout

```
entrenos/
  apps/web/                   React client
    src/App.tsx               socket, screens, session
    src/screens/              main menu and lobby
    src/Game.tsx              canvas, HUD, actions, overlays
    src/game/render.ts        map, props, players, light, bodies
    src/game/TaskModal.tsx    eight task minigames
    src/game/Meeting.tsx      discussion, votes and chat
    src/game/types.ts         protocol types
    src/ui/Manual.tsx         the How to play manual
    vercel.json               SPA deploy config
  services/EntreNos.Api/
    Program.cs                REST, /ws, static client, headers
    Game/Room.cs              all rules and the match state machine
    Game/Settings.cs          host settings and clamps
    Game/MapData.cs           collision, line of sight, map loading
    Realtime/RoomRegistry.cs  20 Hz loop, room lifecycle, cleanup
  shared/lanave.json          map, tasks, vents, sabotage points
  scripts/smoke.mjs           headless end-to-end test
  scripts/idle.mjs            idle players for UI tests
  docs/                       design, API, data, security, CI/CD, manual
```

## Docs

| File | Content |
| --- | --- |
| [01-architecture.md](docs/01-architecture.md) | Deployables, layering, loop, scaling, reliability |
| [02-api.md](docs/02-api.md) | REST, OpenAPI, full WebSocket frames, limits, CORS |
| [03-data-model.md](docs/03-data-model.md) | Planned Postgres schema |
| [04-security.md](docs/04-security.md) | Threat model, headers, OWASP, supply chain |
| [05-cicd.md](docs/05-cicd.md) | Pipeline, smoke coverage, environments, rollback |
| [06-delivery-24h.md](docs/06-delivery-24h.md) | Delivery plan and launch gates |
| [07-map-layout.md](docs/07-map-layout.md) | Every room, task, vent and sabotage point |
| [08-manual.md](docs/08-manual.md) | Player manual (same content as the in-game tab) |
| [PRD-Entre-Nos.md](docs/PRD-Entre-Nos.md) | Product requirements |

## Limits

- One map. A new map is data plus art, not code.
- No cameras and no door sabotage. Admin and Vitals cover the information role on this map.
- Rooms die after 60 seconds with no live socket, and on server restart.
- Bots are simple: walk, task, fix, kill, sabotage, report and vote. They do not chat.
- No accounts, moderation tools or match history in v1.0.
