import { useEffect, useRef, useState } from 'react';
import { NetClient } from '../net';
import { Crewmate } from '../ui/Crewmate';
import { Icon } from '../ui/Icon';
import { COLORS, QUICK_CHAT, Snapshot } from './types';

interface Props {
  snap: Snapshot;
  net: NetClient;
}

export function Meeting({ snap, net }: Props) {
  const meeting = snap.meeting!;
  const me = snap.you;
  const myVote = meeting.votes?.[me.id] ?? (meeting.voted.includes(me.id) ? 'voted' : undefined);
  const canVote = !me.dead && meeting.voting && !myVote;
  const [text, setText] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [meeting.chat.length]);

  const counts = new Map<string, number>();
  if (meeting.votes) {
    for (const target of Object.values(meeting.votes)) counts.set(target, (counts.get(target) ?? 0) + 1);
  }

  const send = () => {
    const clean = text.trim();
    if (!clean) return;
    net.send({ t: 'chat', text: clean });
    setText('');
  };

  const title = meeting.emergency
    ? 'Emergency meeting'
    : `${meeting.reporter} reported a body`;

  return (
    <div className="meeting" role="dialog" aria-modal="true" aria-label="Meeting">
      <div className="meeting-sky" aria-hidden />
      <header className="meeting-head">
        <div className="meeting-title">
          <span className={`meeting-badge ${meeting.emergency ? 'sos' : 'body'}`}>
            <Icon name={meeting.emergency ? 'bell' : 'alert'} size={18} />
            {meeting.emergency ? 'SOS' : 'BODY'}
          </span>
          <div>
            <h2>{title}</h2>
            <p>
              {meeting.emergency
                ? 'Someone called everyone to the Cafeteria.'
                : `${meeting.victim} is dead. Talk, then vote.`}
            </p>
          </div>
        </div>
        <div className="meeting-timer-wrap">
          <div className={`timer-ring ${meeting.voting ? 'hot' : ''}`} style={{ ['--pct' as string]: `${Math.min(100, (meeting.endsIn / (meeting.voting ? snap.settings.votingTime : snap.settings.discussionTime)) * 100)}%` }}>
            <b>{Math.ceil(meeting.endsIn)}</b>
            <small>{meeting.voting ? 'vote' : 'talk'}</small>
          </div>
        </div>
      </header>

      <div className="meeting-body">
        <section className="vote-zone">
          <div className="vote-head">
            <h3>{meeting.voting ? 'Cast your vote' : 'Who is suspicious?'}</h3>
            <span className={`pill ${meeting.voting ? 'live' : ''}`}>
              {meeting.voting ? (canVote ? 'voting open' : 'your vote is in') : 'discussion'}
            </span>
          </div>

          <div className="vote-grid">
            {snap.players.map((p) => {
              const voted = meeting.voted.includes(p.id);
              const count = counts.get(p.id) ?? 0;
              const mine = meeting.votes?.[me.id] === p.id;
              const isMe = p.id === me.id;
              return (
                <button
                  key={p.id}
                  className={`vote-card ${voted ? 'voted' : ''} ${p.dead ? 'is-dead' : ''} ${mine ? 'mine' : ''} ${isMe ? 'self' : ''}`}
                  disabled={!canVote || p.dead || isMe}
                  onClick={() => net.send({ t: 'vote', target: p.id })}
                >
                  <Crewmate color={p.color} size={44} dead={p.dead} />
                  <span className="vote-name">
                    <b>{p.name}{isMe ? ' (you)' : ''}</b>
                    <small style={{ color: COLORS[p.color] ?? undefined }}>
                      {p.dead ? 'dead' : voted ? 'voted' : 'thinking…'}
                    </small>
                  </span>
                  {meeting.votes && count > 0 && <span className="vote-count">{count}</span>}
                  {voted && <span className="vote-check"><Icon name="check" size={14} /></span>}
                  {p.imp && me.dead && <span className="imp-mark">imp</span>}
                </button>
              );
            })}
            <button
              className={`vote-card skip ${meeting.votes?.[me.id] === 'skip' ? 'mine' : ''}`}
              disabled={!canVote}
              onClick={() => net.send({ t: 'vote', target: 'skip' })}
            >
              <span className="skip-icon">⤼</span>
              <span className="vote-name"><b>Skip vote</b><small>{meeting.anonymous ? 'secret ballot' : 'no one leaves'}</small></span>
            </button>
          </div>

          <div className="meeting-note">
            {me.dead ? (
              <><Icon name="skull" size={16} /> Ghosts cannot vote. You can still talk with other ghosts.</>
            ) : myVote ? (
              <><Icon name="check" size={16} /> Your vote is locked. The result comes when the timer ends.</>
            ) : meeting.voting ? (
              <><Icon name="lock" size={16} /> One vote each. A tie ejects nobody.</>
            ) : (
              <>Discussion is open. Voting starts when the timer ends.</>
            )}
          </div>
        </section>

        <section className="chat-zone">
          <div className="chat-head">
            <h3>Talk</h3>
            <span className="small muted">{meeting.anonymous ? 'anonymous votes' : 'named votes'}</span>
          </div>
          <div className="chat-log" ref={logRef}>
            {meeting.chat.length === 0 && (
              <div className="chat-empty">
                <Crewmate color="white" size={40} />
                <p>No messages yet. Say where you were.</p>
              </div>
            )}
            {meeting.chat.map((line, i) => (
              <p key={`${i}-${line.text.slice(0, 8)}`} className={`chat-line ${line.dead ? 'ghost' : ''}`}>
                <b style={{ color: COLORS[line.color] ?? '#fff' }}>{line.from}</b>
                {line.dead && <span className="ghost-tag">ghost</span>}
                <span>{line.text}</span>
              </p>
            ))}
          </div>

          <div className="quick-chat">
            {QUICK_CHAT.slice(0, 8).map((line) => (
              <button key={line} onClick={() => net.send({ t: 'chat', text: line })}>{line}</button>
            ))}
          </div>

          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={160}
              placeholder={me.dead ? 'Message the other ghosts…' : 'Say something useful…'}
              aria-label="Chat message"
            />
            <button className="primary" type="submit" disabled={!text.trim()}>
              Send
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
