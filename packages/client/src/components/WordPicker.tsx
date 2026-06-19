import type { CSSProperties } from 'react';

export function WordPicker({
  choices,
  onPick,
}: {
  choices: string[];
  onPick: (word: string) => void;
}): JSX.Element {
  return (
    <div style={styles.overlay}>
      <div style={styles.box}>
        <h3 style={{ margin: '0 0 12px' }}>Choose a word to draw</h3>
        <div style={styles.row}>
          {choices.map((w) => (
            <button key={w} style={styles.choice} onClick={() => onPick(w)}>
              {w}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  overlay: { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.85)', borderRadius: 10 },
  box: { textAlign: 'center' },
  row: { display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
  choice: { padding: '12px 18px', borderRadius: 10, border: 'none', background: '#415a77', color: 'white', fontWeight: 700, fontSize: 16, cursor: 'pointer' },
};
