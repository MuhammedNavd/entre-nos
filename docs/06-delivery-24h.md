# 24-hour delivery plan — Entre nos

Goal: a complete, playable game on free services in 24 hours, from the M0 prototype to a public URL.

Assumption: **4 people** — BE (server), FE (client), DES (design + product), QA (QA + ops). A solo variant is in §7.

## 1. Scope we ship

| In | Out (v1.1) |
| --- | --- |
| Classic mode, 4–15 players, 1 map (La Nave) | Second and third map |
| Tasks (3 minigames), kills, reports, meetings, votes, eject | Voice chat |
| Sabotages: lights, reactor, O2, comms | 5 sabotage types |
| Vents, 2 networks | Custom game rules editor |
| Hide n Seek mode | Ranked seasons |
| Bots for small lobbies | LLM chat |
| Accounts, match history, leaderboard | Cosmetics shop |
| Reports, block list, quick chat | Free chat with moderation queue |
| Reconnect window 45 s | Cross-region play |

The cut list is real. Each "out" item has a ticket, and none blocks the demo.

## 2. Milestones and clock

H0 is the start. Times are wall-clock hours.

| # | Window | Milestone | Done when |
| --- | --- | --- | --- |
| M0 | H0–H2 | Prototype: map, loop, join, move | One player moves in a room with bots; smoke passes |
| M1 | H2–H5 | Classic rules complete | Kill, report, meeting, vote, eject, win all work |
| M2 | H5–H8 | Tasks and minigames | 10 tasks, 3 minigame types, task bar, task win |
| M3 | H8–H11 | Sabotages and vents | Lights, reactor, O2, comms; vent networks; fix flows |
| M4 | H11–H13 | Lobby, bots, reconnect | Code join, colour pick, bot fill, 45 s reconnect |
| M5 | H13–H15 | Persistence | Match results, history, leaderboard on Neon |
| M6 | H15–H17 | Safety and admin | Reports, block list, flags, 2FA admin, audit log |
| M7 | H17–H19 | Hide n Seek | Second mode behind a flag, same lobby |
| M8 | H19–H22 | Hardening | Rate limits, headers, 200-room load test, mobile pass |
| — | H22–H23.5 | Release | CI green, deploy, prod smoke, monitors on |
| — | H23.5–H24 | Demo | Live match with 8 humans + 2 bots |

### 2.1 Lane plan

| Hour | BE | FE | DES | QA/Ops |
| --- | --- | --- | --- | --- |
| 0–2 | Verify M0 loop, 20 Hz, fix tick drift | Join/lobby screens, movement feel | Scope freeze, map greybox review | CI skeleton, smoke in Actions |
| 2–5 | Kill/report/meeting/vote state machine | Meeting overlay, vote UI, timers | HUD layout, colour set, copy | Test matrix, 3 bug reports per hour |
| 5–8 | Task validation, task win, task list | 3 minigames (hold, slider, sequence) | Minigame visuals, icons | Playtest #1 with 6 people |
| 8–11 | Sabotage timers, fix stations, vent graph | Lights overlay, sabotage banners | Sabotage art and sound cues | Perf pass, 60 fps check |
| 11–13 | Bots (path, task, kill, vote), reconnect | Colour pick, bot toggle, reconnect UI | Lobby polish, invite text | Fairness test: 10 bot matches |
| 13–15 | Result write, history query, leaderboard | History and leaderboard pages | Profile card | Neon branch, migration test |
| 15–17 | Reports, blocks, flags, audit | Report modal, block list, admin page | Safety copy, privacy page | ZAP scan, 2FA check |
| 17–19 | Hide n Seek rules behind flag | HnS HUD, seeker timer | HnS art pass | Mode-on test, flag off test |
| 19–22 | Rate limits, load test, fixes | Mobile layout, touch joystick | Final art, icon, OG image | Load 200 rooms, fix top 5 bugs |
| 22–23.5 | Deploy, prod smoke | Prod build, cache headers | Store/demo assets | Monitor, rollback drill |
| 23.5–24 | Run the demo | Run the demo | Narrate | Watch the dashboards |

Rule: **no new feature after H19.** From H19 the only accepted PRs are fixes with a repro.

## 3. Definition of done (every milestone)

1. Code merged to `main` with CI green.
2. The feature works in a real browser, not only in a test.
3. `scripts/smoke.mjs` still passes.
4. Docs updated if a contract changed (`02-api.md` for a frame or an endpoint).
5. No new warning in the build.
6. QA has signed off with one line in the milestone issue.

## 4. Work split and interfaces

Freeze the contracts at H2 so the lanes do not block each other:

- **WebSocket frames** are fixed by `02-api.md` §3. Any change needs a note in the PR.
- **Map JSON** shape is fixed by `07-map-layout.md`. Art changes never change the geometry.
- **Role and rule checks** live on the server only. The client mirrors them for buttons, never for truth.
- Interface owners: BE owns frames and rules, FE owns rendering and input, DES owns names and colours, QA owns the smoke script.

## 5. Demo script (10 minutes)

1. Open the public URL on a phone and a laptop.
2. Create a room, share the code, 8 people join.
3. Fill 2 bots so the room starts at 10.
4. Start. Show the private role card and the task list.
5. Crewmate completes one task at a station; task bar moves.
6. Impostor kills; body appears; a player reports.
7. Meeting: discussion timer, vote, eject with the animation.
8. Sabotage lights; show the vision drop and the fix.
9. End the match; show the result screen and the leaderboard.
10. Show `/api/health` with rooms and tps, and the Actions run.

Fallback if the network fails: the recorded 90-second clip and the smoke test log.

## 6. Risks and answers

| Risk | Chance | Effect | Answer |
| --- | --- | --- | --- |
| Tick loop too slow on the free host | High | Movement stutters | `PeriodicTimer` + delta time; measure `tps`; move hosts if < 18 |
| Free host sleeps or restarts | Medium | Rooms drop | Keep one instance warm with a 5-min ping; rooms are ephemeral by design |
| Client work grows | High | M2 slips | Minigames reuse one modal with 3 shapes; cut the third shape first |
| Neon cold start | Medium | 2 s on first query | Pool connections, warm on health check, keep writes off the play path |
| Vote or meeting bugs | Medium | Unplayable round | State machine unit tests; meeting has a hard server timeout |
| Two lanes edit `Room.cs` | High | Merge pain | BE is the only writer; FE asks for a frame, never edits the rule file |
| Bot logic eats CPU | Low | tps falls | Bots think at 5 Hz, not 20 Hz; cap 8 bots per room |
| Security scan finds a high | Medium | Deploy blocked | Triage at H15, patch or document with a 7-day plan |

## 7. Solo variant

One developer, 24 hours, same demo:

| Hours | Work |
| --- | --- |
| 0–2 | M0 verify |
| 2–7 | Classic rules (M1) |
| 7–10 | Tasks (M2) |
| 10–12 | Lights sabotage only, vents |
| 12–14 | Bots, lobby, reconnect |
| 14–16 | Results and leaderboard |
| 16–18 | Hardening, mobile, fixes |
| 18–20 | Deploy, smoke, monitors |
| 20–24 | Buffer, demo, docs |

Cut first: Hide n Seek, accounts, reports, leaderboard. Keep: roles, tasks, meetings, one sabotage, rejoin.

## 8. Launch checklist

- [ ] `main` is green and deployed.
- [ ] Production smoke passes; `/api/health` shows tps ≥ 18.
- [ ] Uptime monitor sends a test alert.
- [ ] OG image, title and icon are set.
- [ ] Privacy page and report flow are reachable.
- [ ] Rollback tried once and timed (target < 5 min).
- [ ] A 10-person match played end to end on the public URL.
- [ ] Known issues written in the README.
- [ ] Tag `v0.9.0` and note the release.

## 9. After the 24 hours

Week 1: fix the top 10 issues from real matches, add the second map, add free chat with a moderation queue. Week 2: mobile app shell around the same protocol, region choice, telemetry for balance (kill rate, task win rate). The architecture in `01-architecture.md` already holds these without a rewrite.
