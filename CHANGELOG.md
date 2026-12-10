# Changelog

All notable changes to Entre nos are in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] — 2026-12-10

### Added

- Complete match loop for 4–15 players: lobby, role reveal, play, report, emergency meeting, discussion, vote, eject, win check and rematch.
- La Nave map: 14 rooms, 18 corridors, 15 spawns, 17 tasks in three categories, 2 vent networks.
- Eight task minigames: wires, swipe card, keypad, sequence, slider, targets, hold and scan.
- Four sabotages: lights, reactor, oxygen and communications, with fix points and critical timers.
- Host settings with server-side clamps: impostors, ejects, meetings, times, speed, vision, kill range, task bar, visual tasks, task mix and anonymous votes.
- Admin table room counts and MedBay Vitals.
- Ghosts that pass walls, see roles and use ghost chat.
- Bots that fill a lobby, walk, task, fix, kill, sabotage, report and vote.
- Full in-game manual in the **How to play** tab, plus `docs/08-manual.md`.
- Responsive canvas client with touch joystick, sound cues, ejection animation and result screens.
- Headless E2E test (`scripts/smoke.mjs`) over a real WebSocket.
- Dockerfile, Vercel config and GitHub Actions CI/CD.

### Changed

- The UI is a full redesign: new menu, lobby, HUD, meeting, task and manual screens.
- The server moved to a 20 Hz authoritative loop with 10 Hz filtered snapshots.
- Snapshots now carry settings, sabotage, admin, vitals, meeting and result state.

### Fixed

- Early vote resolution when every living player has voted.
- Vent exits stay at the vent point instead of teleporting into a wall.
- Bots wait before their first action after a meeting or a spawn.
- Roles are revealed at match end.
