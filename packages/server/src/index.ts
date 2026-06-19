import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import { pino } from 'pino';
import { Redis } from 'ioredis';
import { ABANDONED_ROOM_TTL_MS } from '@skribbl/shared';
import { registerAuthRoutes } from './auth/routes.js';
import { registerGameRoutes } from './routes/game.js';
import { prisma } from './db/prisma.js';
import { persistGameEnd } from './db/persistGame.js';
import { seedAchievements } from './db/seedAchievements.js';
import { InMemoryRoomStore } from './store/InMemoryRoomStore.js';
import { RedisRoomStore } from './store/RedisRoomStore.js';
import { LocalCoordinator, RedisCoordinator, type Coordinator } from './cluster/Coordinator.js';
import { startOwnerSweep } from './cluster/sweep.js';
import { createSocketServer } from './socket/index.js';
import { createRateLimiters } from './infra/rateLimiters.js';
import { clientOrigins, cookieSecret, validateSecrets } from './infra/env.js';
import type { RoomStore } from './store/RoomStore.js';

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';
const CLIENT_ORIGINS = clientOrigins();
const STORE = process.env.STORE ?? 'memory';
const INSTANCE_ID = process.env.INSTANCE_ID ?? randomUUID();
const ROOM_TTL_S = Number(process.env.ROOM_TTL_S ?? Math.floor(ABANDONED_ROOM_TTL_MS / 1000));
const OWNER_TTL_MS = Number(process.env.OWNER_TTL_MS ?? 10_000);
const RECONCILE_MS = Number(process.env.RECONCILE_MS ?? 1_000);
const STARTED_AT = Date.now();

async function main(): Promise<void> {
  validateSecrets();

  // trustProxy: behind the cluster proxy / LB, so request.ip is the real client.
  const fastify = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' }, trustProxy: true });

  await fastify.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: false });
  await fastify.register(cors, { origin: CLIENT_ORIGINS, credentials: true });
  await fastify.register(cookie, { secret: cookieSecret() });

  let limiterRedis: Redis | undefined;
  let store: RoomStore;
  let coordinator: Coordinator;
  let adapter: { pub: Redis; sub: Redis } | undefined;
  let stopSweep: (() => void) | undefined;
  let mainRedis: Redis | undefined;

  if (STORE === 'redis') {
    const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
    mainRedis = new Redis(url);
    const pub = new Redis(url);
    const sub = pub.duplicate();
    limiterRedis = new Redis(url);
    const redisStore = new RedisRoomStore(mainRedis, ROOM_TTL_S);
    store = redisStore;
    coordinator = new RedisCoordinator(mainRedis, INSTANCE_ID, OWNER_TTL_MS);
    adapter = { pub, sub };
    fastify.log.info({ instanceId: INSTANCE_ID, ttl: ROOM_TTL_S }, 'using Redis hot-state + adapter');
    fastify.addHook('onClose', async () => {
      stopSweep?.();
      await Promise.all(
        [mainRedis, pub, sub, limiterRedis].map((c) => c?.quit().catch(() => undefined)),
      );
    });
  } else {
    store = new InMemoryRoomStore();
    coordinator = new LocalCoordinator();
  }

  // Redis-backed when clustered (shared budget), else in-process memory.
  const limiters = createRateLimiters(limiterRedis);

  fastify.get('/health', async () => ({ status: 'ok', instanceId: INSTANCE_ID, store: STORE }));

  await registerAuthRoutes(fastify, limiters.auth);
  await seedAchievements().catch((err) => fastify.log.warn({ err }, 'achievement seeding skipped'));
  await registerGameRoutes(fastify, store);

  const { io, ctx } = createSocketServer(fastify.server, CLIENT_ORIGINS, fastify.log, {
    store,
    coordinator,
    adapter,
    messageLimiter: limiters.message,
    onGameEnd: persistGameEnd,
  });

  fastify.get('/metrics', async () => ({
    instanceId: INSTANCE_ID,
    store: STORE,
    uptimeS: Math.floor((Date.now() - STARTED_AT) / 1000),
    activeRooms: await store.countRooms(),
    connectedSockets: io.engine.clientsCount,
  }));

  if (STORE === 'redis') {
    stopSweep = startOwnerSweep(ctx, store as RedisRoomStore, RECONCILE_MS);
  }

  const shutdown = async (signal: string): Promise<void> => {
    fastify.log.info({ signal }, 'shutting down');
    await io.close();
    await fastify.close();
    await prisma.$disconnect().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await fastify.listen({ port: PORT, host: HOST });
  fastify.log.info({ clientOrigins: CLIENT_ORIGINS, port: PORT, instanceId: INSTANCE_ID }, 'server ready');
}

main().catch((err) => {
  pino().fatal({ err }, 'server failed to start');
  process.exit(1);
});
