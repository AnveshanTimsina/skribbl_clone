import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { postRefresh } from './api';
import { useGameStore } from './store/gameStore';
import { Home } from './pages/Home';
import { Lobby } from './pages/Lobby';
import { Profile } from './pages/Profile';
import { Leaderboard } from './pages/Leaderboard';

export function App(): JSX.Element {
  const setSession = useGameStore((s) => s.setSession);
  // Restore a logged-in session from the refresh cookie (also completes OAuth redirect).
  useEffect(() => {
    postRefresh()
      .then((resp) => {
        if (resp) setSession(resp);
      })
      .catch(() => {});
  }, [setSession]);

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/room/:code" element={<Lobby />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
    </Routes>
  );
}
