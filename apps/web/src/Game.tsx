import { useEffect, useMemo, useRef, useState } from 'react';
import { NetClient } from './net';
import { drawGame } from './game/render';
import { TaskModal } from './game/TaskModal';
import { Meeting } from './game/Meeting';
import { MapSvg } from './ui/MapSvg';
import { Crewmate } from './ui/Crewmate';
import { Icon } from './ui/Icon';
import { isMuted, setMuted, sfx } from './sound';
import {
  COLORS,
  FixView,
  GameMap,
  SabotageView,
  Snapshot,
  TaskView,
  TASK_CATEGORY_COLORS,
} from './game/types';

interface Props {
  net: NetClient;
  map: GameMap;
  snap: Snapshot;
  onLeave: () => void;
  onManual: () => void;
}

const REACH = 2.2;

export function Game({ net, map, snap, onLeave, onManual }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const snapRef = useRef(snap);
  snapRef.current = snap;

  const [openTask, setOpenTask] = useState<TaskView | null>(null);
  const [openFix, setOpenFix] = useState<FixView | null>(null);
  const [showRole, setShowRole] = useState(true);
  const [showMap, setShowMap] = useState(false);
  const [showSabotage, setShowSabotage] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showTasks, setShowTasks] = useState(true);
  const [eject, setEject] = useState<Snapshot['lastEject']>(null);
  const [toast, setToast] = useState('');
  const [muted, setMutedState] = useState(isMuted());
  const [shake, setShake] = useState(false);
  const killFx = useRef<{ x: number; y: number; start: number }[]>([]);
  const knownBodies = useRef<Set<string>>(new Set());

  const keys = useRef(new Set<string>());
  const touch = useRef({ x: 0, y: 0 });
  const positions = useRef(new Map<string, { x: number; y: number }>());
  const blockedRef = useRef(false);
  const toastTimer = useRef(0);
  const ejectName = snap.lastEject?.name ?? null;

  const me = snap.players.find((p) => p.id === snap.you.id) ?? null;
  const myRole = snap.you.role;
  const dist = (x: number, y: number) => (me ? Math.hypot(me.x - x, me.y - y) : Number.POSITIVE_INFINITY);

  const nearTask = useMemo(
    () => (snap.you.dead ? null : snap.you.tasks.find((t) => !t.done && dist(t.x, t.y) <= REACH) ?? null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snap.you.tasks, me?.x, me?.y, snap.you.dead],
  );
  const nearFix = useMemo(
    () => (snap.sabotage ? snap.sabotage.fixes.find((f) => dist(f.x, f.y) <= REACH) ?? null : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snap.sabotage, me?.x, me?.y],
  );
  const nearBody = snap.bodies.some((b) => dist(b.x, b.y) <= 2.2);
  const nearButton = me ? Math.hypot(me.x - snap.emergency.x, me.y - snap.emergency.y) <= 4.2 : false;

  const say = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2800);
  };

  blockedRef.current = Boolean(openTask || openFix || showMap || showMenu || snap.phase !== 'play');

  useEffect(() => {
    const timer = window.setTimeout(() => setShowRole(false), 3800);
    return () => clearTimeout(timer);
  }, []);

  // One input packet every tick. A modal or overlay holds the player still.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (blockedRef.current) {
        net.send({ t: 'input', dx: 0, dy: 0 });
        return;
      }
      const k = keys.current;
      let dx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
      let dy = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
      if (touch.current.x !== 0 || touch.current.y !== 0) {
        dx = touch.current.x;
        dy = touch.current.y;
      }
      net.send({ t: 'input', dx, dy });
    }, 50);
    return () => clearInterval(id);
  }, [net]);

  const act = (kind: string) => {
    const s = snapRef.current;
    if (s.phase !== 'play' || s.you.dead) return;

    if (kind === 'use') {
      if (s.comms) {
        say('Communications are down. Fix comms first.');
        return;
      }
      const fix = s.sabotage?.fixes.find((f) => {
        const self = s.players.find((p) => p.id === s.you.id);
        return self && Math.hypot(self.x - f.x, self.y - f.y) <= REACH;
      });
      if (fix) {
        setOpenFix(fix);
        return;
      }
      const task = s.you.tasks.find((t) => {
        const self = s.players.find((p) => p.id === s.you.id);
        return !t.done && self && Math.hypot(self.x - t.x, self.y - t.y) <= REACH;
      });
      if (task) setOpenTask(task);
      else say('Nothing to use here.');
      return;
    }

    if (kind === 'emergency') {
      if (!s.you.emergencyReady) {
        const self = s.players.find((p) => p.id === s.you.id);
        const atButton = self && Math.hypot(self.x - s.emergency.x, self.y - s.emergency.y) <= 4.2;
        say(
          s.emergency.left <= 0
            ? 'No emergency meetings left.'
            : !atButton
              ? 'Go to the Cafeteria to use the emergency button.'
              : `Emergency button on cooldown (${Math.ceil(s.emergency.cooldown)}s).`,
        );
        return;
      }
      net.send({ t: 'emergency' });
      return;
    }

    net.send({ t: kind });
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        keys.current.add(key);
        e.preventDefault();
        return;
      }
      if (e.repeat) return;
      if (key === 'escape') {
        setOpenTask(null);
        setOpenFix(null);
        setShowMap(false);
        setShowSabotage(false);
        setShowMenu((v) => !v);
        return;
      }
      if (blockedRef.current) return;
      if (key === 'e') act('use');
      if (key === 'r') act('report');
      if (key === 'q') act('kill');
      if (key === 'f') act('vent');
      if (key === 'g' && snapRef.current.you.role === 'impostor') setShowSabotage(true);
      if (key === 'm') setShowMap(true);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [net]);

  // Render loop. Server positions are eased; the client never simulates a decision.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;

    const loop = (time: number) => {
      const s = snapRef.current;
      for (const p of s.players) {
        const cur = positions.current.get(p.id);
        if (!cur) positions.current.set(p.id, { x: p.x, y: p.y });
        else {
          cur.x += (p.x - cur.x) * 0.28;
          cur.y += (p.y - cur.y) * 0.28;
        }
      }
      killFx.current = killFx.current.filter((f) => time - f.start < 1200);
      drawGame({ canvas, map, snap: s, positions: positions.current, time, fx: killFx.current });
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [map]);

  useEffect(() => {
    if (snap.phase !== 'play') setOpenTask(null);
  }, [snap.phase]);

  const prevPhase = useRef(snap.phase);
  const prevDead = useRef(snap.you.dead);
  useEffect(() => {
    if (snap.phase === 'meeting' && prevPhase.current !== 'meeting') sfx.meeting();
    if (snap.phase === 'over' && prevPhase.current !== 'over') {
      const crewWon = snap.result?.winner === 'crew';
      if ((myRole === 'crewmate') === crewWon) sfx.win();
      else sfx.lose();
    }
    if (snap.you.dead && !prevDead.current) sfx.kill();
    prevPhase.current = snap.phase;
    prevDead.current = snap.you.dead;
  }, [snap.phase, snap.you.dead, snap.result, myRole]);

  useEffect(() => {
    if (!snap.sabotage) return;
    if (snap.sabotage.critical) sfx.sabotage();
    say(`${snap.sabotage.name}${snap.sabotage.critical ? ' — critical!' : ''}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap.sabotage?.type]);

  // A new body means a kill just happened. Shake the screen and draw the burst.
  useEffect(() => {
    const known = knownBodies.current;
    const fresh = snap.bodies.filter((b) => !known.has(b.id));
    knownBodies.current = new Set(snap.bodies.map((b) => b.id));
    if (fresh.length === 0) return;
    const s = snapRef.current;
    const self = s.players.find((p) => p.id === s.you.id);
    const now = performance.now();
    killFx.current = [
      ...killFx.current.filter((f) => now - f.start < 1200),
      ...fresh.map((b) => ({ x: b.x, y: b.y, start: now })),
    ];
    if (self && fresh.some((b) => Math.hypot(b.x - self.x, b.y - self.y) < 16)) {
      setShake(true);
      window.setTimeout(() => setShake(false), 520);
    }
  }, [snap.bodies]);

  useEffect(() => {
    if (!ejectName) return;
    setEject(snapRef.current.lastEject);
    sfx.eject();
    const id = window.setTimeout(() => setEject(null), 4600);
    return () => clearTimeout(id);
  }, [ejectName]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) sfx.click();
  };

  const taskDone = () => {
    if (openTask) net.send({ t: 'taskDone', id: openTask.id });
    setOpenTask(null);
  };

  const fixDone = () => {
    if (openFix) net.send({ t: 'fix', id: openFix.id });
    setOpenFix(null);
  };

  const dying = snap.phase === 'over';
  const tasksDone = snap.you.tasks.filter((t) => t.done).length;
  const taskPct = snap.taskBar.total ? Math.round((snap.taskBar.done / snap.taskBar.total) * 100) : 0;
  const ventNetwork = snap.you.inVent ? map.vents[snap.you.vent] : undefined;

  return (
    <div
      className={`game ${shake ? 'shake' : ''}`}
      data-x={me ? me.x.toFixed(2) : ''}
      data-y={me ? me.y.toFixed(2) : ''}
      data-near={nearTask?.id ?? nearFix?.id ?? ''}
    >
      <canvas ref={canvasRef} className="world" />

      <div className="hud">
        <section className={`tasks-panel ${showTasks ? '' : 'collapsed'}`}>
          <button className="panel-head" onClick={() => setShowTasks((v) => !v)}>
            <span>Tasks <b>{tasksDone}/{snap.you.tasks.length}</b></span>
            <Icon name={showTasks ? 'arrowLeft' : 'arrowRight'} size={14} />
          </button>
          {showTasks && (
            <div className="task-list">
              {(['common', 'long', 'short'] as const).map((cat) => {
                const items = snap.you.tasks.filter((t) => t.category === cat);
                if (items.length === 0) return null;
                return (
                  <div key={cat} className="task-group">
                    <span className="task-cat" style={{ color: TASK_CATEGORY_COLORS[cat] }}>
                      {cat}
                      <small>{items.filter((t) => t.done).length}/{items.length}</small>
                    </span>
                    {items.map((t) => (
                      <div key={t.id} className={`task-row ${t.done ? 'done' : ''}`}>
                        <span className="dot" style={{ background: TASK_CATEGORY_COLORS[cat] }} />
                        <span className="task-name">{t.name}</span>
                        <small>{t.room}</small>
                        {t.done && <Icon name="check" size={13} />}
                      </div>
                    ))}
                  </div>
                );
              })}
              {snap.you.tasks.length === 0 && <p className="muted small">No tasks.</p>}
            </div>
          )}
        </section>

        <div className="topbar">
          <div className={`taskbar-block ${snap.taskBar.hidden ? 'hidden' : ''}`}>
            <div className="taskbar">
              <div className="taskbar-fill" style={{ width: `${snap.taskBar.hidden ? 0 : taskPct}%` }} />
            </div>
            <span>{snap.taskBar.hidden ? 'Task bar hidden' : `${snap.taskBar.done}/${snap.taskBar.total} · ${taskPct}%`}</span>
          </div>
        </div>

        <div className="role-chip-wrap">
          <span className={`role-chip ${myRole}`}>
            <Icon name={myRole === 'impostor' ? 'knife' : 'wrench'} size={15} />
            {myRole === 'impostor' ? 'Impostor' : 'Crewmate'}
            {snap.you.dead && ' · ghost'}
          </span>
          <button className="ghost icon-btn round" onClick={() => setShowMenu(true)} aria-label="Menu">
            <Icon name="settings" size={19} />
          </button>
        </div>

        {snap.sabotage && (
          <div className={`sabotage-banner ${snap.sabotage.critical ? 'critical' : 'soft'}`}>
            <Icon name={snap.sabotage.critical ? 'flame' : snap.sabotage.type === 'comms' ? 'radio' : 'bolt'} size={18} />
            <div>
              <b>{snap.sabotage.name}</b>
              <small>
                {snap.sabotage.critical
                  ? `Fix now — ${Math.ceil(snap.sabotage.endsIn)}s`
                  : snap.sabotage.type === 'lights'
                    ? 'Crew vision is low'
                    : 'Tasks and ship systems are down'}
                {' · '}
                {snap.sabotage.fixes.map((f) => f.label).join(' / ')}
              </small>
            </div>
          </div>
        )}

        {snap.you.dead && <div className="ghost-banner"><Icon name="skull" size={16} /> You are a ghost. You see all roles.</div>}

        {snap.comms && snap.sabotage?.type !== 'comms' && (
          <div className="comms-banner"><Icon name="radio" size={15} /> Communications down</div>
        )}

        {snap.admin.length > 0 && (
          <aside className="info-panel admin">
            <header><Icon name="eye" size={15} /> Admin</header>
            {[...snap.admin].sort((a, b) => b.count - a.count).slice(0, 8).map((room) => (
              <div key={room.id} className="info-row">
                <span>{room.name}</span>
                <b>{room.count}</b>
              </div>
            ))}
          </aside>
        )}

        {snap.vitals && (
          <aside className="info-panel vitals">
            <header><Icon name="shield" size={15} /> Vitals</header>
            {snap.vitals.map((p) => (
              <div key={p.id} className={`info-row ${p.dead ? 'bad' : ''}`}>
                <span className="dot" style={{ background: COLORS[p.color] ?? '#999' }} />
                <span>{p.name}</span>
                <b>{p.dead ? 'dead' : 'ok'}</b>
              </div>
            ))}
          </aside>
        )}

        {!snap.you.dead && snap.phase === 'play' && (
          <div className="buttons">
            {myRole === 'impostor' && (
              <>
                <button
                  className="act kill"
                  onClick={() => act('kill')}
                  disabled={snap.you.killCd > 0}
                  title="Kill (Q)"
                >
                  <Icon name="knife" size={26} />
                  <small>{snap.you.killCd > 0 ? `${Math.ceil(snap.you.killCd)}s` : 'Kill'}</small>
                </button>
                <button
                  className="act sabotage"
                  onClick={() => setShowSabotage(true)}
                  disabled={Boolean(snap.sabotage) || snap.you.sabCd > 0}
                  title="Sabotage (G)"
                >
                  <Icon name="bolt" size={24} />
                  <small>{snap.you.sabCd > 0 ? `${Math.ceil(snap.you.sabCd)}s` : 'Sabotage'}</small>
                </button>
                <button className={`act vent ${snap.you.inVent ? 'on' : ''}`} onClick={() => act('vent')} title="Vent (F)">
                  <Icon name="vent" size={24} />
                  <small>{snap.you.inVent ? 'Exit' : 'Vent'}</small>
                </button>
              </>
            )}
            <button className="act report" onClick={() => act('report')} disabled={!nearBody} title="Report (R)">
              <Icon name="bell" size={24} />
              <small>Report</small>
            </button>
            <button className={`act use ${nearFix ? 'repair' : ''}`} onClick={() => act('use')} disabled={!nearTask && !nearFix} title="Use (E)">
              <Icon name={nearFix ? 'alert' : 'wrench'} size={25} />
              <small>{nearFix ? 'Repair' : 'Use'}</small>
            </button>
            <button
              className="act emergency"
              onClick={() => act('emergency')}
              disabled={!snap.you.emergencyReady}
              title="Emergency meeting"
            >
              <span className="sos">SOS</span>
              <small>{snap.emergency.left > 0 ? `${snap.emergency.left} left` : 'none'}</small>
            </button>
          </div>
        )}

        {!snap.you.dead && nearButton && snap.emergency.left > 0 && snap.phase === 'play' && (
          <div className="button-hint">Press the SOS button to call a meeting. {Math.ceil(snap.emergency.cooldown)}s cooldown.</div>
        )}

        {!snap.you.dead && snap.phase === 'play' && (nearFix || nearTask || nearBody) && (
          <div className="near-prompt">
            {nearFix ? (
              <><kbd>E</kbd><span>{nearFix.label}</span></>
            ) : nearTask ? (
              <><kbd>E</kbd><span>{nearTask.name}</span><small>{nearTask.room}</small></>
            ) : (
              <><kbd>R</kbd><span>Report body</span></>
            )}
          </div>
        )}

        <div className="corner-tools">
          <button className="ghost icon-btn round map-btn" onClick={() => setShowMap(true)} aria-label="Open map">
            <Icon name="map" size={20} />
          </button>
        </div>

        {!snap.you.dead && (
          <div
            className="joystick"
            onPointerDown={(e) => (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (e.buttons === 0) return;
              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
              const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
              const len = Math.hypot(dx, dy) || 1;
              touch.current = { x: dx / len, y: dy / len };
            }}
            onPointerUp={() => { touch.current = { x: 0, y: 0 }; }}
            onPointerCancel={() => { touch.current = { x: 0, y: 0 }; }}
          >
            <span />
          </div>
        )}

        <div className="key-hint">WASD move · E use · R report · Q kill · F vent · G sabotage · M map · Esc menu</div>
      </div>

      {snap.you.inVent && ventNetwork && (
        <div className="vent-panel">
          <header><Icon name="vent" size={17} /> Vent network</header>
          {ventNetwork.points.map((p, i) => (
            <button key={i} onClick={() => net.send({ t: 'ventMove', index: i })}>
              Move to vent {i + 1}
            </button>
          ))}
          <button className="primary" onClick={() => act('vent')}>Exit vent</button>
        </div>
      )}

      {showRole && snap.phase === 'play' && (
        <div className={`role-reveal ${myRole}`}>
          <Crewmate color={myRole === 'impostor' ? 'red' : 'cyan'} size={130} />
          <small>You are</small>
          <strong>{myRole === 'impostor' ? 'An Impostor' : 'A Crewmate'}</strong>
          <p>
            {myRole === 'impostor'
              ? 'Kill the crew. Use vents and sabotage. Do not get caught.'
              : `Finish ${snap.you.tasks.length} tasks. Watch, report and vote.`}
          </p>
          {myRole === 'impostor' && snap.players.filter((p) => p.imp && p.id !== snap.you.id).length > 0 && (
            <p className="partners">
              Partners: {snap.players.filter((p) => p.imp && p.id !== snap.you.id).map((p) => p.name).join(', ')}
            </p>
          )}
          <button className="ghost" onClick={() => setShowRole(false)}>Got it</button>
        </div>
      )}

      {showMap && (
        <div className="map-overlay" role="dialog" aria-modal="true" aria-label="Ship map">
          <header className="map-head">
            <div className="map-head-title">
              <span className="eyebrow">Ship map</span>
              <h2>{map.name}</h2>
            </div>
            <div className="map-progress">
              <div className="map-progress-copy">
                <b>{tasksDone}/{snap.you.tasks.length}</b>
                <span>your tasks done</span>
              </div>
              <div className="map-progress-bar">
                <i style={{ width: `${snap.you.tasks.length ? (tasksDone / snap.you.tasks.length) * 100 : 0}%` }} />
              </div>
            </div>
            <button className="ghost icon-btn" onClick={() => setShowMap(false)} aria-label="Close map">
              <Icon name="close" size={18} /> <span>Close</span>
            </button>
          </header>
          <div className="map-body">
            <div className="map-stage">
              <MapSvg
                map={map}
                tasks={snap.you.tasks}
                you={me}
                sabotage={snap.sabotage}
                vents={snap.you.role === 'impostor'}
              />
            </div>
            <aside className="map-key" aria-label="Map legend">
              <span className="map-key-title">Legend</span>
              <span className="map-key-row"><i className="lg-task" /> Your tasks</span>
              <span className="map-key-row"><i className="lg-self" /> You</span>
              <span className="map-key-row"><i className="lg-sos" /> Emergency button</span>
              {snap.sabotage && <span className="map-key-row"><i className="lg-fix" /> Fix here</span>}
              {snap.you.role === 'impostor' && (
                <>
                  <span className="map-key-row"><i className="lg-vent" /> Vents</span>
                  <span className="map-key-row"><i className="lg-link" /> Vent connection</span>
                </>
              )}
              <span className="map-key-note">Press <kbd>M</kbd> to close the map.</span>
            </aside>
          </div>
        </div>
      )}

      {showSabotage && (
        <div className="sabotage-overlay" role="dialog" aria-modal="true" aria-label="Sabotage">
          <div className="sabotage-card">
            <header>
              <div><span className="eyebrow">Impostor</span><h2>Sabotage</h2></div>
              <button className="ghost icon-btn" onClick={() => setShowSabotage(false)}><Icon name="close" /></button>
            </header>
            <p className="muted small">Only one sabotage at a time. Critical sabotage can win the match.</p>
            <div className="sabotage-grid">
              {map.sabotages.map((s) => (
                <button
                  key={s.type}
                  className={`sabotage-option ${s.critical ? 'critical' : ''}`}
                  disabled={Boolean(snap.sabotage) || snap.you.sabCd > 0 || snap.you.dead}
                  onClick={() => {
                    net.send({ t: 'sabotage', type: s.type });
                    setShowSabotage(false);
                  }}
                >
                  <Icon
                    name={s.type === 'reactor' ? 'flame' : s.type === 'o2' ? 'alert' : s.type === 'comms' ? 'radio' : 'bolt'}
                    size={24}
                  />
                  <b>{s.name}</b>
                  <small>{s.critical ? `critical · ${s.seconds}s` : 'distraction'}</small>
                </button>
              ))}
            </div>
            {snap.sabotage && <p className="error">A sabotage is already active.</p>}
            {snap.you.sabCd > 0 && <p className="muted small">Cooldown: {Math.ceil(snap.you.sabCd)}s</p>}
          </div>
        </div>
      )}

      {showMenu && (
        <div className="menu-overlay" role="dialog" aria-modal="true" aria-label="Game menu">
          <div className="menu-card">
            <header><span className="eyebrow">Paused menu</span><h2>Entre nos</h2></header>
            <p className="muted small">The match keeps running while this menu is open.</p>
            <button className="primary" onClick={() => setShowMenu(false)}>Resume</button>
            <button className="ghost" onClick={onManual}><Icon name="book" size={17} /> How to play</button>
            <button className="ghost" onClick={toggleMute}>
              <Icon name={muted ? 'soundOff' : 'sound'} size={17} /> Sound: {muted ? 'off' : 'on'}
            </button>
            <button className="ghost danger" onClick={() => { setShowMenu(false); onLeave(); }}>
              <Icon name="leave" size={17} /> Leave room
            </button>
          </div>
        </div>
      )}

      {openTask && <TaskModal task={openTask} onDone={taskDone} onClose={() => setOpenTask(null)} />}
      {openFix && snap.sabotage && (
        <RepairModal
          fix={openFix}
          sabotage={snap.sabotage}
          onDone={fixDone}
          onClose={() => setOpenFix(null)}
        />
      )}

      {snap.meeting && snap.phase === 'meeting' && <Meeting snap={snap} net={net} />}

      {eject && (
        <div className="eject-overlay">
          <div className="eject-space" aria-hidden />
          <div className="eject-body">
            <Crewmate color={eject.color ?? 'white'} size={110} dead />
          </div>
          <h2>{eject.name} was ejected.</h2>
          <p>
            {eject.wasImpostor === null
              ? 'The host hid the role.'
              : eject.wasImpostor
                ? `${eject.name} was an impostor.`
                : `${eject.name} was not an impostor.`}
          </p>
        </div>
      )}

      {dying && snap.result && <Result snap={snap} onLeave={onLeave} net={net} onManual={onManual} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function RepairModal({
  fix,
  sabotage,
  onDone,
  onClose,
}: {
  fix: FixView;
  sabotage: SabotageView;
  onDone: () => void;
  onClose: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const timer = useRef<number | null>(null);

  const start = () => {
    if (timer.current !== null) return;
    timer.current = window.setInterval(() => setProgress((p) => Math.min(100, p + 2.2)), 16);
  };
  const stop = () => {
    if (timer.current !== null) {
      clearInterval(timer.current);
      timer.current = null;
    }
    setProgress((p) => (p >= 100 ? p : 0));
  };

  useEffect(() => {
    if (progress >= 100) {
      const id = window.setTimeout(onDone, 120);
      return () => clearTimeout(id);
    }
  }, [progress, onDone]);

  useEffect(() => () => {
    if (timer.current !== null) clearInterval(timer.current);
  }, []);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={fix.label}>
      <div className="task-card repair-card">
        <header>
          <span className="task-room">{sabotage.name}</span>
          <strong>{fix.label}</strong>
          <button className="ghost icon-btn close" onClick={onClose} aria-label="Close repair">
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="repair-visual">
          <Icon name={sabotage.critical ? 'flame' : 'bolt'} size={54} />
          <div className="bar">
            <div className="fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
        <button
          className="action hold"
          onPointerDown={start}
          onPointerUp={stop}
          onPointerLeave={stop}
          onPointerCancel={stop}
        >
          Hold to repair
        </button>
        {sabotage.fixes.length > 1 && (
          <p className="task-hint">
            Two crewmates must hold both pads. Pad status: {sabotage.fixes.map((f) => (f.engaged ? 'held' : 'open')).join(' · ')}
          </p>
        )}
        <p className="task-hint">
          {sabotage.critical ? `Time left: ${Math.ceil(sabotage.endsIn)}s` : 'Fix this to restore the ship.'}
        </p>
      </div>
    </div>
  );
}

function Result({
  snap,
  net,
  onLeave,
  onManual,
}: {
  snap: Snapshot;
  net: NetClient;
  onLeave: () => void;
  onManual: () => void;
}) {
  const result = snap.result!;
  const crewWon = result.winner === 'crew';
  const iWon = (snap.you.role === 'crewmate') === crewWon;
  const impostors = snap.players.filter((p) => p.imp);

  return (
    <div className={`result ${iWon ? 'win' : 'lose'}`}>
      <div className="starfield" aria-hidden />
      <div className="result-inner">
        <div className="result-crew" aria-hidden>
          <Crewmate color={crewWon ? 'cyan' : 'red'} size={96} />
          <Crewmate color={crewWon ? 'lime' : 'purple'} size={72} />
        </div>
        <span className="eyebrow">{iWon ? 'Victory' : 'Defeat'}</span>
        <h1 className={crewWon ? 'crew' : 'impostor'}>{crewWon ? 'Crewmates win' : 'Impostors win'}</h1>
        <p className="result-reason">{result.reason}</p>
        <p className="muted">You were {snap.you.role === 'impostor' ? 'an impostor' : 'a crewmate'}.</p>

        {impostors.length > 0 && (
          <div className="result-roles">
            <span>The impostors</span>
            <div>
              {impostors.map((p) => (
                <span key={p.id} className="role-pill" style={{ borderColor: COLORS[p.color] }}>
                  <span className="swatch" style={{ background: COLORS[p.color] }} />
                  {p.name}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="result-actions">
          <button className="ghost icon-btn" onClick={onManual}><Icon name="book" size={17} /> Manual</button>
          <button className="ghost danger icon-btn" onClick={onLeave}><Icon name="leave" size={17} /> Leave</button>
          {snap.you.host ? (
            <button className="primary big" onClick={() => net.send({ t: 'playAgain' })}>
              <Icon name="refresh" /> Play again
            </button>
          ) : (
            <span className="muted small">Waiting for the host…</span>
          )}
        </div>
      </div>
    </div>
  );
}
