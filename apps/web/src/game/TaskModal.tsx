import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { TaskView } from './types';
import { Icon } from '../ui/Icon';
import { sfx } from '../sound';

interface Props {
  task: TaskView;
  onDone: (id: string) => void;
  onClose: () => void;
}

/** One minigame per task kind. `onDone` fires only after a success. */
export function TaskModal({ task, onDone, onClose }: Props) {
  const [solved, setSolved] = useState(false);

  const complete = () => {
    if (solved) return;
    setSolved(true);
    sfx.task();
    window.setTimeout(() => onDone(task.id), 620);
  };

  const minigame = () => {
    switch (task.kind) {
      case 'wires':
        return <WiresTask onSolve={complete} />;
      case 'swipe':
        return <SwipeTask onSolve={complete} />;
      case 'keypad':
        return <KeypadTask onSolve={complete} />;
      case 'sequence':
        return <SequenceTask onSolve={complete} />;
      case 'slider':
        return <SliderTask onSolve={complete} />;
      case 'targets':
        return <TargetsTask onSolve={complete} />;
      case 'scan':
        return <HoldTask label="Hold to scan" onSolve={complete} variant="scan" />;
      default:
        return <HoldTask label={task.category === 'long' ? 'Hold to repair' : 'Hold to finish'} onSolve={complete} />;
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={task.name}>
      <div className={`task-card kind-${task.kind}`}>
        <header>
          <span className="task-room">{task.room}</span>
          <strong>{task.name}</strong>
          {task.fake && <span className="fake">fake</span>}
          <button className="ghost icon-btn close" onClick={onClose} aria-label="Close task">
            <Icon name="close" size={18} />
          </button>
        </header>

        {solved ? (
          <div className="task-solved">
            <span className="solved-ring"><Icon name="check" size={38} /></span>
            <p>Task complete</p>
          </div>
        ) : (
          minigame()
        )}

        <p className="task-hint">{hintFor(task.kind)}</p>
      </div>
    </div>
  );
}

function hintFor(kind: string): string {
  switch (kind) {
    case 'wires':
      return 'Click a wire on the left, then the same colour on the right.';
    case 'swipe':
      return 'Drag the card across the reader. Not too fast, not too slow.';
    case 'keypad':
      return 'Type the code shown above the pad.';
    case 'sequence':
      return 'Watch the lights. Tap the tiles in the same order.';
    case 'slider':
      return 'Stop the moving marker inside the green band.';
    case 'targets':
      return 'Click every asteroid before the timer runs out.';
    case 'scan':
      return 'Stand still and hold the button to finish the scan.';
    default:
      return 'Hold the button until the bar is full.';
  }
}

function HoldTask({ label, onSolve, variant = 'normal' }: { label: string; onSolve: () => void; variant?: 'normal' | 'scan' }) {
  const [progress, setProgress] = useState(0);
  const timer = useRef<number | null>(null);

  const start = () => {
    if (timer.current !== null) return;
    timer.current = window.setInterval(() => setProgress((p) => Math.min(100, p + 2.4)), 16);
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
      const id = window.setTimeout(onSolve, 120);
      return () => clearTimeout(id);
    }
  }, [progress, onSolve]);

  useEffect(() => () => {
    if (timer.current !== null) clearInterval(timer.current);
  }, []);

  return (
    <div className={`hold-task ${variant}`}>
      <div className="bar">
        <div className="fill" style={{ width: `${progress}%` }} />
        <span className="bar-label">{Math.round(progress)}%</span>
      </div>
      <button
        className="action hold"
        onPointerDown={start}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') start();
        }}
        onKeyUp={stop}
      >
        {label}
      </button>
    </div>
  );
}

function SliderTask({ onSolve }: { onSolve: () => void }) {
  const [pos, setPos] = useState(10);
  const [target, setTarget] = useState(38 + Math.random() * 40);
  const [miss, setMiss] = useState(false);
  const dir = useRef(1);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPos((p) => {
        let next = p + dir.current * 2.1;
        if (next > 100) {
          next = 100;
          dir.current = -1;
        }
        if (next < 0) {
          next = 0;
          dir.current = 1;
        }
        return next;
      });
    }, 16);
    return () => clearInterval(id);
  }, []);

  const hit = () => {
    if (Math.abs(pos - target) <= 8) {
      onSolve();
    } else {
      sfx.error();
      setMiss(true);
      setTarget(25 + Math.random() * 55);
      window.setTimeout(() => setMiss(false), 260);
    }
  };

  return (
    <div className="slider-task">
      <div className={`bar meter ${miss ? 'miss' : ''}`}>
        <div className="zone" style={{ left: `${Math.max(0, target - 8)}%`, width: '16%' }} />
        <div className="marker" style={{ left: `${pos}%` }} />
      </div>
      <button className="action" onClick={hit}>Lock it in</button>
    </div>
  );
}

const WIRE_COLORS = ['#f04a53', '#3b82f6', '#2fa66a', '#f2d64b'];

function WiresTask({ onSolve }: { onSolve: () => void }) {
  const right = useRef([...WIRE_COLORS].sort(() => Math.random() - 0.5));
  const [picked, setPicked] = useState<number | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [wrong, setWrong] = useState<number | null>(null);

  const pickRight = (index: number) => {
    if (picked === null) return;
    const leftColor = WIRE_COLORS[picked];
    if (right.current[index] === leftColor) {
      const next = new Set(matched);
      next.add(leftColor);
      setMatched(next);
      setPicked(null);
      if (next.size === WIRE_COLORS.length) onSolve();
    } else {
      sfx.error();
      setWrong(index);
      window.setTimeout(() => setWrong(null), 300);
      setPicked(null);
    }
  };

  return (
    <div className="wires-task">
      <div className="wire-column">
        {WIRE_COLORS.map((color, i) => (
          <button
            key={color}
            className={`wire ${picked === i ? 'picked' : ''} ${matched.has(color) ? 'matched' : ''}`}
            style={{ background: color }}
            disabled={matched.has(color)}
            onClick={() => setPicked(i)}
            aria-label={`Left wire ${i + 1}`}
          />
        ))}
      </div>
      <div className="wires-bridge" aria-hidden>
        {WIRE_COLORS.map((color) => (
          <span key={color} style={{ background: matched.has(color) ? color : '#2b3a52' }} />
        ))}
      </div>
      <div className="wire-column">
        {right.current.map((color, i) => (
          <button
            key={`${color}-${i}`}
            className={`wire ${wrong === i ? 'wrong' : ''} ${matched.has(color) ? 'matched' : ''}`}
            style={{ background: color }}
            disabled={matched.has(color)}
            onClick={() => pickRight(i)}
            aria-label={`Right wire ${i + 1}`}
          />
        ))}
      </div>
    </div>
  );
}

function SwipeTask({ onSolve }: { onSolve: () => void }) {
  const [x, setX] = useState(6);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState('');
  const start = useRef({ x: 0, time: 0, pos: 6 });
  const track = useRef<HTMLDivElement>(null);

  const down = (e: ReactPointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, time: performance.now(), pos: x };
    setDragging(true);
    setMessage('');
  };

  const move = (e: ReactPointerEvent) => {
    if (!dragging) return;
    const rect = track.current?.getBoundingClientRect();
    if (!rect) return;
    const pct = Math.min(96, Math.max(4, ((e.clientX - rect.left) / rect.width) * 100));
    setX(pct);
  };

  const up = () => {
    if (!dragging) return;
    setDragging(false);
    const elapsed = performance.now() - start.current.time;
    const distance = x - start.current.pos;
    if (x >= 82 && elapsed >= 280 && elapsed <= 1100 && distance > 40) {
      onSolve();
      return;
    }
    sfx.error();
    setMessage(elapsed < 280 ? 'Too fast. Try again.' : elapsed > 1100 ? 'Too slow. Try again.' : 'Swipe all the way across.');
    setX(6);
  };

  return (
    <div className="swipe-task">
      <div
        className="swipe-track"
        ref={track}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <div className="swipe-reader" />
        <div className={`swipe-card ${dragging ? 'dragging' : ''}`} style={{ left: `${x}%` }}>
          <span />
          <b>ID CARD</b>
          <small>CREW</small>
        </div>
      </div>
      <p className={`swipe-msg ${message ? 'bad' : ''}`}>{message || 'Click and drag the card to the right.'}</p>
    </div>
  );
}

function KeypadTask({ onSolve }: { onSolve: () => void }) {
  const [code] = useState(() => Array.from({ length: 4 }, () => Math.floor(Math.random() * 10)));
  const [entry, setEntry] = useState<number[]>([]);
  const [bad, setBad] = useState(false);

  const press = (n: number) => {
    if (entry.length >= 4) return;
    const next = [...entry, n];
    setEntry(next);
    if (next.length === 4) {
      if (next.every((v, i) => v === code[i])) {
        onSolve();
      } else {
        sfx.error();
        setBad(true);
        window.setTimeout(() => {
          setBad(false);
          setEntry([]);
        }, 500);
      }
    }
  };

  return (
    <div className="keypad-task">
      <div className="code-display">
        {code.map((n, i) => (
          <span key={i} className={i < entry.length ? 'used' : ''}>{n}</span>
        ))}
      </div>
      <div className={`entry-display ${bad ? 'bad' : ''}`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i}>{entry[i] ?? '•'}</span>
        ))}
      </div>
      <div className="keypad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button key={n} onClick={() => press(n)}>{n}</button>
        ))}
        <button className="wide" onClick={() => setEntry([])}>Clear</button>
        <button onClick={() => press(0)}>0</button>
        <button onClick={() => setEntry((e) => e.slice(0, -1))}>⌫</button>
      </div>
    </div>
  );
}

function SequenceTask({ onSolve }: { onSolve: () => void }) {
  const order = useRef(Array.from({ length: 4 }, () => Math.floor(Math.random() * 6)));
  const [show, setShow] = useState(true);
  const [index, setIndex] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const [bad, setBad] = useState(false);

  useEffect(() => {
    let step = 0;
    let cancelled = false;
    const play = () => {
      if (cancelled) return;
      if (step >= order.current.length) {
        setLit(null);
        setShow(false);
        return;
      }
      setLit(order.current[step]);
      step++;
      window.setTimeout(() => {
        setLit(null);
        window.setTimeout(play, 160);
      }, 340);
    };
    const id = window.setTimeout(play, 500);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, []);

  const tap = (tile: number) => {
    if (show) return;
    if (tile === order.current[index]) {
      setIndex(index + 1);
      if (index + 1 >= order.current.length) onSolve();
    } else {
      sfx.error();
      setBad(true);
      setIndex(0);
      window.setTimeout(() => {
        setBad(false);
        setShow(true);
        setLit(null);
        window.setTimeout(() => setShow(false), 1500);
      }, 300);
    }
  };

  return (
    <div className="sequence-task">
      {Array.from({ length: 6 }).map((_, i) => (
        <button
          key={i}
          className={`tile ${lit === i ? 'lit' : ''} ${bad ? 'bad' : ''}`}
          onClick={() => tap(i)}
          aria-label={`Tile ${i + 1}`}
        />
      ))}
    </div>
  );
}

function TargetsTask({ onSolve }: { onSolve: () => void }) {
  const [targets, setTargets] = useState(() =>
    Array.from({ length: 8 }, (_, i) => ({
      id: i,
      x: 8 + Math.random() * 78,
      y: 10 + Math.random() * 66,
      size: 30 + Math.random() * 26,
    })),
  );

  const hit = (id: number) => {
    const next = targets.filter((t) => t.id !== id);
    setTargets(next);
    if (next.length === 0) onSolve();
  };

  return (
    <div className="targets-task">
      <div className="space" aria-hidden />
      {targets.map((t) => (
        <button
          key={t.id}
          className="asteroid"
          style={{ left: `${t.x}%`, top: `${t.y}%`, width: t.size, height: t.size }}
          onClick={() => hit(t.id)}
          aria-label="Asteroid"
        >
          <span />
        </button>
      ))}
      <span className="targets-left">{targets.length} left</span>
    </div>
  );
}
