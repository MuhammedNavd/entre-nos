# Security design — Entre nos

Status: baseline for M0–M8. It covers the game server, the client, the database and the pipeline.

## 1. Rules we never break

1. **The server owns the truth.** The client sends intent, never state. Every action is checked against the room state: phase, role, distance, cooldown, alive.
2. **The client never sees what it must not see.** Roles of other players, kill events, vent use and task progress are filtered per player before the snapshot leaves the server.
3. **No secret in the repo.** No connection string, token or key in code, tests, docs or commit history.
4. **Least data.** A guest has a nickname and a session. We do not ask for an email to play.
5. **Fail closed.** If a check cannot run (flag service down, token store down), the answer is no.

## 2. Threat model (STRIDE)

| Threat | Example | Control |
| --- | --- | --- |
| **S**poofing | A player sends `kill` with another player's id | The socket carries the session. Player id comes from the server-side connection, never from the message body. |
| **T**ampering | Client edits its position or task count | Positions are computed on the server from inputs. Task completion needs range ≤ 2.2 and an unfinished task. |
| **R**epudiation | "I did not send that report" | Append-only `audit_log` with actor, action, IP hash and time. Admin actions need a reason. |
| **I**nformation disclosure | Snapshot reveals the impostor | Per-player filtering at 10 Hz; roles sent only in the private `start` frame; killed players lose live view. |
| **D**enial of service | 5 000 sockets from one host | Room cap, per-IP connection cap (20), input rate limit (45/s), 8 KB frame cap, idle timeout 30 s. |
| **E**levation of privilege | Guest calls admin flag endpoint | Admin routes need a role claim plus 2FA (`amr: totp`). Host power is per room and per phase, checked in `Room`. |

### 2.1 Abuse cases and answers

| Abuse | Answer |
| --- | --- |
| Kill the whole lobby with one giant frame | Frame size cap 8 KB, JSON depth cap, reject on the first violation |
| Spam room creation to fill memory | `rooms:create` bucket 5 burst / 3 per minute; idle rooms die after 5 min; hard cap of rooms per node |
| Join a room to leak the code list | Codes are random 6 chars from a 32-symbol alphabet (no 0/O/1/I); `GET /rooms/{code}` needs the code |
| Harass in chat | Quick chat only in v1, block list per player, report queue, chat rate limit 6 per 10 s |
| Cheat the vote | One vote per player per meeting, server counts, vote time fixed by server clock |
| Replay an old request | `Idempotency-Key` with body hash, 24 h store, `409` on mismatch |

## 3. Identity and sessions

- **Guest:** on first visit the API mints `g_<32 hex>` (256-bit, CSPRNG), returns it once, stores only `sha256(token)` in `player_sessions`. TTL 7 days, sliding 24 h.
- **Account (optional):** email + password with Argon2id (`m=64 MB, t=3, p=1`) or a passkey. No password reset by email in v1; a lost password makes a new guest.
- **Session token:** opaque, 32 bytes, `HttpOnly; Secure; SameSite=Lax` cookie. The WebSocket handshake reads the same cookie. No token in a URL, ever.
- **2FA:** TOTP (RFC 6238), opt-in, required for admin and moderator. Secret encrypted with AES-GCM under a key from the host secret store. Recovery codes are hashed.
- **Session rotation:** new token on privilege change (guest → account), old token revoked. Sign-out revokes the row (`revoked_at`).
- **Brute force:** `auth` bucket 10 burst / 0.5 per second per IP and per account, plus a 15-minute lock after 10 failures on one account.

## 4. Authorisation

| Actor | Can | Check |
| --- | --- | --- |
| Guest player | play, chat, report | valid session, room member |
| Host | start, bots, kick, settings | `room.hostId == player.id`, phase = lobby |
| Admin | flags, moderation, audit read | role claim `admin` + `amr` contains `totp` |
| Service | migrations, health | mTLS or a network rule, never a public route |

Rules live in one place: `Room` for game actions, endpoint filters for HTTP. The client hides buttons that would fail. Hiding is convenience, not security.

## 5. Transport and browser headers

- HTTPS only. HSTS `max-age=31536000; includeSubDomains; preload`. HTTP redirects with 308.
- WebSocket over `wss://` only in production. The server rejects a socket whose `Origin` is not on the allow list.
- CORS: exact origins, explicit headers, no `*` with credentials (see `02-api.md` §6).
- CSP on the client:

```
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data:;
connect-src 'self' https://api.entrenos.example wss://api.entrenos.example;
font-src 'self';
frame-ancestors 'none';
base-uri 'none';
form-action 'self';
object-src 'none';
upgrade-insecure-requests
```

- Other headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin`.
- Canvas and WebSocket only. No `eval`, no `innerHTML` with player text. React escapes by default; we never use `dangerouslySetInnerHTML`.

## 6. Input handling (OWASP Top 10 mapping)

| Risk | Control in this project |
| --- | --- |
| A01 Broken access control | Server-side role and host checks on every action; tests for "guest tries admin route" |
| A02 Cryptographic failures | Argon2id for passwords, SHA-256 for tokens and IPs, AES-GCM for TOTP secrets, TLS 1.3 |
| A03 Injection | Parameterised SQL only (Npgsql). No string-built SQL. JSON schema checks on every frame. |
| A04 Insecure design | Server-authoritative simulation, rate limits, room caps, per-player filtering |
| A05 Misconfiguration | Hardened headers, no debug endpoint in production, `ASPNETCORE_ENVIRONMENT=Production`, no stack traces to clients |
| A06 Vulnerable components | `dotnet list package --vulnerable`, `bun audit`, Dependabot, Trivy image scan |
| A07 Auth failures | Session rotation, lockout, TOTP for admins, short TTL |
| A08 Integrity failures | Locked `packages.lock`/`bun.lock`, pinned base image digest, signed commits recommended |
| A09 Logging failures | Structured logs, audit trail, alert on 5xx and auth failures |
| A10 SSRF | The server calls no user-supplied URL. The only outbound call is the optional webhook, allow-listed. |

Frame validation: max 8 KB, JSON depth 6, `t` must be a known type, numbers must be finite, names 2–16 chars after trim, chat ≤ 120 chars and profanity-filtered, one action type per frame.

## 7. Data protection and privacy

| Data | Store | Retention |
| --- | --- | --- |
| Nickname | `players.display_name` | until account deletion |
| Email | `email_hash` only | until deletion |
| IP | `sha256(ip + pepper)`, first 24 bits only for analytics | 30 days |
| Chat | not stored in v1 | — |
| Match result | `match_results` | 12 months |
| Audit log | `audit_log` | 12 months |
| Session | `player_sessions` | 7 days after expiry |

- Minors: `is_minor` default true, daily play cap (Session limits context), no free chat, no profile visibility.
- Deletion: `DELETE /api/v1/me` sets `deleted_at`, clears the name, keeps anonymised match rows. Runs within 30 days, as LGPD/GDPR require.
- Backups: Neon point-in-time restore, 6 h window on free tier. A monthly logical dump goes to object storage with a 90-day life.
- Database encryption: Neon encrypts at rest. Column-level encryption for `totp_secret` only.

## 8. Audit log

`audit_log(id, actor_id, action, target_type, target_id, reason, ip_hash, trace_id, created_at)` — append-only, no `UPDATE`/`DELETE` grant for the app role.

Logged actions: sign-in failures, 2FA change, admin flag change, moderation decision, match kick, data export, data deletion. Each row carries `trace_id`, so a log line and an audit row join.

## 9. Supply chain and pipeline security

| Check | Tool | Gate |
| --- | --- | --- |
| Secret scan | gitleaks | fail on any finding, full history |
| SAST | CodeQL (`csharp`, `javascript-typescript`) | fail on `error` severity |
| Dependencies (server) | `dotnet list package --vulnerable --include-transitive` | fail on any high/critical |
| Dependencies (client) | `bun audit` | fail on high/critical |
| Container | Trivy | fail on high/critical with a fix |
| DAST | OWASP ZAP baseline against the preview | fail on high risk |
| IaC / config | review only | — |

- Actions are pinned by commit SHA in the workflows.
- `GITHUB_TOKEN` is read-only by default; a job asks for more only when it needs it.
- PRs from forks get no secrets. Deploy jobs run only on `main` in the upstream repo.
- Environment protection: `production` needs a reviewer.

## 10. Logging, detection, response

- Structured JSON logs. Never log tokens, cookies, passwords, the TOTP secret or full IPs.
- Log fields: `trace_id`, `room`, `player`, `action`, `result`, `ms`.
- Alerts: 5xx rate > 1 % for 5 min; auth failures > 50 per 5 min from one IP; room count at cap; health probe down 3 times; new high CVE in the image.
- Incident runbook:
  1. Confirm and scope (which route, which room, which version).
  2. Contain: turn off the flag or the route, block the IP range, revoke sessions.
  3. Recover: roll back the image (`deploy.yml` keeps the last two tags), or restore Neon PITR.
  4. Learn: timeline in `docs/incidents/YYYY-MM-DD.md`, one action item with an owner.
- Security contact: `security@entrenos.example`. A `security.txt` file is served at `/.well-known/security.txt`.

## 11. What v1 does not have

- No WAF (the host has none on the free plan). Compensated by rate limits and frame caps.
- No Redis, so rate limits are per node. With one realtime node this is exact.
- No chat history, so no retroactive chat moderation. Reports capture the match id only.
- No pen-test. The DAST baseline and the threat model above stand in for one until launch.
