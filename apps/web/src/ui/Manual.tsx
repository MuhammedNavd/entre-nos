import { useEffect, useState } from 'react';
import { Crewmate } from './Crewmate';
import { Icon } from './Icon';

interface Props {
  embedded?: boolean;
  onBack?: () => void;
  onClose?: () => void;
}

const SECTIONS = [
  ['start', 'Start here'],
  ['quick', 'Quick start'],
  ['controls', 'Controls'],
  ['crew', 'Crewmate guide'],
  ['impostor', 'Impostor guide'],
  ['ghost', 'Ghost guide'],
  ['tasks', 'Tasks'],
  ['sabotage', 'Sabotage'],
  ['meetings', 'Meetings and voting'],
  ['settings', 'Host settings'],
  ['ship', 'The ship'],
  ['tips', "Do's and don'ts"],
  ['words', 'Words players use'],
  ['fair', 'Fair play'],
] as const;

export function Manual({ embedded = false, onBack, onClose }: Props) {
  const [active, setActive] = useState<string>('start');

  useEffect(() => {
    const root = document.querySelector('.manual-scroll');
    const sections = SECTIONS.map(([id]) => document.getElementById(`manual-${id}`)).filter(
      (section): section is HTMLElement => section !== null
    );
    if (!root || sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id.replace('manual-', ''));
      },
      { root, rootMargin: '-12% 0px -68% 0px', threshold: 0 }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const bar = document.querySelector('.manual-toc');
    if (!bar || bar.scrollWidth <= bar.clientWidth) return;
    bar.querySelector<HTMLElement>(`button[data-id="${active}"]`)?.scrollIntoView({
      inline: 'center',
      block: 'nearest',
    });
  }, [active]);

  const jump = (id: string) => {
    setActive(id);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(`manual-${id}`)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <section className={`manual ${embedded ? 'embedded' : 'modal'}`} aria-label="How to play">
      <header className="manual-top">
        <button className="ghost icon-btn" onClick={onBack ?? onClose} aria-label="Go back">
          <Icon name="arrowLeft" />
          <span>{embedded ? 'Back to play' : 'Close'}</span>
        </button>
        <div className="manual-title">
          <span className="eyebrow">How to play</span>
          <strong>The Entre nos manual</strong>
        </div>
        {!embedded && onClose && (
          <button className="ghost icon-btn" onClick={onClose} aria-label="Close manual">
            <Icon name="close" />
          </button>
        )}
      </header>

      <div className="manual-scroll">
        <div className="manual-hero">
          <div className="manual-crew" aria-hidden>
            {['red', 'yellow', 'cyan', 'lime', 'purple'].map((color, i) => (
              <span key={color} style={{ transform: `rotate(${(i - 2) * 7}deg) translateY(${Math.abs(i - 2) * 8}px)` }}>
                <Crewmate color={color} size={74} />
              </span>
            ))}
          </div>
          <div>
            <span className="eyebrow">Four to fifteen players</span>
            <h1>One of you is not crew.</h1>
            <p>
              You are on the ship <b>La Nave</b>. Most players are crewmates. They finish tasks to win. One to
              three players are impostors. They kill, hide in vents and break the ship. Talk, watch and vote.
              The side that reaches its goal first wins.
            </p>
            <div className="manual-chips">
              <span><Icon name="users" size={15} /> 4–15 players</span>
              <span><Icon name="wrench" size={15} /> 4 tasks each</span>
              <span><Icon name="alert" size={15} /> 1–3 impostors</span>
              <span><Icon name="play" size={15} /> 5–15 min</span>
            </div>
          </div>
        </div>

        <div className="manual-body">
          <nav className="manual-toc" aria-label="Manual contents">
            <span className="manual-toc-label">Contents</span>
            {SECTIONS.map(([id, title], i) => (
              <button
                key={id}
                data-id={id}
                className={active === id ? 'active' : ''}
                aria-current={active === id ? 'true' : undefined}
                onClick={() => jump(id)}
              >
                <span>{String(i + 1).padStart(2, '0')}</span>
                {title}
              </button>
            ))}
          </nav>

          <div className="manual-content">
          <article id="manual-start" className="manual-section">
            <h2><span>01</span> Start here</h2>
            <p>
              Two sides play against each other. The <b>crewmates</b> win when every task on the ship is done, or
              when every impostor is ejected. The <b>impostors</b> win when living impostors are equal to or more
              than living crewmates, or when a critical sabotage is not fixed in time.
            </p>
            <div className="manual-grid two">
              <div className="manual-card crew">
                <h3><Icon name="wrench" /> Crewmate</h3>
                <p>Do your tasks. Watch other players. Report bodies. Share what you saw. Vote out the liars.</p>
                <p className="small">Your task list is private. Nobody can see how many tasks you have left.</p>
              </div>
              <div className="manual-card imp">
                <h3><Icon name="knife" /> Impostor</h3>
                <p>Kill crewmates. Use vents. Break the ship. Pretend to do tasks. Stay calm when accused.</p>
                <p className="small">Your task list is fake. It never fills the crew task bar.</p>
              </div>
            </div>
            <p className="callout">
              <Icon name="eye" /> <b>Important:</b> the server decides every result. The browser only draws the
              game and sends your input. A modified client cannot change a kill, a vote or a task.
            </p>
          </article>

          <article id="manual-quick" className="manual-section">
            <h2><span>02</span> Quick start</h2>
            <ol className="manual-steps">
              <li><b>Enter a name.</b> Press <b>Create room</b>. The server gives you a six-letter code.</li>
              <li><b>Invite friends.</b> Press <b>Copy invite link</b>, or read the code to them. They enter the code in the room field.</li>
              <li><b>Fill the room.</b> The host can turn on <b>Fill with bots</b> to test with fewer than four people.</li>
              <li><b>Set the rules.</b> The host changes impostors, times, speed and task counts in the settings panel.</li>
              <li><b>Press Start.</b> You see your role for a few seconds. Keep it secret.</li>
              <li><b>Move, do tasks, talk.</b> When the match ends, the host can start a new round.</li>
            </ol>
            <p className="small muted">
              The room link looks like <code>https://your-site/?room=ABC123</code>. Anyone with the link can join
              while the room is in the lobby.
            </p>
          </article>

          <article id="manual-controls" className="manual-section">
            <h2><span>03</span> Controls</h2>
            <div className="manual-table">
              <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>Move. Arrow keys work too.</span></div>
              <div><kbd>E</kbd><span>Use the task or repair point next to you.</span></div>
              <div><kbd>R</kbd><span>Report a body next to you.</span></div>
              <div><kbd>Q</kbd><span>Kill (impostor, in range, not on cooldown).</span></div>
              <div><kbd>F</kbd><span>Enter or leave a vent (impostor).</span></div>
              <div><kbd>G</kbd><span>Open the sabotage menu (impostor).</span></div>
              <div><kbd>M</kbd><span>Open or close the ship map.</span></div>
              <div><kbd>Esc</kbd><span>Open the game menu.</span></div>
            </div>
            <p>
              On a phone or tablet, use the round joystick at the bottom left. The action buttons work with a
              finger. The task minigames are touch-friendly.
            </p>
          </article>

          <article id="manual-crew" className="manual-section">
            <h2><span>04</span> Crewmate guide</h2>
            <p>
              Your job has two parts: finish your task list, and stay alive long enough to vote out the impostors.
              Do both. A crewmate who only hides loses the task race. A crewmate who only does tasks alone is an
              easy kill.
            </p>
            <h3>What to do</h3>
            <ul>
              <li><b>Report bodies at once.</b> Do not wait. If you saw someone run away, say the direction.</li>
              <li><b>Give facts, not feelings.</b> "Blue left Electrical at 0:42" is useful. "Blue is sus" is not.</li>
              <li><b>Move in pairs or groups.</b> An impostor is less likely to kill in front of two witnesses.</li>
              <li><b>Fix sabotage.</b> Critical sabotage ends the match if nobody fixes it.</li>
              <li><b>Use the tools.</b> Read the Admin table in Admin and the Vitals screen in MedBay when you pass them.</li>
              <li><b>Do visual tasks near others.</b> A witness can clear you. Scan in MedBay is the best example.</li>
              <li><b>Watch the task bar.</b> If it does not move, the crew is not doing tasks, or the bar updates only at meetings.</li>
            </ul>
            <h3>What to avoid</h3>
            <ul>
              <li>Do not follow one player for no reason. It looks like you are hunting, or like you are the impostor.</li>
              <li>Do not call an emergency meeting with no information. Meetings are limited.</li>
              <li>Do not stare at the Admin table or Vitals screen for too long. You cannot move while you read.</li>
              <li>Do not vote at random. A wrong vote removes a crewmate and helps the impostors.</li>
            </ul>
            <p className="callout crew">
              <Icon name="shield" /> <b>Win as crew:</b> finish all tasks, or eject all impostors. Tasks are the
              quiet win. Votes are the loud win.
            </p>
          </article>

          <article id="manual-impostor" className="manual-section">
            <h2><span>05</span> Impostor guide</h2>
            <p>
              You look like a crewmate. You have a fake task list, a kill button, vents and a sabotage menu. Your
              goal is to remove crewmates faster than they finish tasks.
            </p>
            <h3>Your tools</h3>
            <div className="manual-grid two">
              <div className="manual-card">
                <h3><Icon name="knife" /> Kill</h3>
                <p>Kill a crewmate in range. The kill has a cooldown. A body stays where the player died.</p>
                <p className="small">You cannot kill another impostor. You cannot kill while you are in a vent.</p>
              </div>
              <div className="manual-card">
                <h3><Icon name="vent" /> Vents</h3>
                <p>Enter a vent. Move to a linked vent. Leave the vent when the area is clear. Crewmates cannot see you in a vent.</p>
                <p className="small">Vents do not link every room. Learn your two networks on the map.</p>
              </div>
              <div className="manual-card">
                <h3><Icon name="bolt" /> Sabotage</h3>
                <p>Lights, reactor, oxygen or communications. Each one pulls the crew away from tasks.</p>
                <p className="small">Only one sabotage is active at a time. Reactor and oxygen can win the match.</p>
              </div>
              <div className="manual-card">
                <h3><Icon name="users" /> Partners</h3>
                <p>You see the other impostors at the start. Do not kill them. Do not accuse them unless it is part of a plan.</p>
                <p className="small">In a meeting, two impostors who vote together can remove a crewmate.</p>
              </div>
            </div>
            <h3>How to look innocent</h3>
            <ul>
              <li><b>Fake tasks with care.</b> Stop at task spots, stand still, then leave. Do not fake a visual task in front of a crowd.</li>
              <li><b>Walk with the group.</b> Leave the group before a kill, then return from another direction.</li>
              <li><b>Break line of sight.</b> Kill in a room with one exit, or during lights out.</li>
              <li><b>Report your own kill only if you have a story.</b> A self-report is a common tell.</li>
              <li><b>Sabotage for a reason.</b> Lights hides a kill. Reactor pulls crew to one room. Comms stops tasks and the Admin table.</li>
              <li><b>Do not panic.</b> A calm denial with a place and a time is stronger than a long excuse.</li>
            </ul>
            <p className="callout imp">
              <Icon name="skull" /> <b>Win as impostor:</b> make living impostors equal to living crewmates, or let
              a critical sabotage run out.
            </p>
          </article>

          <article id="manual-ghost" className="manual-section">
            <h2><span>06</span> Ghost guide</h2>
            <p>
              When you die, you become a ghost. You keep moving. You pass through walls. You see every role and
              every body. Living players cannot see or hear you, and you cannot vote, report, kill or fix sabotage.
            </p>
            <p>
              During a meeting you can chat with other ghosts. Your messages are hidden from living players. Use
              this to help your side without giving away information to the other side.
            </p>
          </article>

          <article id="manual-tasks" className="manual-section">
            <h2><span>07</span> Tasks</h2>
            <p>
              Tasks come in three groups. The host sets how many of each type every player gets. The default is
              one common, one long and two short tasks.
            </p>
            <div className="manual-grid three">
              <div className="manual-card"><h3>Common</h3><p>Every crewmate gets the same common task. Swipe card, fix wiring, enter an ID code.</p></div>
              <div className="manual-card"><h3>Long</h3><p>Slower tasks in far rooms. Garbage, fuel, asteroids, shields, course.</p></div>
              <div className="manual-card"><h3>Short</h3><p>Quick tasks on the way. Filter, sample, distributor, manifolds.</p></div>
            </div>
            <p>
              Walk to a yellow marker and press <b>Use</b>. A minigame opens. Finish it to mark the task done.
              Closing the window does not complete the task, and a fake task never moves the crew task bar.
            </p>
            <ul>
              <li><b>Wires:</b> connect each coloured wire on the left to the same colour on the right.</li>
              <li><b>Swipe:</b> drag the card across the reader at a normal speed. Too fast or too slow fails.</li>
              <li><b>Keypad:</b> type the code shown on the screen.</li>
              <li><b>Sequence:</b> watch the lights, then tap the same tiles in order.</li>
              <li><b>Slider:</b> stop the moving marker inside the green band.</li>
              <li><b>Targets:</b> click every asteroid before the timer ends.</li>
              <li><b>Hold:</b> hold the button until the bar is full.</li>
              <li><b>Scan:</b> stand in the scanner. Other players can see this visual task.</li>
            </ul>
          </article>

          <article id="manual-sabotage" className="manual-section">
            <h2><span>08</span> Sabotage</h2>
            <p>
              Only impostors can start a sabotage. Open the sabotage menu with <b>G</b> or the bolt button. The
              crew sees a warning and must fix it. A fix point is shown on the map while the sabotage is active.
            </p>
            <div className="manual-table wide">
              <div><b>Lights</b><span>Crew vision drops to a short circle. Fix the panel in Electrical. Impostors see normally.</span></div>
              <div><b>Reactor</b><span>Critical. Two crewmates must hold the left and right pads in Reactor at the same time. 30 seconds.</span></div>
              <div><b>Oxygen</b><span>Critical. Two crewmates must enter the code in O2 and in Admin. 30 seconds.</span></div>
              <div><b>Comms</b><span>Tasks stop counting, and the Admin table and Vitals screen go dark. Fix the panel in Communications.</span></div>
            </div>
            <p className="small muted">Impostors can fix sabotage too. A fix does not prove that a player is crew.</p>
          </article>

          <article id="manual-meetings" className="manual-section">
            <h2><span>09</span> Meetings and voting</h2>
            <p>
              A meeting starts when someone reports a body, or when someone presses the emergency button in the
              Cafeteria. Reports are free. Emergency meetings are limited by the host setting.
            </p>
            <ol className="manual-steps">
              <li><b>Discussion.</b> Everyone talks. Dead players talk only to dead players.</li>
              <li><b>Voting.</b> Pick a player, or pick Skip. You get one vote. You cannot change it.</li>
              <li><b>Result.</b> The player with the most votes is ejected. A tie ejects nobody. Skip never ejects.</li>
              <li><b>Reveal.</b> If the host turned on Confirm Ejects, the game says if the player was an impostor.</li>
              <li><b>Back to play.</b> Bodies are removed. Sabotage ends. Players return to the Cafeteria.</li>
            </ol>
            <p>
              Anonymous Votes hides who voted for whom. The number of players who voted is still visible. Ghosts
              cannot vote. If a crewmate is ejected, the crew loses a number, not a task list: their tasks stay in
              the task bar total.
            </p>
            <p className="callout">
              <Icon name="bell" /> <b>Tip:</b> report at once. A body that is not reported is a body that cannot
              start a meeting. The emergency button has a cooldown and a limited number of uses.
            </p>
          </article>

          <article id="manual-settings" className="manual-section">
            <h2><span>10</span> Host settings</h2>
            <p>The host sets the rules in the lobby. The server limits every value, so no setting can break a match.</p>
            <div className="manual-table wide">
              <div><b>Impostors</b><span>Auto, 1, 2 or 3. Auto uses one for up to six players, two for up to ten, three above ten.</span></div>
              <div><b>Confirm ejects</b><span>Show if the ejected player was an impostor.</span></div>
              <div><b>Emergency meetings</b><span>How many emergency buttons each player may use. 0 to 3.</span></div>
              <div><b>Emergency cooldown</b><span>Seconds before the button can be used after a meeting or at match start.</span></div>
              <div><b>Discussion / voting time</b><span>Length of each meeting phase.</span></div>
              <div><b>Player speed / vision</b><span>Movement speed and sight range for crew and impostors.</span></div>
              <div><b>Kill cooldown / distance</b><span>Time between kills, and reach of the kill.</span></div>
              <div><b>Task bar updates</b><span>Always, only at meetings, or never.</span></div>
              <div><b>Visual tasks</b><span>Let other players see scan, garbage, asteroids and shields when done.</span></div>
              <div><b>Common / long / short</b><span>How many tasks of each type every player gets.</span></div>
              <div><b>Anonymous votes</b><span>Hide who voted for whom.</span></div>
            </div>
          </article>

          <article id="manual-ship" className="manual-section">
            <h2><span>11</span> The ship</h2>
            <p>
              La Nave has fourteen rooms. The Cafeteria is the centre. The emergency button is on the table.
              Tasks are spread across both sides of the ship, so learn the short routes.
            </p>
            <div className="manual-grid three">
              <div className="manual-card"><h3>West</h3><p>Navigation, Communications, Reactor, Upper Engine, Lower Engine.</p></div>
              <div className="manual-card"><h3>Middle</h3><p>Cafeteria, MedBay, Electrical, Security, Storage.</p></div>
              <div className="manual-card"><h3>East</h3><p>Weapons, O2, Shields, Admin.</p></div>
            </div>
            <p>
              Press <b>M</b> for the map. It shows every room, your tasks, the emergency button, and any active
              sabotage fix point. Impostors also see the vent networks.
            </p>
            <p className="small muted">
              No cameras in this build. Use the Admin table (player count per room) and the MedBay Vitals screen
              (alive or dead) for information.
            </p>
          </article>

          <article id="manual-tips" className="manual-section">
            <h2><span>12</span> Do's and don'ts</h2>
            <div className="manual-grid two">
              <div className="manual-card crew">
                <h3>Crewmate</h3>
                <ul className="tight">
                  <li>Do report bodies at once.</li>
                  <li>Do say where you were and who you saw.</li>
                  <li>Do fix critical sabotage.</li>
                  <li>Do stay with a group when you feel unsafe.</li>
                  <li>Don't accuse with no facts.</li>
                  <li>Don't waste emergency meetings.</li>
                  <li>Don't follow one player for no reason.</li>
                  <li>Don't vote at random.</li>
                </ul>
              </div>
              <div className="manual-card imp">
                <h3>Impostor</h3>
                <ul className="tight">
                  <li>Do kill away from witnesses.</li>
                  <li>Do use lights and vents to escape.</li>
                  <li>Do act like you have tasks.</li>
                  <li>Do sabotage with a purpose.</li>
                  <li>Don't kill or vent in front of others.</li>
                  <li>Don't fake a visual task with an audience.</li>
                  <li>Don't sabotage with no plan.</li>
                  <li>Don't disconnect when you are caught.</li>
                </ul>
              </div>
            </div>
          </article>

          <article id="manual-words" className="manual-section">
            <h2><span>13</span> Words players use</h2>
            <div className="manual-table wide">
              <div><b>Sus</b><span>Suspicious. A player who may be an impostor.</span></div>
              <div><b>Clear / safe</b><span>Almost certainly not an impostor. Usually because of a visual task or a witness.</span></div>
              <div><b>Vent</b><span>An impostor used a vent. Seeing this is strong proof.</span></div>
              <div><b>Self-report</b><span>An impostor reports their own kill.</span></div>
              <div><b>Stack</b><span>Many players stand on one spot. A kill there is hard to see.</span></div>
              <div><b>Swipe / scan / trash</b><span>Short names for Swipe card, Submit scan and Empty garbage.</span></div>
              <div><b>Cams</b><span>Security cameras. Not in this build.</span></div>
              <div><b>Elec / Reac / Comms</b><span>Short names for Electrical, Reactor and Communications.</span></div>
            </div>
          </article>

          <article id="manual-fair" className="manual-section">
            <h2><span>14</span> Fair play</h2>
            <ul>
              <li>Do not share your screen or your role with players in the same room.</li>
              <li>Do not use a second account to learn roles.</li>
              <li>Do not use scripts or modified clients.</li>
              <li>Do not insult players. Accuse the play, not the person.</li>
              <li>If you must leave, finish the meeting first when you can.</li>
            </ul>
            <p className="small muted">
              The server checks every action. It ignores input that comes from a dead player, a wrong role, a
              wrong range or a wrong phase.
            </p>
            <div className="manual-end">
              <Crewmate color="cyan" size={54} />
              <p>That is the whole game. Press play, trust nobody, and watch the task bar.</p>
              <button className="primary" onClick={onBack ?? onClose}>
                <Icon name="play" /> {onBack ? 'Back to play' : 'Close manual'}
              </button>
            </div>
          </article>
          </div>
        </div>
      </div>
    </section>
  );
}
