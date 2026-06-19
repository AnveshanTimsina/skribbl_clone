import { ClearCanvasInputSchema, DRAW_BUFFER_CAP, DrawInputSchema } from '@skribbl/shared';
import type { Room } from '../../store/RoomStore.js';
import type { AppSocket, SocketContext } from '../types.js';

function isActiveDrawer(room: Room, userId: string): boolean {
  return room.phase === 'DRAWING' && room.drawerId === userId;
}

async function memberRoom(ctx: SocketContext, socket: AppSocket): Promise<Room | undefined> {
  const code = socket.data.roomCode;
  if (!code) return undefined;
  const room = await ctx.store.get(code);
  if (!room || !room.players.has(socket.data.user.id)) return undefined;
  return room;
}

export function replayDrawBuffer(socket: AppSocket, room: Room): void {
  for (const cmd of room.drawBuffer) {
    socket.emit('drawData', cmd);
  }
}

export function registerDrawHandlers(ctx: SocketContext, socket: AppSocket): void {
  socket.on('draw', async (payload) => {
    const parsed = DrawInputSchema.safeParse(payload);
    if (!parsed.success) return;

    const room = await memberRoom(ctx, socket);
    if (!room || !isActiveDrawer(room, socket.data.user.id)) return;

    const code = room.code;

    if (Array.isArray(parsed.data)) {
      const remaining = DRAW_BUFFER_CAP - room.drawSegmentCount;
      if (remaining <= 0) {
        ctx.log.warn({ code }, 'draw segment cap reached; dropping batch');
        return;
      }
      const segments =
        parsed.data.length > remaining ? parsed.data.slice(0, remaining) : parsed.data;
      if (parsed.data.length > remaining) {
        ctx.log.warn({ code, dropped: parsed.data.length - remaining }, 'draw batch truncated at cap');
      }
      room.drawSegmentCount += segments.length;
      room.drawBuffer.push({ segments });
      await ctx.store.update(room);
      // Everyone except the drawer (they render locally).
      socket.to(code).emit('drawData', { segments });
    } else {
      room.drawBuffer.push({ fill: parsed.data });
      await ctx.store.update(room);
      socket.to(code).emit('drawData', { fill: parsed.data });
    }
  });

  socket.on('clearCanvas', async (payload) => {
    if (!ClearCanvasInputSchema.safeParse(payload).success) return;

    const room = await memberRoom(ctx, socket);
    if (!room || !isActiveDrawer(room, socket.data.user.id)) return;

    room.drawBuffer = [];
    room.drawSegmentCount = 0;
    await ctx.store.update(room);
    socket.to(room.code).emit('drawData', { clear: true });
  });
}
