import type { CSSProperties } from 'react';

export type ToolMode = 'pen' | 'eraser' | 'fill';

export const PALETTE = [
  '#111827', '#ffffff', '#ef4444', '#f97316', '#f59e0b', '#10b981',
  '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#a16207', '#9ca3af',
];
export const BRUSH_SIZES = [2, 6, 14, 28];

interface ToolbarProps {
  color: string;
  setColor: (c: string) => void;
  width: number;
  setWidth: (w: number) => void;
  tool: ToolMode;
  setTool: (t: ToolMode) => void;
  onClear: () => void;
  onUndo: () => void;
}

export function Toolbar(props: ToolbarProps): JSX.Element {
  const { color, setColor, width, setWidth, tool, setTool, onClear, onUndo } = props;
  return (
    <div style={styles.bar}>
      <div style={styles.group}>
        {PALETTE.map((c) => (
          <button
            key={c}
            aria-label={`color ${c}`}
            onClick={() => {
              setColor(c);
              if (tool !== 'fill') setTool('pen');
            }}
            style={{
              ...styles.swatch,
              background: c,
              outline: color.toLowerCase() === c.toLowerCase() ? '3px solid #415a77' : '1px solid #d1d5db',
            }}
          />
        ))}
        <input
          type="color"
          aria-label="custom color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          style={styles.colorInput}
        />
      </div>

      <div style={styles.group}>
        {BRUSH_SIZES.map((w) => (
          <button
            key={w}
            aria-label={`brush ${w}`}
            onClick={() => setWidth(w)}
            style={{ ...styles.size, outline: width === w ? '3px solid #415a77' : '1px solid #d1d5db' }}
          >
            <span style={{ width: w, height: w, borderRadius: '50%', background: '#111827', display: 'inline-block' }} />
          </button>
        ))}
      </div>

      <div style={styles.group}>
        <button onClick={() => setTool('pen')} style={btn(tool === 'pen')}>
          Pen
        </button>
        <button onClick={() => setTool('eraser')} style={btn(tool === 'eraser')}>
          Eraser
        </button>
        <button onClick={() => setTool('fill')} style={btn(tool === 'fill')}>
          Fill
        </button>
        <button onClick={onUndo} style={styles.action}>
          Undo
        </button>
        <button onClick={onClear} style={styles.action}>
          Clear
        </button>
      </div>
    </div>
  );
}

const btn = (active: boolean): CSSProperties => ({
  padding: '6px 12px',
  borderRadius: 8,
  border: 'none',
  cursor: 'pointer',
  background: active ? '#415a77' : '#e5e7eb',
  color: active ? 'white' : '#111827',
  fontWeight: 600,
});

const styles: Record<string, CSSProperties> = {
  bar: { display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', padding: 8, background: '#f9fafb', borderRadius: 10, marginBottom: 8 },
  group: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' },
  swatch: { width: 24, height: 24, borderRadius: 6, cursor: 'pointer', padding: 0 },
  colorInput: { width: 32, height: 28, padding: 0, border: 'none', background: 'none', cursor: 'pointer' },
  size: { width: 34, height: 34, borderRadius: 8, background: 'white', cursor: 'pointer', display: 'grid', placeItems: 'center' },
  action: { padding: '6px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', background: '#e5e7eb', color: '#111827', fontWeight: 600 },
};
