# CI/CD — Entre nos

One repository, two artifacts: the static client on Vercel and the API/room server on a container host. Both are built and checked by GitHub Actions.

## 1. Branches and merges

| Branch | Purpose | Rule |
| --- | --- | --- |
| `main` | always shippable | protected, no direct push, 1 review, CI green |
| `feat/*` | a feature | squash merge |
| `fix/*` | a bug | squash merge |
| `chore/*` | tooling, docs | squash merge |

- Commit style: Conventional Commits (`feat(lobby): add room codes`). The changelog is generated from it.
- A PR needs: a description, a test note, and a screenshot for a UI change.
- `main` deploys to production automatically. Everything else gets a preview.

## 2. Pipeline stages

```
push / PR
   │
   ├─ build-api ─────── restore, build -warnaserror, unit tests
   ├─ build-web ─────── bun install --frozen-lockfile, tsc -b, vite build
   ├─ security ──────── gitleaks, CodeQL (csharp, ts), dotnet vulnerable, bun audit
   │
   └─ smoke (needs build-api + build-web)
          start API on 5180 → wait /api/health → node scripts/smoke.mjs
   │
   ├─ preview (PR only) ── Vercel preview URL + Neon branch
   └─ deploy (main only, needs all) ── Vercel prod + host deploy hook
          then prod smoke + tag
```

| Stage | Tool | Budget | Fails the PR |
| --- | --- | --- | --- |
| API build | `dotnet build -c Release -warnaserror` | 90 s | yes |
| API tests | `dotnet test` | 60 s | yes |
| Web build | `bun run build` (tsc + vite) | 60 s | yes |
| Type check | inside `tsc -b` | — | yes |
| Lint | `dotnet format --verify-no-changes`, `eslint` (when added) | 40 s | yes |
| Secret scan | gitleaks, full history | 20 s | yes |
| SAST | CodeQL `csharp` + `javascript-typescript` | 3 min | yes, on `error` |
| Deps | `dotnet list package --vulnerable`, `bun audit --audit-level=high` | 30 s | yes |
| Smoke | `scripts/smoke.mjs`, headless | 40 s | yes |
| DAST | ZAP baseline on the preview | 2 min | yes, on high |
| Image scan | Trivy (when the image exists) | 60 s | yes, on high with a fix |
| Deploy | Vercel CLI, host webhook | 2 min | — |

The workflows live in `.github/workflows/ci.yml` and `.github/workflows/deploy.yml`. Actions are pinned to a major tag here for readability; pin to a commit SHA before launch.

## 3. What the smoke test proves

`scripts/smoke.mjs` opens a real socket and checks the game path, not the build:

1. `/api/health` answers and reports the tick rate.
2. `/api/map` returns 32 areas, 17 tasks, 4 sabotages and an emergency button.
3. `POST /api/rooms` returns a 6-character code.
4. Four sockets join and get `welcome` with an id and a colour.
5. The match starts with one impostor and three crewmates; every player has four tasks.
6. The impostor's tasks are all fake, and the task bar counts only crew tasks.
7. A task far from the player is rejected.
8. Lights sabotage starts, then an emergency meeting starts after the player walks to the button.
9. Discussion moves to voting, votes resolve, skip ejects nobody, and play resumes.

Exit code 1 on any failure. This is the regression net for the game path, and it runs on every PR in about 50 seconds.

## 4. Database migrations

- Migrations are plain SQL in `migrations/NNNN_name.sql`, applied by a small runner. No EF migrations, because the schema is shared with other tools.
- **Expand then contract.** A migration that adds goes in one PR. A migration that drops goes in a later PR, after the code stops using the column.
- Order on deploy: run migrations first, then start the new image. Every migration must be safe for the previous image to run against.
- PR previews get a **Neon branch** (`neonctl branches create --name pr-$PR`), so migrations are tested on a copy. The branch is deleted when the PR closes.
- Production runs migrations in a job with `environment: production` and a manual approval. A failed migration stops the deploy.
- Backups: take a Neon branch named `pre-migrate-<date>` before a destructive migration.

## 5. Environments

| Env | Client | API | DB | Data |
| --- | --- | --- | --- | --- |
| local | Vite 5174 | 5180, `dotnet run` | optional, Docker Postgres or Neon dev branch | fake |
| preview | Vercel preview per PR | host preview service (optional) | Neon branch per PR | fake |
| production | Vercel prod | host service, 1 instance | Neon main | real |

Config comes from env vars only. The client reads `VITE_API_URL` at build time; the server reads `ConnectionStrings__Neon`, `ENTRENOS_ORIGINS`, `Flags__*`.

## 6. Release and rollback

- Version: `0.<milestone>.<build>` (for example `0.7.42`). Health returns it.
- A release is a git tag `v0.x.y` plus the deployed image digest and the Vercel deployment id.
- Rollback is one action: re-deploy the previous tag. Vercel keeps every deployment; the host keeps the last two images. Neon PITR covers data.
- The room server is stateless across restarts except for open matches. A rollback kills open rooms; players return to the lobby. That is expected and documented in the UI.

## 7. Gates before launch

| Gate | Owner | Proof |
| --- | --- | --- |
| CI green on `main` | dev | Actions run link |
| Smoke passes against production | dev | job log |
| Lighthouse mobile ≥ 90 performance | dev | report |
| ZAP baseline: no high | dev | report |
| No high CVE in image or lockfiles | dev | scan output |
| Uptime monitor on `/api/health` | ops | monitor page |
| Rollback tried once on staging | ops | runbook note |
| Privacy page and report flow live | product | URL |
