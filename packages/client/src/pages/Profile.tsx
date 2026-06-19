import { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AchievementDto, MatchHistory, PlayerStats } from '@skribbl/shared';
import { getAchievements, getHistory, getStats } from '../api';
import { useGameStore } from '../store/gameStore';

export function Profile(): JSX.Element {
  const navigate = useNavigate();
  const accessToken = useGameStore((s) => s.accessToken);
  const account = useGameStore((s) => s.account);
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [history, setHistory] = useState<MatchHistory | null>(null);
  const [achievements, setAchievements] = useState<AchievementDto[]>([]);
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (!accessToken) {
      navigate('/');
      return;
    }
    getStats(accessToken).then(setStats).catch(() => {});
    getAchievements(accessToken).then(setAchievements).catch(() => {});
  }, [accessToken, navigate]);
  useEffect(() => {
    if (accessToken) getHistory(accessToken, page).then(setHistory).catch(() => {});
  }, [accessToken, page]);

  const pages = history ? Math.ceil(history.total / history.pageSize) : 0;

  return (
    <main style={styles.page}>
      <div style={styles.card}>
        <button style={styles.back} onClick={() => navigate('/')}>
          ← Back
        </button>
        <h1 style={{ marginTop: 0 }}>{account?.username}</h1>
        {stats && (
          <div style={styles.stats}>
            <Stat label="Games" value={stats.gamesPlayed} />
            <Stat label="Wins" value={stats.wins} />
            <Stat label="Points" value={stats.totalPoints} />
            <Stat label="Words guessed" value={stats.wordsGuessedCorrect} />
            <Stat label="Fastest guess" value={stats.fastestGuessMs == null ? '—' : `${(stats.fastestGuessMs / 1000).toFixed(1)}s`} />
            <Stat label="Avg place" value={stats.avgPlacement == null ? '—' : stats.avgPlacement.toFixed(2)} />
          </div>
        )}
        <h2 style={{ fontSize: 16 }}>Achievements</h2>
        <div style={styles.achievements}>
          {achievements.map((a) => (
            <div
              key={a.key}
              title={a.description}
              style={{ ...styles.ach, opacity: a.unlockedAt ? 1 : 0.4 }}
            >
              <div style={{ fontSize: 20 }}>{a.unlockedAt ? '🏆' : '🔒'}</div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{a.name}</div>
              <div style={{ fontSize: 11, color: '#6b7280' }}>{a.description}</div>
            </div>
          ))}
        </div>

        <h2 style={{ fontSize: 16 }}>Match history</h2>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Ended</th>
              <th style={styles.th}>Score</th>
              <th style={styles.th}>Place</th>
              <th style={styles.th}>Rounds</th>
            </tr>
          </thead>
          <tbody>
            {history?.entries.map((e) => (
              <tr key={e.gameId}>
                <td style={styles.td}>{e.endedAt ? new Date(e.endedAt).toLocaleString() : '—'}</td>
                <td style={styles.td}>{e.finalScore}</td>
                <td style={styles.td}>{e.placement}</td>
                <td style={styles.td}>{e.numRounds}</td>
              </tr>
            ))}
            {history && history.entries.length === 0 && (
              <tr>
                <td style={styles.td} colSpan={4}>
                  No games yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {pages > 1 && (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 8 }}>
            <button disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              Prev
            </button>
            <span>
              {page + 1} / {pages}
            </span>
            <button disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number | string }): JSX.Element {
  return (
    <div style={styles.stat}>
      <div style={{ fontSize: 22, fontWeight: 800 }}>{value}</div>
      <div style={{ fontSize: 12, color: '#6b7280' }}>{label}</div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  page: { fontFamily: 'sans-serif', minHeight: '100vh', background: '#e0e1dd', display: 'grid', placeItems: 'center', padding: 20 },
  card: { background: 'white', padding: 24, borderRadius: 12, width: 560, maxWidth: '100%', boxShadow: '0 4px 24px rgba(0,0,0,0.08)' },
  back: { border: 'none', background: 'none', cursor: 'pointer', color: '#415a77', padding: 0, marginBottom: 8 },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, margin: '12px 0 20px' },
  stat: { background: '#f9fafb', borderRadius: 10, padding: 12, textAlign: 'center' },
  achievements: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginBottom: 20 },
  ach: { background: '#f9fafb', borderRadius: 10, padding: 10, textAlign: 'center' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 14 },
  th: { textAlign: 'left', borderBottom: '2px solid #e5e7eb', padding: '6px 4px' },
  td: { borderBottom: '1px solid #f3f4f6', padding: '6px 4px' },
};
