import { useState } from 'react';
import { Crewmate } from '../ui/Crewmate';
import { Icon } from '../ui/Icon';
import { Manual } from '../ui/Manual';
import { isMuted, setMuted, sfx } from '../sound';

interface Props {
  name: string;
  code: string;
  busy: boolean;
  error: string;
  server: 'checking' | 'online' | 'offline';
  onRetry: () => void;
  onName: (value: string) => void;
  onCode: (value: string) => void;
  onJoin: () => void;
  onCreate: () => void;
}

export function MainMenu({ name, code, busy, error, server, onRetry, onName, onCode, onJoin, onCreate }: Props) {
  const [tab, setTab] = useState<'play' | 'manual'>('play');
  const [muted, setMutedState] = useState(isMuted());

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) sfx.click();
  };

  return (
    <div className="menu">
      <div className="starfield" aria-hidden />
      <div className="menu-glow" aria-hidden />

      <header className="menu-top">
        <div className="logo">
          <span className="logo-mark" aria-hidden>
            <Crewmate color="red" size={38} />
          </span>
          <span className="logo-text">
            <b>ENTRE NOS</b>
            <small>a social deduction game</small>
          </span>
        </div>

        <nav className="tabs" aria-label="Main menu">
          <button className={tab === 'play' ? 'active' : ''} onClick={() => setTab('play')}>
            <Icon name="play" size={16} /> Play
          </button>
          <button className={tab === 'manual' ? 'active' : ''} onClick={() => setTab('manual')}>
            <Icon name="book" size={16} /> How to play
          </button>
        </nav>

        <button className="ghost icon-btn sound" onClick={toggleSound} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
          <Icon name={muted ? 'soundOff' : 'sound'} />
        </button>
      </header>

      {tab === 'manual' ? (
        <Manual embedded onBack={() => setTab('play')} />
      ) : (
        <main className="menu-main">
          <section className="hero">
            <div className="hero-art" aria-hidden>
              <Crewmate color="yellow" size={96} className="float-a" />
              <Crewmate color="cyan" size={120} className="float-b" />
              <Crewmate color="lime" size={80} className="float-c" />
              <Crewmate color="purple" size={88} className="float-d" />
              <span className="hero-visa">?</span>
            </div>
            <span className="eyebrow">La Nave · online · no install</span>
            <h1>
              Trust nobody.
              <br />
              <span>Finish the tasks.</span>
            </h1>
            <p className="hero-copy">
              Four to fifteen players. One ship. A crew that must finish its work, and one to three impostors who
              would rather they did not. Talk, watch, vote — and stay alive.
            </p>
            <div className="hero-stats">
              <span><Icon name="users" size={17} /> 4–15 players</span>
              <span><Icon name="wrench" size={17} /> 17 tasks</span>
              <span><Icon name="bolt" size={17} /> 4 sabotages</span>
              <span><Icon name="bell" size={17} /> live meetings</span>
            </div>
            <button className="ghost manual-link" onClick={() => setTab('manual')}>
              <Icon name="book" size={16} /> New here? Read the manual
            </button>
          </section>

          <section className="join-card">
            <div className="join-head">
              <h2>Get on the ship</h2>
              <p>Create a room, or join one with a code.</p>
              <span className={`server-pill ${server}`} role="status">
                <i />
                {server === 'online' ? 'Server online' : server === 'checking' ? 'Waking the server…' : 'Server offline'}
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) onJoin();
                else onCreate();
              }}
            >
              <label>
                <span>Your name</span>
                <input
                  value={name}
                  onChange={(e) => onName(e.target.value)}
                  maxLength={16}
                  placeholder="Enter a name"
                  autoComplete="nickname"
                  autoFocus
                />
              </label>

              <label>
                <span>Room code</span>
                <input
                  className="code-input"
                  value={code}
                  onChange={(e) => onCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}
                  maxLength={6}
                  placeholder="ABC123"
                  spellCheck={false}
                  autoComplete="off"
                  inputMode="text"
                />
              </label>

              {error && (
                <div className="error-row" role="alert">
                  <Icon name="alert" size={16} />
                  <span>{error}</span>
                  {server === 'offline' && (
                    <button className="ghost small" type="button" onClick={onRetry} disabled={busy}>
                      Try again
                    </button>
                  )}
                </div>
              )}

              <button className="primary big" type="submit" disabled={busy}>
                {busy ? 'Connecting…' : code.trim() ? (<><Icon name="play" /> Join room</>) : (<><Icon name="play" /> Create room</>)}
              </button>
              <button className="ghost" type="button" onClick={onCreate} disabled={busy}>
                <Icon name="refresh" size={16} /> New room
              </button>
            </form>

            <div className="join-foot">
              <div className="mini-role crew"><Crewmate color="green" size={30} /><span><b>Crewmates</b> finish tasks and vote.</span></div>
              <div className="mini-role imp"><Crewmate color="red" size={30} /><span><b>Impostors</b> kill and lie.</span></div>
            </div>
          </section>
        </main>
      )}

      <footer className="menu-foot">
        <span>La Nave · build 1.1</span>
        <span>Server-authoritative · 20 ticks per second</span>
        <span>Free to play</span>
        <span>© 2026 Naveeduuu</span>
        <span>Powered by MDN</span>
      </footer>
    </div>
  );
}
