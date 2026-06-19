import { useState } from 'react';
import { oauthUrl, postLogin, postRegister } from '../api';
import { socket } from '../socket';
import { useGameStore } from '../store/gameStore';

export function AuthPanel(): JSX.Element {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [usernameOrEmail, setUoe] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setSession = useGameStore((s) => s.setSession);

  async function submit(): Promise<void> {
    setErr(null);
    setBusy(true);
    try {
      const resp =
        mode === 'login'
          ? await postLogin(usernameOrEmail, password)
          : await postRegister(usernameOrEmail, email, password);
      setSession(resp);
      // If already connected as a guest in a room, upgrade that seat in place.
      if (socket.connected) socket.emit('reauth', { token: resp.accessToken });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-sm">
      <div className="tabs">
        <button className={tab(mode === 'login')} onClick={() => setMode('login')}>
          Log in
        </button>
        <button className={tab(mode === 'register')} onClick={() => setMode('register')}>
          Register
        </button>
      </div>

      <input
        className="input"
        placeholder={mode === 'login' ? 'Username or email' : 'Username'}
        value={usernameOrEmail}
        onChange={(e) => setUoe(e.target.value)}
      />
      {mode === 'register' && (
        <input className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      )}
      <input
        className="input"
        type="password"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <button className="btn btn-primary btn-block" disabled={busy} onClick={submit}>
        {mode === 'login' ? 'Log in' : 'Create account'}
      </button>

      <div className="divider">or continue with</div>

      <div className="social">
        <a className="social-btn social-google" href={oauthUrl('google')}>
          <GoogleIcon />
          Google
        </a>
        <a className="social-btn social-discord" href={oauthUrl('discord')}>
          <DiscordIcon />
          Discord
        </a>
      </div>

      {err && <p className="form-error">{err}</p>}
    </div>
  );
}

const tab = (active: boolean): string => `tab${active ? ' active' : ''}`;

function GoogleIcon(): JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.859-3.048.859-2.344 0-4.328-1.583-5.036-3.71H.957v2.332A8.997 8.997 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.346l2.582-2.581C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
      />
    </svg>
  );
}

function DiscordIcon(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 71 55" fill="currentColor" aria-hidden="true">
      <path d="M60.105 4.898A58.55 58.55 0 0 0 45.653.41a.22.22 0 0 0-.233.11 40.784 40.784 0 0 0-1.8 3.697c-5.456-.817-10.886-.817-16.23 0-.485-1.164-1.201-2.587-1.828-3.697a.229.229 0 0 0-.233-.11 58.385 58.385 0 0 0-14.451 4.488.207.207 0 0 0-.095.082C1.578 18.73-.943 32.143.293 45.39a.244.244 0 0 0 .093.167 58.88 58.88 0 0 0 17.72 8.96.23.23 0 0 0 .249-.082 42.08 42.08 0 0 0 3.627-5.9.225.225 0 0 0-.123-.312 38.772 38.772 0 0 1-5.539-2.64.228.228 0 0 1-.022-.378c.372-.279.744-.569 1.1-.862a.22.22 0 0 1 .23-.03c11.62 5.305 24.199 5.305 35.682 0a.219.219 0 0 1 .233.027c.356.293.728.586 1.103.865a.228.228 0 0 1-.02.378 36.384 36.384 0 0 1-5.54 2.637.227.227 0 0 0-.121.315 47.249 47.249 0 0 0 3.624 5.897.228.228 0 0 0 .249.084 58.668 58.668 0 0 0 17.747-8.96.228.228 0 0 0 .092-.164c1.48-15.315-2.48-28.618-10.497-40.412a.18.18 0 0 0-.093-.084Zm-36.38 32.427c-3.498 0-6.38-3.212-6.38-7.156 0-3.944 2.826-7.156 6.38-7.156 3.582 0 6.437 3.24 6.381 7.156 0 3.944-2.827 7.156-6.38 7.156Zm23.593 0c-3.498 0-6.38-3.212-6.38-7.156 0-3.944 2.826-7.156 6.38-7.156 3.582 0 6.437 3.24 6.381 7.156 0 3.944-2.799 7.156-6.38 7.156Z" />
    </svg>
  );
}
