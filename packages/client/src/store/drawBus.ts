import type { DrawData } from '@skribbl/shared';

type Listener = (cmd: DrawData) => void;

// Buffers draw commands that arrive before the Canvas mounts (late-join replay),
// so the Canvas can replay getLog() on mount then render live via subscribe.
const log: DrawData[] = [];
const listeners = new Set<Listener>();

export const drawBus = {
  push(cmd: DrawData): void {
    if ('clear' in cmd) {
      log.length = 0;
    } else {
      log.push(cmd);
    }
    listeners.forEach((l) => l(cmd));
  },
  getLog(): DrawData[] {
    return log.slice();
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  reset(): void {
    log.length = 0;
  },
};
