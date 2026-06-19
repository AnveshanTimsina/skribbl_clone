import { toPublicGameState } from '../room/serialize.js';
import type { Room } from '../store/RoomStore.js';
import type { SocketContext } from './types.js';

export function broadcastRoomState(ctx: SocketContext, room: Room): void {
  ctx.io.to(room.code).emit('roomState', toPublicGameState(room));
}
