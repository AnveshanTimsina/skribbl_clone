import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DISPLAY_NAME_MAX } from '@skribbl/shared';
import { getPublicRooms, postGuest, postLogout, postRefresh } from '../api';
import { connectWithToken, disconnectSocket, socket } from '../socket';
import { useGameStore } from '../store/gameStore';
import { AuthPanel } from '../components/AuthPanel';

const JOIN_ERRORS: Record<string, string> = {
  ROOM_NOT_FOUND: 'No room with that code.',
  GAME_IN_PROGRESS: 'That game has already started.',
  ROOM_FULL: 'That room is full.',
  INVALID_INPUT: 'Invalid room code.',
};

export function Home(): JSX.Element {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const prefillRoom = (params.get('room') ?? '').toUpperCase();

  const account = useGameStore((s) => s.account);
  const setAuth = useGameStore((s) => s.setAuth);
  const setSession = useGameStore((s) => s.setSession);
  const clearSession = useGameStore((s) => s.clearSession);
  const notice = useGameStore((s) => s.notice);
  const setNotice = useGameStore((s) => s.setNotice);
  const storedName = useGameStore((s) => s.name);

  const [name, setName] = useState(storedName ?? ''); // prefill for returning/disbanded guests
  const [code, setCode] = useState(prefillRoom);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const trimmedName = name.trim();
  const nameOk = account != null || (trimmedName.length >= 1 && trimmedName.length <= DISPLAY_NAME_MAX);

  // Validate the name on click (rather than silently disabling the button) so a
  // click always gives feedback instead of appearing to do nothing.
  function requireName(): boolean {
    if (nameOk) return true;
    setErr('Enter a name to play.');
    nameRef.current?.focus();
    return false;
  }

  async function authAndConnect(): Promise<void> {
    setNotice(null); // dismiss the disband notice once the player acts
    if (account) {
      const r = await postRefresh();
      if (r) {
        setSession(r);
        await connectWithToken(r.accessToken);
        return;
      }
    }
    const token = await postGuest(trimmedName);
    setAuth(token, trimmedName);
    await connectWithToken(token);
  }

  // Create a public room and make it discoverable; used as the Quick Play fallback.
  function createPublicRoom(): void {
    socket.timeout(8000).emit('createRoom', {}, (err, res) => {
      setBusy(false);
      if (err) return setErr('Server is not responding. Please try again.');
      if (res.ok) {
        socket.emit('changeSettings', { isPublic: true });
        navigate(`/room/${res.code}`);
      } else setErr('Could not start a match.');
    });
  }

  async function handleCreate(): Promise<void> {
    if (busy || !requireName()) return;
    setErr(null);
    setBusy(true);
    try {
      await authAndConnect();
      socket.timeout(8000).emit('createRoom', {}, (err, res) => {
        setBusy(false);
        if (err) return setErr('Server is not responding. Please try again.');
        if (res.ok) navigate(`/room/${res.code}`);
        else setErr('Could not create room.');
      });
    } catch (e) {
      setBusy(false);
      setErr((e as Error).message);
    }
  }

  async function handleJoin(): Promise<void> {
    if (busy || !requireName()) return;
    const c = code.trim().toUpperCase();
    if (c.length !== 6) {
      setErr('Room code must be 6 characters.');
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      await authAndConnect();
      socket.timeout(8000).emit('joinRoom', { code: c }, (err, res) => {
        setBusy(false);
        if (err) return setErr('Server is not responding. Please try again.');
        if (res.ok) navigate(`/room/${c}`);
        else setErr(JOIN_ERRORS[res.error] ?? 'Could not join room.');
      });
    } catch (e) {
      setBusy(false);
      setErr((e as Error).message);
    }
  }

  async function handleLogout(): Promise<void> {
    await postLogout();
    disconnectSocket();
    clearSession();
  }

  async function handleQuickPlay(): Promise<void> {
    if (busy || !requireName()) return;
    setErr(null);
    setBusy(true);
    try {
      await authAndConnect();
      const open = (await getPublicRooms()).find((r) => r.playerCount < r.maxPlayers);
      if (open) {
        // Try the matched room; if it can't be joined (full/closed/unreachable),
        // fall back to spinning up a fresh public room instead of failing.
        socket.timeout(8000).emit('joinRoom', { code: open.code }, (err, res) => {
          if (!err && res?.ok) {
            setBusy(false);
            navigate(`/room/${open.code}`);
          } else {
            createPublicRoom();
          }
        });
      } else {
        createPublicRoom();
      }
    } catch (e) {
      setBusy(false);
      setErr((e as Error).message);
    }
  }

  return (
    <main className="landing">
      <div className="landing-shell">
        {notice && (
          <div className="landing-notice" role="status">
            <span>{notice} Create a room or join another below.</span>
            <button className="link-btn" aria-label="Dismiss" onClick={() => setNotice(null)}>
              ✕
            </button>
          </div>
        )}
        <header className="landing-head">
          <h1>
            <span className="mark">Skribbl</span> Clone
          </h1>
          <p>Draw, guess, and outscore your friends in real time.</p>
        </header>

        <div className="landing-split">
          <section className="panel panel--play">
            <span className="panel-eyebrow">Fastest way in</span>
            <h2>Play now</h2>
            <p className="sub">No account needed — pick a name, jump into a match or spin up a private room.</p>

            <div className="stack">
              {account ? (
                <div className="account-row">
                  <span>
                    Playing as <span className="name">{account.username}</span>
                  </span>
                </div>
              ) : (
                <div>
                  <label className="field-label" htmlFor="guest-name">
                    Display name
                  </label>
                  <input
                    id="guest-name"
                    ref={nameRef}
                    className="input"
                    value={name}
                    maxLength={DISPLAY_NAME_MAX}
                    placeholder="Your name"
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              )}

              <button className="btn btn-primary btn-lg btn-block" disabled={busy} onClick={handleQuickPlay}>
                <BoltIcon />
                Quick Play
              </button>

              <div className="join-row">
                <input
                  className="input code-input"
                  value={code}
                  maxLength={6}
                  placeholder="ROOM CODE"
                  onChange={(e) => setCode(e.target.value)}
                />
                <button className="btn btn-ghost" disabled={busy} onClick={handleJoin}>
                  Join
                </button>
              </div>

              <button className="btn btn-ghost btn-block" disabled={busy} onClick={handleCreate}>
                Create a private room
              </button>

              {err && <p className="form-error">{err}</p>}

              <div className="divider">or</div>
              <button className="link-btn" onClick={() => navigate('/leaderboard')}>
                View the leaderboard →
              </button>
            </div>
          </section>

          <section className="panel panel--auth">
            {account ? (
              <>
                <h2>Account</h2>
                <p className="sub">You're signed in. Your stats and achievements are being tracked.</p>
                <div className="stack-sm">
                  <div className="account-row">
                    <span>
                      Signed in as <span className="name">{account.username}</span>
                    </span>
                  </div>
                  <button className="btn btn-ghost btn-block" onClick={() => navigate('/profile')}>
                    View profile
                  </button>
                  <button className="link-btn" onClick={handleLogout}>
                    Log out
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2>Sign in</h2>
                <p className="sub">Save your stats, climb the leaderboard, and unlock achievements.</p>
                <AuthPanel />
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function BoltIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" />
    </svg>
  );
}
