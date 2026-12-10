# Map layout — La Nave (v1.0)

Source of truth: [`shared/lanave.json`](../shared/lanave.json). The server loads it for collision, line of sight and rules. The client loads the same file from `GET /api/map` and draws it.

## 1. Rules

- One world unit ≈ 33 px at desktop scale.
- World box: **72 × 52** units.
- Walkable space is the union of rectangles. A player of radius 0.45 units must fit in the union.
- Ghosts ignore collision and can cross walls.
- Two vent networks, west and east, so a vent escape never crosses the whole ship.
- Room labels are drawn at 1.08 map units; “Communications” and “Upper Engine” fit their rooms.

## 2. Rooms

| Id | Name | x, y | w × h | Tasks / points |
| --- | --- | --- | --- | --- |
| cafeteria | Cafeteria | 31, 2 | 18 × 13 | Emergency button (40, 8.6), 15 spawns |
| weapons | Weapons | 53, 4 | 11 × 9 | Clear asteroids |
| navigation | Navigation | 4, 4 | 11 × 9 | Chart course, Stabilize steering |
| medbay | MedBay | 17, 4 | 10 × 9 | Enter ID code, Inspect sample, Submit scan; Vitals (24, 9.2) |
| o2 | O2 | 60, 20 | 6 × 8 | Clean O2 filter, O₂ fix pad |
| storage | Storage | 44, 20 | 14 × 11 | Fuel engines, Empty garbage, Unlock manifolds |
| shields | Shields | 44, 35 | 12 × 9 | Prime shields |
| communications | Communications | 4, 19 | 10 × 7 | Comms fix pad (7.4, 22.4) |
| admin | Admin | 60, 32 | 6 × 7 | Swipe card, Admin table (61.2, 34.6), O₂ fix pad |
| electrical | Electrical | 29, 26 | 12 × 10 | Fix wiring, Calibrate distributor, Lights fix pad |
| security | Security | 30, 40 | 12 × 6 | No camera feature in v1.0 |
| reactor | Reactor | 4, 31 | 10 × 10 | Divert power, two reactor fix pads |
| upper-engine | Upper Engine | 17, 19 | 8 × 7 | Align engine output |
| lower-engine | Lower Engine | 17, 36 | 8 × 8 | Calibrate engine |

Corridors: 18 rectangles (`c-nav`, `c-medi`, `c-caf-weap`, `c-nav-comms`, `c-medi-upper`, `c-caf-storage`, `c-caf-elec`, `c-upper-elec`, `c-comms-reactor`, `c-reactor-elec`, `c-elec-lower`, `c-elec-security`, `c-storage-shields`, `c-shields-admin`, `c-storage-o2`, `c-o2-weap`, `c-security-lower`, `c-storage-security`). The graph is fully connected.

## 3. Tasks

| Task | Category | Kind | Room | Position |
| --- | --- | --- | --- | --- |
| Swipe card | common | swipe | Admin | 62.4, 35.2 |
| Fix wiring | common | wires | Electrical | 31.0, 28.6 |
| Enter ID code | common | keypad | MedBay | 23.0, 10.6 |
| Empty garbage | long | hold (visual) | Storage | 55.6, 28.6 |
| Fuel engines | long | slider | Storage | 46.4, 23.4 |
| Align engine output | long | slider | Upper Engine | 18.6, 21.5 |
| Clear asteroids | long | targets (visual) | Weapons | 61.4, 10.4 |
| Chart course | long | slider | Navigation | 5.8, 6.4 |
| Prime shields | long | sequence (visual) | Shields | 46.6, 41.4 |
| Calibrate distributor | short | slider | Electrical | 38.8, 33.6 |
| Inspect sample | short | hold | MedBay | 25.6, 5.4 |
| Submit scan | short | scan (visual) | MedBay | 18.4, 6.2 |
| Unlock manifolds | short | sequence | Storage | 46.6, 28.4 |
| Stabilize steering | short | sequence | Navigation | 13.4, 10.6 |
| Clean O2 filter | short | hold | O2 | 62.4, 25.6 |
| Divert power | short | sequence | Reactor | 5.6, 38.6 |
| Calibrate engine | short | slider | Lower Engine | 18.4, 37.6 |

Default task counts: **1 common, 1 long, 2 short = 4 per player**. Common tasks are the same for every crewmate in a match. Impostors get the same number of fake tasks.

Task points sit at least 0.5 units inside a room, and the server accepts a task only within 2.2 units.

## 4. Sabotage points

| Type | Critical | Seconds | Fix points |
| --- | --- | --- | --- |
| lights | no | — | Electrical (30.6, 30.6) |
| reactor | yes | 30 | Reactor left (5.6, 36.4) and right (12.0, 36.4), two different players |
| o2 | yes | 30 | O2 (62.0, 23.2) and Admin (64.0, 34.4) |
| comms | no | — | Communications (7.4, 22.4) |

Lights cuts crew vision to a 3-unit circle. Comms disables tasks, Admin and Vitals. Reactor and O₂ end the match when the timer reaches zero. A meeting clears the active sabotage.

## 5. Vents

| Network | Points |
| --- | --- |
| west | (19, 7.5) MedBay side · (6, 22) Communications · (6, 35) Reactor |
| east | (55, 24) Storage · (31, 24) Electrical · (63, 22) O2 |

Vent points are inside rooms, not corridors. An impostor moves between points of the same network and exits at the current point.

## 6. Spawns

15 points around the Cafeteria table. `spawn[i]` is used by the player at index `i` after shuffle. Meetings send every living player back to a spawn.

## 7. Checking a change

1. Start the server. A bad file stops the boot with a clear error.
2. `node scripts/smoke.mjs` checks 32 areas, 17 tasks, 4 sabotages and the emergency point.
3. Walk test: every spawn must reach every task point. Use the map overlay in the client for a visual pass.
