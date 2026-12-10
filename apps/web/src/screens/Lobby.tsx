import type { ReactNode } from 'react';
import { NetClient } from '../net';
import { Crewmate } from '../ui/Crewmate';
import { Icon } from '../ui/Icon';
import { GameMap, Lobby, Settings } from '../game/types';
import { MapSvg } from '../ui/MapSvg';

interface Props {
  lobby: Lobby;
  map: GameMap | null;
  myId: string;
  net: NetClient;
  onLeave: () => void;
  onManual: () => void;
  onToast: (text: string) => void;
}

export function LobbyScreen({ lobby, map, myId, net, onLeave, onManual, onToast }: Props) {
  const host = lobby.host === myId;
  const count = lobby.players.length;
  const needed = Math.max(0, lobby.min - count);
  const impostors = lobby.settings.impostors || autoImpostors(count);
  const canStart = count >= lobby.min;

  const patch = (value: Partial<Settings>) => net.send({ t: 'settings', patch: value });

  const copy = () => {
    const link = `${location.origin}${location.pathname}?room=${lobby.code}`;
    void navigator.clipboard?.writeText(link).then(
      () => onToast('Invite link copied.'),
      () => onToast(link),
    );
  };

  return (
    <div className="lobby">
      <div className="starfield" aria-hidden />
      <header className="lobby-top">
        <div className="logo small">
          <Crewmate color="red" size={30} />
          <span className="logo-text"><b>ENTRE NOS</b><small>La Nave</small></span>
        </div>
        <div className="lobby-tools">
          <button className="ghost icon-btn" onClick={onManual}><Icon name="book" size={17} /> How to play</button>
          <button className="ghost icon-btn danger" onClick={onLeave}><Icon name="leave" size={17} /> Leave</button>
        </div>
      </header>

      <main className="lobby-grid">
        <section className="crew-card">
          <div className="crew-head">
            <div>
              <span className="eyebrow">Room code</span>
              <h1 className="room-code">{lobby.code}</h1>
            </div>
            <button className="ghost icon-btn" onClick={copy}><Icon name="copy" size={17} /> Copy invite link</button>
          </div>

          <div className="crew-status">
            <span><b>{count}</b> / {lobby.max} players</span>
            <span className={`dot ${count >= 4 ? 'ok' : ''}`} />
            <span>{impostors} impostor{impostors === 1 ? '' : 's'}</span>
            {lobby.fillBots && <span className="pill">bots on</span>}
          </div>

          <div className="crew-grid">
            {lobby.players.map((p) => (
              <div key={p.id} className={`crew-tile ${p.id === myId ? 'me' : ''}`}>
                <Crewmate color={p.color} size={52} />
                <div className="crew-info">
                  <b>{p.name}</b>
                  <span>
                    {p.id === myId ? 'you' : p.bot ? 'bot' : 'ready'}
                    {p.host ? ' · host' : ''}
                  </span>
                </div>
                {p.host && <span className="crown" title="Host">★</span>}
              </div>
            ))}
            {Array.from({ length: Math.max(0, Math.min(6, lobby.min) - count) }).map((_, i) => (
              <div key={`empty-${i}`} className="crew-tile empty">
                <span className="empty-plus">+</span>
                <div className="crew-info"><b>Empty seat</b><span>waiting…</span></div>
              </div>
            ))}
          </div>

          <div className="crew-actions">
            <label className="toggle">
              <input
                type="checkbox"
                checked={lobby.fillBots}
                disabled={!host}
                onChange={(e) => net.send({ t: 'bots', on: e.target.checked })}
              />
              <span>Fill with bots</span>
            </label>

            {host ? (
              <button className="primary big" disabled={!canStart} onClick={() => net.send({ t: 'start' })}>
                <Icon name="play" /> {canStart ? 'Start match' : `Need ${needed} more`}
              </button>
            ) : (
              <span className="waiting"><span className="blink" /> Waiting for the host…</span>
            )}
          </div>

          <div className="lobby-map">
            {map ? <MapSvg map={map} labels={false} className="thumb" /> : <div className="thumb loading" />}
            <div className="lobby-map-copy">
              <span className="eyebrow">Map</span>
              <strong>{map?.name ?? 'La Nave'}</strong>
              <p>14 rooms · 2 vent networks · emergency button in the Cafeteria.</p>
              <button className="ghost icon-btn small" onClick={onManual}><Icon name="map" size={15} /> Read the map guide</button>
            </div>
          </div>
        </section>

        <aside className="settings-card">
          <header>
            <div>
              <span className="eyebrow">Game rules</span>
              <h2>Settings</h2>
            </div>
            {!host && <span className="lock"><Icon name="lock" size={14} /> host only</span>}
          </header>

          <div className="settings-scroll">
            <SettingRow label="Impostors" hint={lobby.settings.impostors ? 'fixed' : 'auto by player count'}>
              <Segmented
                value={String(lobby.settings.impostors)}
                options={[['0', 'Auto'], ['1', '1'], ['2', '2'], ['3', '3']]}
                disabled={!host}
                onChange={(v) => patch({ impostors: Number(v) })}
              />
            </SettingRow>

            <SettingRow label="Emergency meetings" hint="per player">
              <Stepper value={lobby.settings.emergencyMeetings} min={0} max={3} disabled={!host} onChange={(v) => patch({ emergencyMeetings: v })} />
            </SettingRow>

            <SettingRow label="Discussion time" hint={`${lobby.settings.discussionTime}s`}>
              <Stepper value={lobby.settings.discussionTime} min={15} max={120} step={15} disabled={!host} onChange={(v) => patch({ discussionTime: v })} />
            </SettingRow>

            <SettingRow label="Voting time" hint={`${lobby.settings.votingTime}s`}>
              <Stepper value={lobby.settings.votingTime} min={15} max={120} step={15} disabled={!host} onChange={(v) => patch({ votingTime: v })} />
            </SettingRow>

            <SettingRow label="Player speed" hint={`${lobby.settings.playerSpeed}×`}>
              <Segmented
                value={String(lobby.settings.playerSpeed)}
                options={[['0.75', '0.75×'], ['1', '1×'], ['1.25', '1.25×'], ['1.5', '1.5×']]}
                disabled={!host}
                onChange={(v) => patch({ playerSpeed: Number(v) })}
              />
            </SettingRow>

            <SettingRow label="Crew vision" hint={`${lobby.settings.crewVision}×`}>
              <Segmented
                value={String(lobby.settings.crewVision)}
                options={[['0.5', '0.5×'], ['1', '1×'], ['1.5', '1.5×']]}
                disabled={!host}
                onChange={(v) => patch({ crewVision: Number(v) })}
              />
            </SettingRow>

            <SettingRow label="Impostor vision" hint={`${lobby.settings.impostorVision}×`}>
              <Segmented
                value={String(lobby.settings.impostorVision)}
                options={[['1', '1×'], ['1.25', '1.25×'], ['1.5', '1.5×'], ['2', '2×']]}
                disabled={!host}
                onChange={(v) => patch({ impostorVision: Number(v) })}
              />
            </SettingRow>

            <SettingRow label="Kill cooldown" hint={`${lobby.settings.killCooldown}s`}>
              <Stepper value={lobby.settings.killCooldown} min={10} max={60} step={5} disabled={!host} onChange={(v) => patch({ killCooldown: v })} />
            </SettingRow>

            <SettingRow label="Kill distance">
              <Segmented
                value={lobby.settings.killDistance}
                options={[['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']]}
                disabled={!host}
                onChange={(v) => patch({ killDistance: v as Settings['killDistance'] })}
              />
            </SettingRow>

            <SettingRow label="Task bar updates">
              <Segmented
                value={lobby.settings.taskBarUpdates}
                options={[['always', 'Always'], ['meetings', 'Meetings'], ['never', 'Never']]}
                disabled={!host}
                onChange={(v) => patch({ taskBarUpdates: v as Settings['taskBarUpdates'] })}
              />
            </SettingRow>

            <SettingRow label="Tasks" hint="common / long / short">
              <div className="triple">
                <Stepper value={lobby.settings.commonTasks} min={0} max={2} disabled={!host} onChange={(v) => patch({ commonTasks: v })} />
                <Stepper value={lobby.settings.longTasks} min={0} max={3} disabled={!host} onChange={(v) => patch({ longTasks: v })} />
                <Stepper value={lobby.settings.shortTasks} min={0} max={5} disabled={!host} onChange={(v) => patch({ shortTasks: v })} />
              </div>
            </SettingRow>

            <SettingRow label="Confirm ejects">
              <Toggle checked={lobby.settings.confirmEjects} disabled={!host} onChange={(v) => patch({ confirmEjects: v })} />
            </SettingRow>
            <SettingRow label="Visual tasks">
              <Toggle checked={lobby.settings.visualTasks} disabled={!host} onChange={(v) => patch({ visualTasks: v })} />
            </SettingRow>
            <SettingRow label="Anonymous votes">
              <Toggle checked={lobby.settings.anonymousVotes} disabled={!host} onChange={(v) => patch({ anonymousVotes: v })} />
            </SettingRow>
          </div>

          <footer className="settings-foot">
            <Icon name="shield" size={15} />
            <span>The server checks and limits every value.</span>
          </footer>
        </aside>
      </main>
    </div>
  );
}

function autoImpostors(players: number): number {
  return players <= 6 ? 1 : players <= 10 ? 2 : 3;
}

function SettingRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="setting-row">
      <div className="setting-label">
        <b>{label}</b>
        {hint && <span>{hint}</span>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}

function Segmented({
  value,
  options,
  disabled,
  onChange,
}: {
  value: string;
  options: [string, string][];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="segmented">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={value === key ? 'on' : ''}
          disabled={disabled}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Stepper({
  value,
  min,
  max,
  step = 1,
  disabled,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div className="stepper">
      <button type="button" disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
      <span>{value}</span>
      <button type="button" disabled={disabled || value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    </div>
  );
}

function Toggle({ checked, disabled, onChange }: { checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`switch ${checked ? 'on' : ''}`}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}
