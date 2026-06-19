import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PLAYERS_MIN, type RoomSettings } from '@skribbl/shared';
import { connectWithToken, disconnectSocket, socket } from '../socket';
import { storedSession, useGameStore } from '../store/gameStore';
import { drawBus } from '../store/drawBus';
import { Canvas } from '../components/Canvas';
import { Timer } from '../components/Timer';
import { WordPicker } from '../components/WordPicker';
import { Scoreboard } from '../components/Scoreboard';
import { SettingsPanel } from '../components/SettingsPanel';
import { Toasts } from '../components/Toasts';

export function Lobby(): JSX.Element {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();

  const roomState = useGameStore((s) => s.roomState);
  const messages = useGameStore((s) => s.messages);
  const selfId = useGameStore((s) => s.selfId);
  const token = useGameStore((s) => s.token);
  const choices = useGameStore((s) => s.choices);
  const myWord = useGameStore((s) => s.myWord);
  const turnEnd = useGameStore((s) => s.turnEnd);
  const scoreboard = useGameStore((s) => s.scoreboard);
  const toasts = useGameStore((s) => s.toasts);
  const error = useGameStore((s) => s.error);
  const notice = useGameStore((s) => s.notice);
  const resetRoom = useGameStore((s) => s.resetRoom);
  const setScoreboard = useGameStore((s) => s.setScoreboard);
  const setAuth = useGameStore((s) => s.setAuth);
  const setCurrentRoom = useGameStore((s) => s.setCurrentRoom);

  const [text, setText] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  // On a refresh (no in-memory token) recover from sessionStorage and reconnect;
  // the 'connect' handler then rejoins by token sub to restore our seat.
  useEffect(() => {
    if (token) {
      setCurrentRoom(code ?? null);
      return;
    }
    const sess = storedSession();
    if (sess) {
      setAuth(sess.token, sess.name);
      setCurrentRoom(code ?? null);
      connectWithToken(sess.token).catch(() => navigate(`/?room=${code ?? ''}`));
    } else {
      navigate(`/?room=${code ?? ''}`);
    }
  }, [token, code, navigate, setAuth, setCurrentRoom]);
  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight);
  }, [messages]);
  // The room was disbanded (host left) -> drop back to Home, which shows the notice.
  useEffect(() => {
    if (notice) {
      drawBus.reset();
      navigate('/');
    }
  }, [notice, navigate]);

  const phase = roomState?.phase ?? 'LOBBY';
  const players = roomState?.players ?? [];
  const isHost = !!roomState && roomState.hostId === selfId;
  const amDrawer = !!roomState && roomState.drawerId === selfId;
  const canvasIsDrawer = phase === 'DRAWING' && amDrawer;
  const drawerName = players.find((p) => p.id === roomState?.drawerId)?.name ?? '';
  const wordToShow = canvasIsDrawer ? (myWord ?? '') : (roomState?.maskedWord ?? '');

  function send(e: FormEvent): void {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    if (phase === 'DRAWING' && !amDrawer) socket.emit('guess', { text: t });
    else socket.emit('chatMessage', { text: t });
    setText('');
  }
  function start(): void {
    socket.emit('startGame', {});
  }
  function leave(): void {
    setCurrentRoom(null); // stop auto-rejoin on reconnect
    // Disconnect only AFTER the server processed the leave, so the host's
    // departure reliably promotes/disbands instead of racing into a disconnect.
    socket.timeout(2000).emit('leaveRoom', {}, () => disconnectSocket());
    resetRoom();
    drawBus.reset();
    navigate('/');
  }
  function changeSetting(partial: Partial<RoomSettings>): void {
    socket.emit('changeSettings', partial);
  }

  const guessMode = phase === 'DRAWING' && !amDrawer;
  const muted = phase === 'DRAWING' && amDrawer;

  let statusText = '';
  if (phase === 'LOBBY') statusText = 'Waiting in lobby';
  else if (phase === 'WORD_SELECTION') statusText = amDrawer ? 'Your turn — choose a word' : `${drawerName} is choosing a word`;
  else if (phase === 'DRAWING') statusText = amDrawer ? 'You are drawing!' : `${drawerName} is drawing`;
  else if (phase === 'TURN_END') statusText = 'Turn over';

  return (
    <main className="room-page">
      <header style={styles.header}>
        <div>
          <strong>Room</strong> <code style={styles.code}>{code}</code>
          {phase !== 'LOBBY' && roomState && (
            <span style={{ marginLeft: 12, color: '#6b7280' }}>
              Round {roomState.round}/{roomState.totalRounds}
            </span>
          )}
        </div>
        <div style={styles.status}>
          {statusText}
          {(phase === 'WORD_SELECTION' || phase === 'DRAWING' || phase === 'TURN_END') && roomState && (
            <span style={{ marginLeft: 10 }}>
              <Timer endsAt={roomState.endsAt} tick={phase === 'DRAWING'} />
            </span>
          )}
        </div>
        <button style={styles.leave} onClick={leave}>
          Leave
        </button>
      </header>

      <Toasts />
      {error && <div style={styles.errorBar} onClick={() => useGameStore.getState().setError(null)}>{error}</div>}
      <div className="room-body" style={styles.body}>
        <section style={{ ...styles.panel, display: 'flex', flexDirection: 'column' }}>
          <h2 style={styles.h2}>Players ({players.length})</h2>
          <ul style={styles.list}>
            {players.map((p) => (
              <li key={p.id} style={styles.playerRow}>
                <span>
                  {p.id === roomState?.drawerId ? '✏️ ' : ''}
                  {p.name}
                  {p.id === selfId ? ' (you)' : ''}
                </span>
                <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {phase === 'DRAWING' && p.hasGuessed && p.id !== roomState?.drawerId && (
                    <span style={{ color: '#10b981' }}>✓</span>
                  )}
                  {p.isHost && <span style={styles.hostBadge}>HOST</span>}
                  <strong>{p.score}</strong>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section style={{ ...styles.panel, position: 'relative', overflow: 'hidden' }}>
          {phase === 'DRAWING' && (
            <div style={styles.word}>
              {[...wordToShow].map((ch, i) => (
                <span key={i} style={{ marginRight: ch === ' ' ? 12 : 4 }}>
                  {ch === ' ' ? ' ' : ch}
                </span>
              ))}
            </div>
          )}

          <Canvas isDrawer={canvasIsDrawer} />

          {toasts
            .filter((t) => t.kind === 'points')
            .map((t) => (
              <div key={t.id} className="points-float">
                {t.text}
              </div>
            ))}

          {phase === 'LOBBY' && roomState && (
            <div style={{ ...styles.overlay, overflow: 'auto' }}>
              <div style={{ textAlign: 'center' }}>
                <SettingsPanel settings={roomState.settings} isHost={isHost} onChange={changeSetting} />
                <div style={{ marginTop: 12 }}>
                  {isHost ? (
                    <>
                      <button
                        style={{ ...styles.bigBtn, opacity: players.length >= PLAYERS_MIN ? 1 : 0.5 }}
                        disabled={players.length < PLAYERS_MIN}
                        onClick={start}
                      >
                        Start game
                      </button>
                      {players.length < PLAYERS_MIN && (
                        <p style={{ color: '#6b7280' }}>Need at least {PLAYERS_MIN} players</p>
                      )}
                    </>
                  ) : (
                    <p style={{ color: '#6b7280' }}>Waiting for the host to start…</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {phase === 'WORD_SELECTION' && amDrawer && choices && (
            <WordPicker choices={choices} onPick={(w) => socket.emit('selectWord', { word: w })} />
          )}
          {phase === 'WORD_SELECTION' && !amDrawer && (
            <div style={styles.overlay}>
              <p style={{ color: '#6b7280' }}>{drawerName} is choosing a word…</p>
            </div>
          )}

          {phase === 'TURN_END' && turnEnd && (
            <div style={styles.overlay}>
              <div style={{ textAlign: 'center' }} className="reveal-pop">
                <h3 style={{ margin: 0 }}>The word was</h3>
                <div style={{ fontSize: 28, fontWeight: 800, margin: '6px 0 14px' }}>{turnEnd.word}</div>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {turnEnd.deltas
                    .filter((d) => d.delta > 0)
                    .map((d) => (
                      <li key={d.playerId}>
                        {players.find((p) => p.id === d.playerId)?.name ?? '?'}: +{d.delta}
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          )}

          {scoreboard && <Scoreboard entries={scoreboard} onClose={() => setScoreboard(null)} />}
        </section>

        <section style={{ ...styles.panel, display: 'flex', flexDirection: 'column' }}>
          <h2 style={styles.h2}>{guessMode ? 'Guess!' : 'Chat'}</h2>
          <div ref={logRef} style={styles.chatLog}>
            {messages.map((m) =>
              m.kind === 'system' ? (
                <div key={m.id} style={styles.system}>
                  {m.text}
                </div>
              ) : m.kind === 'correct' ? (
                <div key={m.id} style={styles.correct}>
                  {m.text}
                </div>
              ) : (
                <div key={m.id}>
                  <strong>{m.name}:</strong> {m.text}
                </div>
              ),
            )}
          </div>
          <form onSubmit={send} style={styles.chatForm}>
            <input
              style={styles.chatInput}
              value={text}
              maxLength={200}
              disabled={muted}
              placeholder={muted ? "You're drawing — no guessing" : guessMode ? 'Type your guess…' : 'Type a message…'}
              onChange={(e) => setText(e.target.value)}
            />
            <button style={styles.send} type="submit" disabled={muted}>
              Send
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

const styles: Record<string, CSSProperties> = {
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '12px 20px', background: 'white', borderBottom: '1px solid #e5e7eb' },
  status: { fontWeight: 600, color: '#415a77' },
  code: { background: 'rgba(65,90,119,0.12)', padding: '2px 8px', borderRadius: 6, fontSize: 18, letterSpacing: 2 },
  leave: { padding: '8px 14px', borderRadius: 8, border: 'none', background: '#ef4444', color: 'white', cursor: 'pointer' },
  body: { display: 'grid', gridTemplateColumns: '240px 1fr 300px', gap: 16, padding: 16, flex: 1, minHeight: 0 },
  errorBar: { background: '#fee2e2', color: '#991b1b', padding: '8px 16px', textAlign: 'center', cursor: 'pointer' },
  panel: { background: 'white', borderRadius: 12, padding: 16, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', minHeight: 0 },
  h2: { marginTop: 0, fontSize: 16 },
  list: { listStyle: 'none', padding: 0, margin: 0, flex: 1, minHeight: 0, overflowY: 'auto' },
  playerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 4px', borderBottom: '1px solid #f3f4f6' },
  hostBadge: { fontSize: 11, fontWeight: 700, background: '#415a77', color: '#e0e1dd', padding: '2px 6px', borderRadius: 999 },
  word: { textAlign: 'center', fontFamily: 'monospace', fontSize: 26, letterSpacing: 2, marginBottom: 8, minHeight: 32 },
  overlay: { position: 'absolute', inset: 16, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.9)', borderRadius: 10 },
  bigBtn: { padding: '14px 28px', borderRadius: 12, border: 'none', background: '#415a77', color: 'white', fontWeight: 800, fontSize: 18, cursor: 'pointer' },
  chatLog: { flex: 1, overflowY: 'auto', border: '1px solid #f3f4f6', borderRadius: 8, padding: 8, minHeight: 0, fontSize: 14 },
  system: { color: '#9ca3af', fontStyle: 'italic' },
  correct: { color: '#10b981', fontWeight: 700 },
  chatForm: { display: 'flex', gap: 8, marginTop: 8 },
  chatInput: { flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid #d1d5db' },
  send: { padding: '8px 14px', borderRadius: 8, border: 'none', background: '#415a77', color: 'white', cursor: 'pointer' },
};
