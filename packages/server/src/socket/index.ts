import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { FastifyBaseLogger } from 'fastify';
import type { RateLimiterAbstract } from 'rate-limiter-flexible';
import { createAdapter } from '@socket.io/redis-adapter';
import type { Redis } from 'ioredis';
import { PingSchema } from '@skribbl/shared';
import type { RoomStore } from '../store/RoomStore.js';
import type { Coordinator } from '../cluster/Coordinator.js';
import { handshakeAuth } from './middleware/auth.js';
import { registerRoomHandlers } from './handlers/room.js';
import { registerChatHandlers } from './handlers/chat.js';
import { registerDrawHandlers } from './handlers/draw.js';
import { registerGameHandlers } from './handlers/game.js';
import type { AppServer, SocketContext } from './types.js';

export type { AppServer, AppSocket } from './types.js';

export interface SocketServerDeps {
  store: RoomStore;
  coordinator: Coordinator;
  adapter?: { pub: Redis; sub: Redis };
  messageLimiter: RateLimiterAbstract;
  onGameEnd?: SocketContext['onGameEnd'];
}

// Authenticates every connection in the handshake BEFORE wiring handlers.
export function createSocketServer(
  httpServer: HttpServer,
  clientOrigin: string | string[],
  log: FastifyBaseLogger,
  deps: SocketServerDeps,
): { io: AppServer; ctx: SocketContext } {
  const io: AppServer = new Server(httpServer, {
    cors: { origin: clientOrigin, credentials: true },
  });

  if (deps.adapter) {
    io.adapter(createAdapter(deps.adapter.pub, deps.adapter.sub));
  }

  const ctx: SocketContext = {
    io,
    store: deps.store,
    log,
    coordinator: deps.coordinator,
    onGameEnd: deps.onGameEnd,
    messageLimiter: deps.messageLimiter,
  };

  io.use((socket, next) => {
    handshakeAuth(socket)
      .then(() => next())
      .catch(() => next(new Error('unauthorized')));
  });

  io.on('connection', (socket) => {
    log.info({ socketId: socket.id, userId: socket.data.user.id }, 'socket connected');

    // Serialize each handler by current room so concurrent get->mutate->update
    // cycles can't interleave.
    const origOn = socket.on.bind(socket) as unknown as (
      event: string,
      listener: (...args: unknown[]) => unknown,
    ) => void;
    socket.on = ((event: string, listener: (...args: unknown[]) => unknown) => {
      origOn(event, (...args: unknown[]) => {
        const key = socket.data.roomCode ?? `socket:${socket.id}`;
        void ctx.coordinator.withLock(key, () => listener(...args));
      });
      return socket;
    }) as typeof socket.on;

    socket.on('ping', (payload) => {
      const parsed = PingSchema.safeParse(payload);
      if (parsed.success) {
        socket.emit('pong', { t: parsed.data.t, serverTime: Date.now() });
      }
    });

    registerRoomHandlers(ctx, socket);
    registerChatHandlers(ctx, socket);
    registerDrawHandlers(ctx, socket);
    registerGameHandlers(ctx, socket);
  });

  return { io, ctx };
}
