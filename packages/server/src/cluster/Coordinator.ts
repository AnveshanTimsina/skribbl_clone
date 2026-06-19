import type { Redis } from 'ioredis';
import { serializeLocal } from '../game/roomLock.js';

// Decides which instance owns a room (runs its timers) and provides a per-room
// lock so concurrent get->mutate->update cycles can't clobber each other.
export interface Coordinator {
  readonly instanceId: string;
  ensureOwner(code: string): Promise<boolean>;
  release(code: string): Promise<void>;
  /** Run `fn` while holding the per-room lock. */
  withLock<T>(key: string, fn: () => Promise<T> | T): Promise<T>;
}

// Single-instance mode: own everything; lock is in-process only.
export class LocalCoordinator implements Coordinator {
  readonly instanceId = 'local';
  async ensureOwner(): Promise<boolean> {
    return true;
  }
  async release(): Promise<void> {
    /* no-op */
  }
  withLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    return serializeLocal(key, fn);
  }
}

// Redis ownership (owner:<code> = instanceId, TTL) plus a distributed per-room
// lock (lock:<code>) so mutations serialize across instances.
export class RedisCoordinator implements Coordinator {
  private lockSeq = 0;
  constructor(
    private readonly redis: Redis,
    readonly instanceId: string,
    private readonly ttlMs: number,
  ) {}

  private ownerKey(code: string): string {
    return `owner:${code}`;
  }

  async ensureOwner(code: string): Promise<boolean> {
    const acquired = await this.redis.set(this.ownerKey(code), this.instanceId, 'PX', this.ttlMs, 'NX');
    if (acquired === 'OK') return true;
    const current = await this.redis.get(this.ownerKey(code));
    if (current === this.instanceId) {
      await this.redis.pexpire(this.ownerKey(code), this.ttlMs);
      return true;
    }
    return false;
  }

  async release(code: string): Promise<void> {
    const current = await this.redis.get(this.ownerKey(code));
    if (current === this.instanceId) await this.redis.del(this.ownerKey(code));
  }

  withLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    // In-process chain first (cheap, avoids self-contention), then the Redis
    // lock for cross-instance exclusion.
    return serializeLocal(key, () => this.withRedisLock(key, fn));
  }

  private async withRedisLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    const lockKey = `lock:${key}`;
    const token = `${this.instanceId}:${this.lockSeq++}`;
    const lockTtl = 5000;
    // Spin-acquire (handlers are short; TTL releases the lock if a holder dies).
    for (let i = 0; i < 500; i++) {
      const ok = await this.redis.set(lockKey, token, 'PX', lockTtl, 'NX');
      if (ok === 'OK') break;
      await new Promise((r) => setTimeout(r, 20));
    }
    try {
      return await fn();
    } finally {
      // Release only if we still hold it (atomic check-and-delete).
      await this.redis.eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
        1,
        lockKey,
        token,
      );
    }
  }
}
