import { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Leaderboard as LB } from '@skribbl/shared';
import { getLeaderboard } from '../api';

export function Leaderboard(): JSX.Element {
  const navigate = useNavigate();
  const [type, setType] = useState<'alltime' | 'weekly'>('alltime');
  const [lb, setLb] = useState<LB | null>(null);

  useEffect(() => {
    let live = true;
    getLeaderboard(type)
      .then((d) => live && setLb(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [type]);

  return (
    <main style={styles.page}>
      <div style={styles.card}>
        <button style={styles.back} onClick={() => navigate('/')}>
          ← Back
        </button>
        <h1 style={{ marginTop: 0 }}>Leaderboard</h1>
        <div style={styles.tabs}>
          <button style={tab(type === 'alltime')} onClick={() => setType('alltime')}>
            All-time
          </button>
          <button style={tab(type === 'weekly')} onClick={() => setType('weekly')}>
            This week
          </button>
        </div>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>#</th>
              <th style={styles.th}>Player</th>
              <th style={{ ...styles.th, textAlign: 'right' }}>Points</th>
            </tr>
          </thead>
          <tbody>
            {lb?.entries.map((e) => (
              <tr key={e.userId}>
                <td style={styles.td}>{e.rank}</td>
                <td style={styles.td}>{e.username}</td>
                <td style={{ ...styles.td, textAlign: 'right' }}>{e.points}</td>
              </tr>
            ))}
            {lb && lb.entries.length === 0 && (
              <tr>
                <td style={styles.td} colSpan={3}>
                  No entries yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}

const tab = (active: boolean): CSSProperties => ({
  flex: 1,
  padding: '8px',
  border: 'none',
  cursor: 'pointer',
  background: active ? '#415a77' : '#e5e7eb',
  color: active ? 'white' : '#111827',
  fontWeight: 600,
});

const styles: Record<string, CSSProperties> = {
  page: { fontFamily: 'sans-serif', minHeight: '100vh', background: '#e0e1dd', display: 'grid', placeItems: 'center', padding: 20 },
  card: { background: 'white', padding: 24, borderRadius: 12, width: 460, maxWidth: '100%', boxShadow: '0 4px 24px rgba(0,0,0,0.08)' },
  back: { border: 'none', background: 'none', cursor: 'pointer', color: '#415a77', padding: 0, marginBottom: 8 },
  tabs: { display: 'flex', borderRadius: 8, overflow: 'hidden', marginBottom: 12 },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 15 },
  th: { textAlign: 'left', borderBottom: '2px solid #e5e7eb', padding: '8px 4px' },
  td: { borderBottom: '1px solid #f3f4f6', padding: '8px 4px' },
};
