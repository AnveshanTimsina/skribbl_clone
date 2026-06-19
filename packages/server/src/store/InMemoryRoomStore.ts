import type { OpenPublicRoom, Room, RoomStore, ServerPlayer } from './RoomStore.js';

// Single-instance store backed by a Map; the room object is mutated in place.
export class InMemoryRoomStore implements RoomStore {
  private readonly rooms = new Map<string, Room>();

  async create(room: Room): Promise<Room> {
    this.rooms.set(room.code, room);
    return room;
  }

  async get(code: string): Promise<Room | undefined> {
    return this.rooms.get(code);
  }

  async update(room: Room): Promise<Room> {
    this.rooms.set(room.code, room);
    return room;
  }

  async delete(code: string): Promise<void> {
    this.rooms.delete(code);
  }

  async addPlayer(code: string, player: ServerPlayer): Promise<Room | undefined> {
    const room = this.rooms.get(code);
    if (!room) return undefined;
    room.players.set(player.id, player);
    return room;
  }

  async removePlayer(code: string, playerId: string): Promise<Room | undefined> {
    const room = this.rooms.get(code);
    if (!room) return undefined;
    room.players.delete(playerId);
    return room;
  }

  async listPlayers(code: string): Promise<ServerPlayer[]> {
    const room = this.rooms.get(code);
    return room ? [...room.players.values()] : [];
  }

  async countRooms(): Promise<number> {
    return this.rooms.size;
  }

  async listOpenPublicRooms(): Promise<OpenPublicRoom[]> {
    const open: OpenPublicRoom[] = [];
    for (const room of this.rooms.values()) {
      // Count only connected players so abandoned/zombie rooms aren't matched.
      const live = [...room.players.values()].filter((p) => p.connected).length;
      if (room.phase === 'LOBBY' && room.settings.isPublic && live > 0 && live < room.settings.maxPlayers) {
        open.push({ code: room.code, playerCount: live, maxPlayers: room.settings.maxPlayers });
      }
    }
    return open;
  }
}
