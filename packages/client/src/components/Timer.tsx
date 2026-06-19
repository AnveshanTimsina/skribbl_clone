import { useEffect, useRef, useState } from 'react';
import { playSound } from '../audio';

/** Countdown derived locally from the server's `endsAt`. Ticks under 10s when enabled. */
export function Timer({ endsAt, tick = false }: { endsAt: number | null; tick?: boolean }): JSX.Element | null {
  const [now, setNow] = useState(() => Date.now());
  const lastTick = useRef<number>(-1);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  if (endsAt == null) return null;
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));
  if (tick && remaining > 0 && remaining <= 10 && remaining !== lastTick.current) {
    lastTick.current = remaining;
    playSound('tick');
  }
  return <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{remaining}s</span>;
}
