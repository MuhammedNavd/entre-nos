# REST API contract

Base: `https://api.entrenos.example/api/v1` (dev: `http://127.0.0.1:5180/api/v1`).

Versioning: the major version is in the path. Breaking changes → `/api/v2`; the old version is served for 90 days with `Deprecation` and `Sunset` headers. Additive fields are never a breaking change.

## 1. Conventions

| Topic | Rule |
| --- | --- |
| Content type | `application/json; charset=utf-8` |
| IDs | lowercase UUIDv7 strings, sortable by time |
| Time | ISO-8601 UTC, `2026-12-09T01:20:00Z` |
| Casing | `camelCase` in JSON, `snake_case` in SQL |
| Errors | RFC 9457 problem+json |
| Pagination | cursor, `?limit=20&cursor=…`, max 100 |
| Filtering | explicit query params, never a generic query language |
| Idempotency | `Idempotency-Key` header on every POST that changes state |
| Auth | `Authorization: Bearer <session or JWT>`; guest tokens are `g_…` |
| Tracing | `X-Request-Id` echoed back, `traceparent` accepted |

### 1.1 Error model (RFC 9457)

```json
{
  "type": "https://entrenos.example/errors/room-full",
  "title": "Room is full",
  "status": 409,
  "detail": "Room ABC123 already has 15 players.",
  "instance": "/api/v1/rooms/ABC123/join",
  "code": "room_full",
  "traceId": "00-4bf92f3577b34da6-00f067aa0ba902b7-01",
  "retryable": false
}
```

| HTTP | `code` | Meaning | Client action |
| --- | --- | --- | --- |
| 400 | `validation_failed` | Bad input; `errors[]` lists fields | Fix input |
| 401 | `unauthenticated` | Missing or expired token | Refresh or rejoin as guest |
| 403 | `forbidden` | Role or host check failed | Do not retry |
| 404 | `room_not_found` | Code expired or wrong | Ask for a new code |
| 409 | `room_full`, `match_started`, `vote_closed` | State conflict | Show a specific message |
| 410 | `room_closed` | Room destroyed | Back to title |
| 422 | `rule_violation` | Server rejected an action (kill out of range) | No retry |
| 429 | `rate_limited` | See §4 | Honour `Retry-After` |
| 500 | `internal_error` | Unexpected | Retry once with jitter |
| 503 | `dependency_unavailable` | Neon or upstream down | Retry with backoff |

### 1.2 Pagination

```
GET /api/v1/matches?limit=20&cursor=eyJ0IjoiMjAyNi0xMi0wOVQwMToyMDowMFoiLCJpIjoiMDE5…
200 {
  "items": [ … ],
  "nextCursor": "eyJ0Ijoi…",   // null at the end
  "hasMore": true
}
```

The cursor is an opaque base64 of `(created_at, id)`. Never `OFFSET` on large tables: it scans.

## 2. OpenAPI 3.1 (core surface)

```yaml
openapi: 3.1.0
info:
  title: Entre nos API
  version: 1.0.0
  description: Lobby, match results, profiles and moderation. The live match runs on WebSocket.
servers:
  - url: https://api.entrenos.example/api/v1
  - url: http://127.0.0.1:5180/api/v1
security:
  - bearerAuth: []
paths:
  /health:
    get:
      security: []
      summary: Liveness and load
      responses:
        '200':
          description: OK
          content:
            application/json:
              schema:
                type: object
                properties:
                  status: { type: string, enum: [ok, degraded] }
                  rooms: { type: integer }
                  tps: { type: number }
                  version: { type: string }

  /config:
    get:
      security: []
      summary: Client bootstrap (map version, flags, limits)
      responses:
        '200':
          description: Config
          content:
            application/json:
              schema:
                type: object
                properties:
                  mapVersion: { type: string, example: lanave.v1 }
                  protocolVersion: { type: integer, example: 1 }
                  maxPlayers: { type: integer, example: 15 }
                  flags:
                    type: object
                    additionalProperties: { type: boolean }
                  regions: { type: array, items: { type: string } }

  /map:
    get:
      security: []
      summary: The La Nave map file (cached, immutable)
      responses:
        '200':
          description: Map
          headers:
            Cache-Control: { schema: { type: string }, example: public, max-age=31536000, immutable }

  /rooms:
    post:
      summary: Create a room
      parameters:
        - in: header
          name: Idempotency-Key
          schema: { type: string, format: uuid }
          required: true
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                mode: { type: string, enum: [classic, hide_n_seek], default: classic }
                isPrivate: { type: boolean, default: true }
      responses:
        '201':
          description: Created
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Room' }
        '429': { $ref: '#/components/responses/TooMany' }

  /rooms/{code}:
    get:
      summary: Room summary (join pre-flight)
      parameters:
        - $ref: '#/components/parameters/RoomCode'
      responses:
        '200':
          description: Room
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Room' }
        '404': { $ref: '#/components/responses/NotFound' }

  /matches/{id}/result:
    put:
      summary: Write a finished match (server-to-server, retried)
      parameters:
        - in: path
          name: id
          required: true
          schema: { type: string, format: uuid }
        - in: header
          name: Idempotency-Key
          required: true
          schema: { type: string, format: uuid }
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/MatchResult' }
      responses:
        '200': { description: Stored }
        '409': { description: Same key, different body }

  /leaderboard:
    get:
      summary: Weekly crew and impostor standings
      parameters:
        - in: query
          name: period
          schema: { type: string, enum: [daily, weekly, all], default: weekly }
        - in: query
          name: limit
          schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
        - in: query
          name: cursor
          schema: { type: string }
      responses:
        '200':
          description: Page
          content:
            application/json:
              schema:
                type: object
                properties:
                  items:
                    type: array
                    items: { $ref: '#/components/schemas/LeaderboardRow' }
                  nextCursor: { type: [string, 'null'] }
                  hasMore: { type: boolean }

  /me:
    get:
      summary: Current player profile
      responses:
        '200': { description: Profile }
    patch:
      summary: Update nickname or cosmetics
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                displayName: { type: string, minLength: 2, maxLength: 16 }
                color: { type: string }
                hat: { type: string }
      responses:
        '200': { description: Updated }
        '409': { description: Version mismatch, optimistic concurrency }

  /reports:
    post:
      summary: Report a player (chat or behaviour)
      parameters:
        - in: header
          name: Idempotency-Key
          required: true
          schema: { type: string }
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required: [reportedPlayerId, reason]
              properties:
                reportedPlayerId: { type: string, format: uuid }
                matchId: { type: string, format: uuid }
                reason: { type: string, enum: [chat, cheating, griefing, name] }
                note: { type: string, maxLength: 500 }
      responses:
        '202': { description: Queued for moderation }
        '429': { $ref: '#/components/responses/TooMany' }

components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
  parameters:
    RoomCode:
      in: path
      name: code
      required: true
      schema: { type: string, pattern: '^[A-HJ-NP-Z2-9]{6}$' }
  responses:
    NotFound:
      description: Not found
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problem' }
    TooMany:
      description: Rate limited
      headers:
        Retry-After: { schema: { type: integer } }
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problem' }
  schemas:
    Problem:
      type: object
      required: [type, title, status, code]
      properties:
        type: { type: string, format: uri }
        title: { type: string }
        status: { type: integer }
        detail: { type: string }
        instance: { type: string }
        code: { type: string }
        traceId: { type: string }
        retryable: { type: boolean }
    Room:
      type: object
      properties:
        code: { type: string, pattern: '^[A-HJ-NP-Z2-9]{6}$' }
        hostId: { type: string, format: uuid }
        mode: { type: string, enum: [classic, hide_n_seek] }
        phase: { type: string, enum: [lobby, play, meeting, over] }
        players: { type: integer }
        maxPlayers: { type: integer }
        createdAt: { type: string, format: date-time }
    MatchResult:
      type: object
      required: [winner, reason, players]
      properties:
        winner: { type: string, enum: [crew, impostor] }
        reason: { type: string }
        durationSeconds: { type: integer, minimum: 60 }
        mapVersion: { type: string }
        players:
          type: array
          items:
            type: object
            properties:
              playerId: { type: string, format: uuid }
              role: { type: string, enum: [crewmate, impostor] }
              tasksDone: { type: integer }
              kills: { type: integer }
              survived: { type: boolean }
              correctVote: { type: boolean }
    LeaderboardRow:
      type: object
      properties:
        playerId: { type: string, format: uuid }
        displayName: { type: string }
        games: { type: integer }
        wins: { type: integer }
        correctVotes: { type: integer }
        points: { type: integer }
```

## 3. WebSocket contract (`/ws`)

Handshake: `GET /ws?room=ABC123&name=Naveed` with `Upgrade: websocket`.

### 3.1 Server to client

| `t` | When | Payload |
| --- | --- | --- |
| `welcome` | On join | `you` (id), `room` (code), `name`, `color` |
| `lobby` | Lobby or settings change | `players[]`, `host`, `phase`, `fillBots`, `canStart`, `settings` |
| `start` | Match start | `role`, `tasks[]`, `partners[]`, `settings` |
| `snap` | 10 Hz in play and meetings | Full filtered state (below) |
| `event` | Rules moments | `kind`: `kill`, `dead`, `meeting`, `voting`, `eject`, `sabotage`, `sabotageFixed`, `visual` |
| `chat` | Meeting chat | `from`, `color`, `text`, `dead` |
| `error` | Rejected message | `code`, `message` |

`snap` fields:

| Field | Content |
| --- | --- |
| `tick`, `phase` | Server tick and `lobby`, `play`, `meeting`, `over` |
| `you` | id, name, color, role, dead, host, kill/sabotage/vent cooldowns, inVent, vent index, emergencyReady, tasks[] |
| `settings` | Every host setting after clamping |
| `players` | Only players you can see, plus yourself: id, name, color, x, y, dead, `imp` (self, partner or ghost), `bot` |
| `bodies` | id, color, x, y. Nearby only, unless you are dead or in a meeting |
| `alive` | Ids of living players |
| `sabotage` | type, name, critical, seconds left, fix points (id, label, x, y, engaged) |
| `lightsOut`, `comms` | Boolean effects |
| `taskBar` | done, total, hidden |
| `emergency` | x, y, uses left, cooldown |
| `admin` | Array of room id, name and live count; empty unless you stand at the Admin table with comms up |
| `vitals` | Array of id, name, color, dead; `null` unless you stand at the MedBay screen with comms up |
| `meeting` | reporter, victim, emergency, voting, endsIn, voted ids, votes (null if anonymous), chat[] |
| `result` | winner, reason, at game over |
| `lastEject` | name, color, wasImpostor (`null` if confirm ejects is off) |

### 3.2 Client to server

| `t` | Payload | Rule |
| --- | --- | --- |
| `input` | `dx`, `dy` in −1..1 | Applied on the next tick; the last input wins |
| `start` | — | Host only, lobby only, 4+ players |
| `bots` | `on` | Host only, lobby only. Fills or removes bot seats |
| `settings` | `patch{}` | Host only, lobby only. Unknown keys are ignored, values clamped |
| `playAgain` | — | Host only, after the result |
| `kill` | — | Impostor, alive, in play, in range, cooldown 0, not in a vent |
| `report` | — | Alive, in play, within 2 units of a body |
| `emergency` | — | Alive, in play, at the button, uses left, cooldown 0 |
| `vent` | — | Impostor, alive, in play, within 1.6 units of a vent |
| `ventMove` | `index` | Impostor in a vent; the target must be on the same network |
| `sabotage` | `type` | Impostor, alive, in play, cooldown 0, no active sabotage |
| `fix` | `id` | Alive, in play, within range of the fix point |
| `taskDone` | `id` | Alive, in play, task is yours, not fake, not done, within 2.2 units, comms up |
| `vote` | `target` or `skip` | Alive, meeting in the voting phase, one vote |
| `chat` | `text` | Meeting only; dead players go to ghost chat |

Frame limit: 16 KB. The server ignores a malformed frame and keeps the socket. One input per tick is used; there is no per-socket message rate limit in v1.0, and the 1 MB socket buffer closes a flooding client.

## 4. Rate limits

Token bucket per key, in memory per node; key = `userId` if present, else `ip`, else `apiKey`. Burst and sustained values are separate.

| Group | Burst | Sustained | Applies to |
| --- | --- | --- | --- |
| `auth` | 10 | 0.5/s | sign-in, guest token mint |
| `rooms:create` | 5 | 3/min | `POST /rooms` |
| `read` | 60 | 10/s | GET on profiles, leaderboard |
| `write` | 20 | 2/s | PATCH, reports |
| `ws:input` | 60 | 45/s | socket inputs |
| `ws:chat` | 6 | 6/10 s | chat |
| `admin` | 5 | 1/s | flags, moderation |

Response on limit:

```
HTTP/1.1 429 Too Many Requests
Retry-After: 7
RateLimit-Limit: 10
RateLimit-Remaining: 0
RateLimit-Reset: 7
Content-Type: application/problem+json

{"type":".../rate-limited","title":"Too many requests","status":429,
 "code":"rate_limited","retryable":true,"detail":"Try again in 7 seconds."}
```

Distributed variant (when there is more than one API node): the bucket state moves to Postgres with an atomic `UPDATE … RETURNING` on a `rate_buckets` row, or to Upstash Redis free (10k commands/day). The interface is the same; only the store changes.

## 5. Idempotency

- Header `Idempotency-Key` is a client UUID per logical operation.
- Stored for 24 h in `idempotency_keys(key, route, request_hash, status, response, created_at)`.
- Same key + same body hash → replay the stored response, no work done.
- Same key + different body → `409 idempotency_conflict`.
- Cleanup job deletes rows older than 24 h every hour.
- PUT on match results is naturally idempotent; the header protects the retry path.

## 6. CORS

Allowed origins: `https://entrenos.example`, `https://*.entrenos.example` (previews), `http://127.0.0.1:5174`, `http://localhost:5174`. The M0 server reads extra origins from `ENTRENOS_ORIGINS` (comma-separated). Methods: GET, POST, PATCH, DELETE, OPTIONS. Headers: `Authorization`, `Content-Type`, `Idempotency-Key`, `X-Request-Id`. Credentials allowed only for the exact production origin. Max age 600 s. No wildcard with credentials, ever.
