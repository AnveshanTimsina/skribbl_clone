import { useState, type CSSProperties } from 'react';
import {
  DRAW_TIME_MAX_S,
  DRAW_TIME_MIN_S,
  LANGUAGES,
  PLAYERS_MAX,
  PLAYERS_MIN,
  ROUNDS_MAX,
  ROUNDS_MIN,
  type RoomSettings,
} from '@skribbl/shared';

export function SettingsPanel({
  settings,
  isHost,
  onChange,
}: {
  settings: RoomSettings;
  isHost: boolean;
  onChange: (partial: Partial<RoomSettings>) => void;
}): JSX.Element {
  const [wordsText, setWordsText] = useState((settings.customWords ?? []).join('\n'));
  const dis = !isHost;

  const num = (key: 'rounds' | 'drawTimeS' | 'maxPlayers' | 'hintCount', min: number, max: number) => (
    <input
      type="number"
      min={min}
      max={max}
      disabled={dis}
      value={settings[key]}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v) && v >= min && v <= max) onChange({ [key]: v });
      }}
      style={styles.input}
    />
  );

  function commitWords(): void {
    const list = wordsText
      .split('\n')
      .map((w) => w.trim())
      .filter(Boolean);
    onChange({ customWords: list.length ? list : null });
  }

  return (
    <div style={styles.box}>
      <h3 style={{ margin: '0 0 10px' }}>Settings {isHost ? '' : '(host only)'}</h3>
      <div style={styles.grid}>
        <label style={styles.label}>Rounds {num('rounds', ROUNDS_MIN, ROUNDS_MAX)}</label>
        <label style={styles.label}>Draw time (s) {num('drawTimeS', DRAW_TIME_MIN_S, DRAW_TIME_MAX_S)}</label>
        <label style={styles.label}>Max players {num('maxPlayers', PLAYERS_MIN, PLAYERS_MAX)}</label>
        <label style={styles.label}>Hints {num('hintCount', 0, 8)}</label>
        <label style={styles.label}>
          Language
          <select
            disabled={dis}
            value={settings.language}
            onChange={(e) => onChange({ language: e.target.value as RoomSettings['language'] })}
            style={styles.input}
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label style={{ ...styles.label, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            disabled={dis}
            checked={settings.isPublic}
            onChange={(e) => onChange({ isPublic: e.target.checked })}
          />
          Public
        </label>
      </div>
      <label style={{ ...styles.label, marginTop: 8 }}>
        Custom words (one per line, optional)
        <textarea
          disabled={dis}
          rows={3}
          value={wordsText}
          onChange={(e) => setWordsText(e.target.value)}
          onBlur={commitWords}
          style={{ ...styles.input, fontFamily: 'monospace' }}
          placeholder="leave empty to use the built-in list"
        />
      </label>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  box: { background: 'white', padding: 16, borderRadius: 12, width: 340, textAlign: 'left' },
  grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  label: { display: 'flex', flexDirection: 'column', fontSize: 13, fontWeight: 600, gap: 4 },
  input: { padding: '6px 8px', borderRadius: 6, border: '1px solid #d1d5db' },
};
