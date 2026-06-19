import type { Server, Socket } from 'socket.io';
import type { FastifyBaseLogger } from 'fastify';
import type { RateLimiterAbstract } from 'rate-limiter-flexible';
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from '@skribbl/shared';
import type { RoomStore } from '../store/RoomStore.js';
import type { Coordinator } from '../cluster/Coordinator.js';
import type { GameEndSnapshot, UnlockedAchievement } from '../db/persistGame.js';

export type AppServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export interface SocketContext {
  io: AppServer;
  store: RoomStore;
  log: FastifyBaseLogger;
  messageLimiter: RateLimiterAbstract;
  /** Decides which instance owns (runs timers for) a room. */
  coordinator: Coordinator;
  onGameEnd?: (snapshot: GameEndSnapshot) => Promise<UnlockedAchievement[]>;
}
