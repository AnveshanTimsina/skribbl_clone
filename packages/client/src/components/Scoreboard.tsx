import type { CSSProperties } from 'react';
import type { GameEnded } from '@skribbl/shared';

export function Scoreboard({
  entries,
  onClose,
}: {
  entries: GameEnded['scoreboard'];
  onClose?: () => void;
}): JSX.Element {
  return (
    <div style={styles.overlay}>
      <div style={styles.box}>
        <h2 style={{ marginTop: 0 }}>🏆 Final Scores</h2>
        <ol style={styles.list}>
          {entries.map((e, i) => (
            <li key={e.playerId} style={styles.row}>
              <span>
                {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`} {e.name}
              </span>
              <strong>{e.score}</strong>
            </li>
          ))}
        </ol>
        {onClose && (
          <button style={styles.button} onClick={onClose}>
            Back to lobby
          </button>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  overlay: { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(17,24,39,0.6)', borderRadius: 10, zIndex: 10 },
  box: { background: 'white', padding: 24, borderRadius: 12, minWidth: 280, boxShadow: '0 8px 32px rgba(0,0,0,0.25)' },
  list: { listStyle: 'none', padding: 0, margin: '0 0 16px' },
  row: { display: 'flex', justifyContent: 'space-between', padding: '8px 4px', borderBottom: '1px solid #f3f4f6', fontSize: 18 },
  button: { width: '100%', padding: '10px 16px', borderRadius: 8, border: 'none', background: '#415a77', color: 'white', fontWeight: 700, cursor: 'pointer' },
};
