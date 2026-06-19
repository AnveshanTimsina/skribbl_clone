import type { Redis } from 'ioredis';
import type { DrawData } from '@skribbl/shared';
import type { OpenPublicRoom, Room, RoomStore, ServerPlayer } from './RoomStore.js';
import { fromSnapshot, toSnapshot, type RoomSnapshot } from './serializeRoom.js';

const ROOMS_SET = 'rooms';
const roomKey = (code: string): string => `room:${code}`;
const drawKey = (code: string): string => `draw:${code}`;

// Redis-backed store: room snapshot is one JSON key; the draw buffer is a Redis
// list, delta-appended so a snapshot writer on one instance can't clobber draws
// appended on another. Keys carry the abandoned-room TTL, refreshed on access.
export class RedisRoomStore implements RoomStore {
  /** Per-code count of draw items this instance has persisted (delta-append cursor). */
  private readonly persistedLen = new Map<string, number>();

  constructor(
    private readonly redis: Redis,
    private readonly ttlSec: number,
  ) {}

  async create(room: Room): Promise<Room> {
    await this.redis.set(roomKey(room.code), JSON.stringify(toSnapshot(room)), 'EX', this.ttlSec);
    if (room.drawBuffer.length > 0) {
      await this.redis.rpush(drawKey(room.code), ...room.drawBuffer.map((c) => JSON.stringify(c)));
      await this.redis.expire(drawKey(room.code), this.ttlSec);
    }
    this.persistedLen.set(room.code, room.drawBuffer.length);
    await this.redis.sadd(ROOMS_SET, room.code);
    return room;
  }

  async get(code: string): Promise<Room | undefined> {
    const raw = await this.redis.get(roomKey(code));
    if (!raw) return undefined;
    const items = await this.redis.lrange(drawKey(code), 0, -1);
    const buffer = items.map((s) => JSON.parse(s) as DrawData);
    this.persistedLen.set(code, items.length);
    await this.redis.expire(roomKey(code), this.ttlSec); // refresh TTL on activity
    if (items.length > 0) await this.redis.expire(drawKey(code), this.ttlSec);
    return fromSnapshot(JSON.parse(raw) as RoomSnapshot, buffer);
  }

  async update(room: Room): Promise<Room> {
    const code = room.code;
    await this.redis.set(roomKey(code), JSON.stringify(toSnapshot(room)), 'EX', this.ttlSec);

    // Reconcile the draw list as a delta against what THIS instance last persisted.
    const len = room.drawBuffer.length;
    const prev = this.persistedLen.get(code) ?? (await this.redis.llen(drawKey(code)));
    if (len === 0 && prev > 0) {
      await this.redis.del(drawKey(code)); // cleared
    } else if (len > prev) {
      const tail = room.drawBuffer.slice(prev).map((c) => JSON.stringify(c));
      await this.redis.rpush(drawKey(code), ...tail); // append-only fast path
      await this.redis.expire(drawKey(code), this.ttlSec);
    } else if (len < prev && len > 0) {
      await this.redis.del(drawKey(code)); // shrank (rare reset) -> rewrite
      await this.redis.rpush(drawKey(code), ...room.drawBuffer.map((c) => JSON.stringify(c)));
      await this.redis.expire(drawKey(code), this.ttlSec);
    }
    this.persistedLen.set(code, len);
    return room;
  }

  async delete(code: string): Promise<void> {
    await this.redis.del(roomKey(code), drawKey(code));
    await this.redis.srem(ROOMS_SET, code);
    this.persistedLen.delete(code);
  }

  async addPlayer(code: string, player: ServerPlayer): Promise<Room | undefined> {
    const room = await this.get(code);
    if (!room) return undefined;
    room.players.set(player.id, player);
    return this.update(room);
  }

  async removePlayer(code: string, playerId: string): Promise<Room | undefined> {
    const room = await this.get(code);
    if (!room) return undefined;
    room.players.delete(playerId);
    return this.update(room);
  }

  async listPlayers(code: string): Promise<ServerPlayer[]> {
    const room = await this.get(code);
    return room ? [...room.players.values()] : [];
  }

  async countRooms(): Promise<number> {
    return this.redis.scard(ROOMS_SET);
  }

  async listOpenPublicRooms(): Promise<OpenPublicRoom[]> {
    const codes = await this.listRoomCodes();
    const open: OpenPublicRoom[] = [];
    for (const code of codes) {
      const room = await this.get(code);
      if (!room) continue;
      // Count only connected players so abandoned/zombie rooms aren't matched.
      const live = [...room.players.values()].filter((p) => p.connected).length;
      if (room.phase === 'LOBBY' && room.settings.isPublic && live > 0 && live < room.settings.maxPlayers) {
        open.push({ code: room.code, playerCount: live, maxPlayers: room.settings.maxPlayers });
      }
    }
    return open;
  }

  /** Redis-only: active room codes, used by the ownership reconcile sweep. */
  async listRoomCodes(): Promise<string[]> {
    return this.redis.smembers(ROOMS_SET);
  }

  /** Redis-only: drop a stale code whose snapshot has expired. */
  async forgetCode(code: string): Promise<void> {
    await this.redis.srem(ROOMS_SET, code);
    this.persistedLen.delete(code);
  }
}
