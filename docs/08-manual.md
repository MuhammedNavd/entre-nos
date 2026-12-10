# The Entre nos manual

This is the player manual. The same content is in the **How to play** tab in the game: [Main menu → How to play](../apps/web/src/ui/Manual.tsx).

## Contents

1. Start here
2. Quick start
3. Controls
4. Crewmate guide
5. Impostor guide
6. Ghost guide
7. Tasks
8. Sabotage
9. Meetings and voting
10. Host settings
11. The ship
12. Do's and don'ts
13. Words players use
14. Fair play

---

## 1. Start here

Two sides play against each other.

- **Crewmates** win when every task is done, or when every impostor is ejected.
- **Impostors** win when living impostors are equal to or more than living crewmates, or when a critical sabotage runs out.

Crewmates do tasks, watch players, report bodies and vote. Impostors kill, vent, sabotage and lie.

Your task list is private. Nobody can see how many tasks you have left. The server decides every result. The browser only draws the game and sends your input. A modified client cannot change a kill, a vote or a task.

## 2. Quick start

1. Enter a name. Press **Create room**. The server gives a six-letter code.
2. Press **Copy invite link**, or read the code to your friends. They enter the code in the room field.
3. The host can turn on **Fill with bots** to test with fewer than four people.
4. The host sets impostors, times, speed and task counts in the settings panel.
5. Press **Start match**. You see your role for a few seconds. Keep it secret.
6. Move, do tasks and talk. When the match ends, the host can start a new round.

The room link looks like `https://your-site/?room=ABC123`. Anyone with the link can join while the room is in the lobby.

## 3. Controls

| Key | Action |
| --- | --- |
| `W A S D` | Move. Arrow keys work too. |
| `E` | Use the task or repair point next to you. |
| `R` | Report a body next to you. |
| `Q` | Kill (impostor, in range, not on cooldown). |
| `F` | Enter or leave a vent (impostor). |
| `G` | Open the sabotage menu (impostor). |
| `M` | Open or close the ship map. |
| `Esc` | Open the game menu. |

On a phone or tablet, use the round joystick at the bottom left. The action buttons work with a finger. The task minigames are touch-friendly.

## 4. Crewmate guide

Your job has two parts: finish your task list, and stay alive long enough to vote out the impostors.

**What to do**

- Report bodies at once. If you saw someone run away, say the direction.
- Give facts, not feelings. “Blue left Electrical at 0:42” is useful. “Blue is sus” is not.
- Move in pairs or groups. An impostor is less likely to kill in front of two witnesses.
- Fix sabotage. Critical sabotage ends the match if nobody fixes it.
- Use the tools. Read the Admin table in Admin and the Vitals screen in MedBay when you pass them.
- Do visual tasks near others. A witness can clear you. Scan in MedBay is the best example.
- Watch the task bar. If it does not move, the crew is not doing tasks, or the bar updates only at meetings.

**What to avoid**

- Do not follow one player for no reason.
- Do not call an emergency meeting with no information. Meetings are limited.
- Do not stare at the Admin table or Vitals screen for too long. You cannot move while you read.
- Do not vote at random. A wrong vote removes a crewmate.

**Win as crew:** finish all tasks, or eject all impostors. Tasks are the quiet win. Votes are the loud win.

## 5. Impostor guide

You look like a crewmate. You have a fake task list, a kill button, vents and a sabotage menu. Remove crewmates faster than they finish tasks.

**Your tools**

- **Kill.** Kill a crewmate in range. The kill has a cooldown. A body stays where the player died. You cannot kill another impostor. You cannot kill while you are in a vent.
- **Vents.** Enter a vent. Move to a linked vent. Leave when the area is clear. Crewmates cannot see you in a vent. Learn your two networks on the map.
- **Sabotage.** Lights, reactor, oxygen or communications. Only one sabotage is active at a time. Reactor and oxygen can win the match.
- **Partners.** You see the other impostors at the start. Do not kill them. Do not accuse them unless it is part of a plan.

**How to look innocent**

- Fake tasks with care. Stop at task spots, stand still, then leave. Do not fake a visual task in front of a crowd.
- Walk with the group. Leave before a kill, then return from another direction.
- Break line of sight. Kill in a room with one exit, or during lights out.
- Report your own kill only if you have a story. A self-report is a common tell.
- Sabotage for a reason. Lights hides a kill. Reactor pulls crew to one room. Comms stops tasks and the Admin table.
- Do not panic. A calm denial with a place and a time is stronger than a long excuse.

**Win as impostor:** make living impostors equal to living crewmates, or let a critical sabotage run out.

## 6. Ghost guide

When you die, you become a ghost. You keep moving. You pass through walls. You see every role and every body. Living players cannot see or hear you, and you cannot vote, report, kill or fix sabotage.

During a meeting you can chat with other ghosts. Your messages are hidden from living players. Use this to help your side without giving information to the other side.

## 7. Tasks

Tasks come in three groups. The host sets how many of each type every player gets. The default is one common, one long and two short tasks.

| Type | Examples |
| --- | --- |
| Common | Swipe card, fix wiring, enter an ID code |
| Long | Garbage, fuel, asteroids, shields, course |
| Short | Filter, sample, distributor, manifolds |

Walk to a yellow marker and press **Use**. A minigame opens. Finish it to mark the task done. Closing the window does not complete the task, and a fake task never moves the crew task bar.

- **Wires:** connect each coloured wire on the left to the same colour on the right.
- **Swipe:** drag the card across the reader at a normal speed. Too fast or too slow fails.
- **Keypad:** type the code shown on the screen.
- **Sequence:** watch the lights, then tap the same tiles in order.
- **Slider:** stop the moving marker inside the green band.
- **Targets:** click every asteroid before the timer ends.
- **Hold:** hold the button until the bar is full.
- **Scan:** stand in the scanner. Other players can see this visual task.

## 8. Sabotage

Only impostors can start a sabotage. Open the sabotage menu with **G** or the bolt button. The crew sees a warning and must fix it. A fix point is shown on the map while the sabotage is active.

| Sabotage | Effect |
| --- | --- |
| Lights | Crew vision drops to a short circle. Fix the panel in Electrical. Impostors see normally. |
| Reactor | Critical. Two crewmates must hold the left and right pads in Reactor at the same time. 30 seconds. |
| Oxygen | Critical. Two crewmates must enter the code in O2 and in Admin. 30 seconds. |
| Comms | Tasks stop counting, and the Admin table and Vitals screen go dark. Fix the panel in Communications. |

Impostors can fix sabotage too. A fix does not prove that a player is crew.

## 9. Meetings and voting

A meeting starts when someone reports a body, or when someone presses the emergency button in the Cafeteria. Reports are free. Emergency meetings are limited by the host setting.

1. **Discussion.** Everyone talks. Dead players talk only to dead players.
2. **Voting.** Pick a player, or pick Skip. You get one vote. You cannot change it.
3. **Result.** The player with the most votes is ejected. A tie ejects nobody. Skip never ejects.
4. **Reveal.** If the host turned on Confirm Ejects, the game says if the player was an impostor.
5. **Back to play.** Bodies are removed. Sabotage ends. Players return to the Cafeteria.

Anonymous Votes hides who voted for whom. The number of players who voted is still visible. Ghosts cannot vote. If a crewmate is ejected, their tasks stay in the task bar total.

**Tip:** report at once. A body that is not reported cannot start a meeting. The emergency button has a cooldown and a limited number of uses.

## 10. Host settings

The host sets the rules in the lobby. The server limits every value, so no setting can break a match.

| Setting | Meaning |
| --- | --- |
| Impostors | Auto, 1, 2 or 3. Auto uses one for up to six players, two for up to ten, three above ten. |
| Confirm ejects | Show if the ejected player was an impostor. |
| Emergency meetings | How many emergency buttons each player may use. 0 to 3. |
| Emergency cooldown | Seconds before the button can be used after a meeting or at match start. |
| Discussion / voting time | Length of each meeting phase. |
| Player speed / vision | Movement speed and sight range for crew and impostors. |
| Kill cooldown / distance | Time between kills, and reach of the kill. |
| Task bar updates | Always, only at meetings, or never. |
| Visual tasks | Let other players see scan, garbage, asteroids and shields when done. |
| Common / long / short | How many tasks of each type every player gets. |
| Anonymous votes | Hide who voted for whom. |

## 11. The ship

La Nave has fourteen rooms. The Cafeteria is the centre. The emergency button is on the table. Tasks are spread across both sides of the ship, so learn the short routes.

- **West:** Navigation, Communications, Reactor, Upper Engine, Lower Engine.
- **Middle:** Cafeteria, MedBay, Electrical, Security, Storage.
- **East:** Weapons, O2, Shields, Admin.

Press **M** for the map. It shows every room, your tasks, the emergency button, and any active sabotage fix point. Impostors also see the vent networks.

No cameras in this build. Use the Admin table (player count per room) and the MedBay Vitals screen (alive or dead) for information.

## 12. Do's and don'ts

**Crewmate**

- Do report bodies at once.
- Do say where you were and who you saw.
- Do fix critical sabotage.
- Do stay with a group when you feel unsafe.
- Don't accuse with no facts.
- Don't waste emergency meetings.
- Don't follow one player for no reason.
- Don't vote at random.

**Impostor**

- Do kill away from witnesses.
- Do use lights and vents to escape.
- Do act like you have tasks.
- Do sabotage with a purpose.
- Don't kill or vent in front of others.
- Don't fake a visual task with an audience.
- Don't sabotage with no plan.
- Don't disconnect when you are caught.

## 13. Words players use

| Word | Meaning |
| --- | --- |
| Sus | Suspicious. A player who may be an impostor. |
| Clear / safe | Almost certainly not an impostor, usually because of a visual task or a witness. |
| Vent | An impostor used a vent. Seeing this is strong proof. |
| Self-report | An impostor reports their own kill. |
| Stack | Many players stand on one spot. A kill there is hard to see. |
| Swipe / scan / trash | Short names for Swipe card, Submit scan and Empty garbage. |
| Cams | Security cameras. Not in this build. |
| Elec / Reac / Comms | Short names for Electrical, Reactor and Communications. |

## 14. Fair play

- Do not share your screen or your role with players in the same room.
- Do not use a second account to learn roles.
- Do not use scripts or modified clients.
- Do not insult players. Accuse the play, not the person.
- If you must leave, finish the meeting first when you can.

The server checks every action. It ignores input from a dead player, a wrong role, a wrong range or a wrong phase.

**That is the whole game. Press play, trust nobody, and watch the task bar.**
