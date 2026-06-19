import { reconcileNow } from '../game/engine.js';
import type { RedisRoomStore } from '../store/RedisRoomStore.js';
import type { SocketContext } from '../socket/types.js';

// Periodic ownership/timer reconcile: each instance tries to own every room
// (only one wins), and the owner re-arms timers, resuming after an owner dies.
export function startOwnerSweep(
  ctx: SocketContext,
  store: RedisRoomStore,
  intervalMs: number,
): () => void {
  const handle = setInterval(() => {
    void (async () => {
      const codes = await store.listRoomCodes();
      for (const code of codes) {
        const room = await ctx.store.get(code);
        if (!room) {
          await store.forgetCode(code); // snapshot TTL-expired -> drop stale index entry
          continue;
        }
        await reconcileNow(ctx, code);
      }
    })().catch((err) => ctx.log.error({ err }, 'owner reconcile sweep failed'));
  }, intervalMs);
  return () => clearInterval(handle);
}
