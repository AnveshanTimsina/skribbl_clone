import {
  RateLimiterMemory,
  RateLimiterRedis,
  type RateLimiterAbstract,
} from 'rate-limiter-flexible';
import type { Redis } from 'ioredis';
import {
  AUTH_RATE_LIMIT_BLOCK_S,
  AUTH_RATE_LIMIT_POINTS,
  AUTH_RATE_LIMIT_WINDOW_S,
  RATE_LIMIT_MESSAGES,
  RATE_LIMIT_WINDOW_MS,
} from '@skribbl/shared';

// Redis-backed when a client is supplied so the budget is shared across
// instances; falls back to in-process memory for single-instance dev.
export interface AppRateLimiters {
  /** Guesses + chat: 5 messages / 3s per socket. */
  message: RateLimiterAbstract;
  /** Auth endpoints: brute-force guard, keyed by client IP. */
  auth: RateLimiterAbstract;
}

function build(
  redis: Redis | undefined,
  keyPrefix: string,
  points: number,
  durationS: number,
  blockDurationS?: number,
): RateLimiterAbstract {
  const opts = { keyPrefix, points, duration: durationS, blockDuration: blockDurationS };
  // Reuses the existing ioredis client; keyPrefix namespaces commands so it
  // shares the connection without colliding with hot state.
  return redis
    ? new RateLimiterRedis({ storeClient: redis, ...opts })
    : new RateLimiterMemory(opts);
}

export function createRateLimiters(redis?: Redis): AppRateLimiters {
  return {
    message: build(redis, 'rl:msg', RATE_LIMIT_MESSAGES, RATE_LIMIT_WINDOW_MS / 1000),
    auth: build(
      redis,
      'rl:auth',
      AUTH_RATE_LIMIT_POINTS,
      AUTH_RATE_LIMIT_WINDOW_S,
      AUTH_RATE_LIMIT_BLOCK_S,
    ),
  };
}

export async function tryConsume(limiter: RateLimiterAbstract, key: string): Promise<boolean> {
  try {
    await limiter.consume(key);
    return true;
  } catch {
    return false;
  }
}
