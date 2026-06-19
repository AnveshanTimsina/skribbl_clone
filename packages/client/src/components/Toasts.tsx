import { useEffect } from 'react';
import { useGameStore } from '../store/gameStore';

export function Toasts(): JSX.Element {
  const toasts = useGameStore((s) => s.toasts);
  const removeToast = useGameStore((s) => s.removeToast);

  useEffect(() => {
    const timers = toasts.map((t) =>
      window.setTimeout(() => removeToast(t.id), t.kind === 'points' ? 1800 : 2200),
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [toasts, removeToast]);

  return (
    <div className="toasts">
      {toasts
        .filter((t) => t.kind === 'join')
        .map((t) => (
          <div key={t.id} className="toast-join">
            {t.text}
          </div>
        ))}
    </div>
  );
}
