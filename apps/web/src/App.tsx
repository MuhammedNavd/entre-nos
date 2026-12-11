import { useCallback, useEffect, useRef, useState } from 'react';
import { NetClient, apiUrl, initApi } from './net';
import { Game } from './Game';
import { MainMenu } from './screens/MainMenu';
import { LobbyScreen } from './screens/Lobby';
import { Manual } from './ui/Manual';
import { GameMap, Lobby, Snapshot } from './game/types';

type Screen = 'join' | 'lobby' | 'game';
type ServerState = 'checking' | 'online' | 'offline';

export function App() {
  const [map, setMap] = useState<GameMap | null>(null);
  const [name, setName] = useState(() => localStorage.getItem('entrenos.name') ?? '');
  const [code, setCode] = useState('');
  const [screen, setScreen] = useState<Screen>('join');
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [myId, setMyId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [server, setServer] = useState<ServerState>('checking');
  const [toast, setToast] = useState('');
  const [manualOpen, setManualOpen] = useState(false);

  const netRef = useRef<NetClient | null>(null);
  const closingRef = useRef(false);
  const toastTimer = useRef(0);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3200);
  }, []);

  const loadMap = useCallback(async () => {
    setServer('checking');
    // The free host sleeps when no one plays. The first reply can take a
    // minute, so try three times before we show an error.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(apiUrl('/api/map'), { signal: AbortSignal.timeout(25000) });
        if (!res.ok) throw new Error('map');
        setMap(await res.json());
        setError('');
        setServer('online');
        return;
      } catch {
        if (attempt < 2) await new Promise((done) => setTimeout(done, 3000));
      }
    }
    setServer('offline');
    setError('The free game server did not answer. Wait a minute, then press Try again.');
  }, []);

  useEffect(() => {
    void (async () => {
      await initApi();
      await loadMap();
    })();

    const params = new URLSearchParams(location.search);
    const room = params.get('room');
    if (room) setCode(room.toUpperCase().slice(0, 6));
  }, [loadMap]);

  const handleMessage = useCallback(
    (msg: any) => {
      switch (msg.t) {
        case 'welcome':
          setMyId(msg.you);
          setScreen('lobby');
          setError('');
          window.history.replaceState(null, '', `?room=${msg.room}`);
          break;
        case 'lobby':
          setLobby(msg);
          if (msg.phase === 'lobby') {
            setScreen('lobby');
            setSnap(null);
          }
          break;
        case 'start':
          setScreen('game');
          break;
        case 'snap':
          if (msg.phase === 'lobby') {
            setSnap(null);
            setScreen('lobby');
            return;
          }
          setSnap(msg);
          break;
        case 'event':
          if (msg.kind === 'dead') showToast('You were killed. You are a ghost now.');
          if (msg.kind === 'kill') showToast(`You killed ${msg.victim}.`);
          if (msg.kind === 'visual') showToast(`${msg.name} finished a visual task: ${msg.task}.`);
          if (msg.kind === 'meeting') showToast(msg.emergency ? 'Emergency meeting called.' : 'A body was reported.');
          if (msg.kind === 'sabotageFixed') showToast('Sabotage fixed.');
          break;
        case 'error':
          setError(msg.message ?? 'Something went wrong.');
          break;
        case 'closed':
          netRef.current = null;
          if (!closingRef.current) {
            setError('Connection lost. The room may have closed.');
            setScreen('join');
            setSnap(null);
            setLobby(null);
          }
          break;
      }
    },
    [showToast],
  );

  const connect = useCallback(
    async (roomCode: string) => {
      const clean = name.trim();
      if (clean.length < 2) {
        setError('Enter a name with at least 2 characters.');
        return;
      }
      if (!roomCode) {
        setError('Enter a room code.');
        return;
      }

      setBusy(true);
      setError('');
      closingRef.current = false;
      localStorage.setItem('entrenos.name', clean);

      const net = new NetClient();
      net.onMessage(handleMessage);
      try {
        await net.connect(roomCode.trim().toUpperCase(), clean);
        netRef.current = net;
      } catch {
        setServer('offline');
        setError('Could not reach the game server. Try again in a moment.');
      } finally {
        setBusy(false);
      }
    },
    [name, handleMessage],
  );

  const createRoom = useCallback(async () => {
    if (name.trim().length < 2) {
      setError('Enter a name with at least 2 characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch(apiUrl('/api/rooms'), { method: 'POST' });
      if (!res.ok) throw new Error('room');
      const data = await res.json();
      await connect(data.code);
    } catch {
      setServer('offline');
      setError('Could not reach the game server. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }, [name, connect]);

  const joinRoom = useCallback(() => {
    if (code.trim()) void connect(code);
    else void createRoom();
  }, [code, connect, createRoom]);

  const leave = useCallback(() => {
    closingRef.current = true;
    netRef.current?.close();
    netRef.current = null;
    setSnap(null);
    setLobby(null);
    setScreen('join');
    setManualOpen(false);
    setCode('');
    window.history.replaceState(null, '', location.pathname);
  }, []);

  if (screen === 'game' && !snap) {
    return (
      <div className="boot-screen">
        <span className="blink" />
        <p>Dealing the roles…</p>
      </div>
    );
  }

  if (screen === 'game' && snap && map && netRef.current) {
    return (
      <>
        <Game
          net={netRef.current}
          map={map}
          snap={snap}
          onLeave={leave}
          onManual={() => setManualOpen(true)}
        />
        {manualOpen && <Manual onClose={() => setManualOpen(false)} />}
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  if (screen === 'lobby' && lobby && map && netRef.current) {
    return (
      <>
        <LobbyScreen
          lobby={lobby}
          map={map}
          myId={myId}
          net={netRef.current}
          onLeave={leave}
          onManual={() => setManualOpen(true)}
          onToast={showToast}
        />
        {manualOpen && <Manual onClose={() => setManualOpen(false)} />}
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  return (
    <>
              <MainMenu
          name={name}
          code={code}
          busy={busy}
          error={error}
          server={server}
          onRetry={() => void loadMap()}
          onName={setName}
        onCode={setCode}
        onJoin={joinRoom}
        onCreate={() => void createRoom()}
      />
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
