import { CreateRoomInputSchema, JoinRoomInputSchema, ReauthInputSchema } from '@skribbl/shared';
import { verifyAuthToken } from '../../auth/tokens.js';
import { newPlayer, newRoom } from '../../room/defaults.js';
import { generateRoomCode } from '../../room/roomCode.js';
import { toPublicPlayer } from '../../room/serialize.js';
import { finalizeRemoval, markDisconnected, reconcileNow } from '../../game/engine.js';
import { broadcastRoomState } from '../broadcast.js';
import { replayDrawBuffer } from './draw.js';
import type { AppSocket, SocketContext } from '../types.js';

export function registerRoomHandlers(ctx: SocketContext, socket: AppSocket): void {
  socket.on('createRoom', async (input, ack) => {
    if (!CreateRoomInputSchema.safeParse(input ?? {}).success) {
      ack({ ok: false, error: 'INVALID_INPUT' });
      return;
    }
    try {
      const now = Date.now();
      const code = await generateRoomCode(ctx.store);
      // Claim ownership before the room is discoverable, so another instance's
      // reconcile sweep can't grab the lock first.
      await ctx.coordinator.ensureOwner(code);
      const room = newRoom(code, socket.data.user.id, now);
      room.players.set(socket.data.user.id, newPlayer(socket.data.user, socket.id, now));
      await ctx.store.create(room);

      await socket.join(code);
      socket.data.roomCode = code;
      broadcastRoomState(ctx, room);
      await reconcileNow(ctx, code);
      ack({ ok: true, code });
    } catch (err) {
      ctx.log.error({ err }, 'createRoom failed');
      socket.emit('errorMsg', { code: 'CREATE_FAILED', message: 'Could not create room.' });
    }
  });

  socket.on('joinRoom', async (input, ack) => {
    const parsed = JoinRoomInputSchema.safeParse(input);
    if (!parsed.success) {
      ack({ ok: false, error: 'INVALID_INPUT' });
      return;
    }
    const { code } = parsed.data;
    // Lock on `code`: at join time socket.data.roomCode is still undefined, so the
    // per-socket handler lock doesn't serialize concurrent joins (lost update).
    await ctx.coordinator.withLock(code, async () => {
      const room = await ctx.store.get(code);
      if (!room) {
        ack({ ok: false, error: 'ROOM_NOT_FOUND' });
        return;
      }

      const existing = room.players.get(socket.data.user.id);
      // New players can only join in LOBBY and within the cap; an existing seat
      // (reconnecting) is always allowed back, even mid-game.
      if (!existing) {
        if (room.phase !== 'LOBBY') {
          ack({ ok: false, error: 'GAME_IN_PROGRESS' });
          return;
        }
        if (room.players.size >= room.settings.maxPlayers) {
          ack({ ok: false, error: 'ROOM_FULL' });
          return;
        }
      }

      let player = existing;
      if (player) {
        player.socketId = socket.id;
        player.connected = true;
        player.disconnectedAt = null;
      } else {
        player = newPlayer(socket.data.user, socket.id, Date.now());
        room.players.set(player.id, player);
      }
      await ctx.store.update(room);

      await socket.join(code);
      socket.data.roomCode = code;
      if (!existing) socket.to(code).emit('playerJoined', { player: toPublicPlayer(player, room.hostId) });
      broadcastRoomState(ctx, room);
      replayDrawBuffer(socket, room);
      if (existing && room.phase === 'DRAWING' && room.drawerId === player.id && room.word) {
        socket.emit('wordChosen', { word: room.word });
      }
      await reconcileNow(ctx, code);
      ack({ ok: true });
    });
  });

  // Guest -> account upgrade: adopt the real identity on this socket and migrate
  // the in-room seat so pending results attribute to the user.
  socket.on('reauth', async (input) => {
    const parsed = ReauthInputSchema.safeParse(input);
    if (!parsed.success) return;
    let user;
    try {
      user = await verifyAuthToken(parsed.data.token);
    } catch {
      return;
    }
    if (user.isGuest) return;
    const oldId = socket.data.user.id;
    socket.data.user = user;
    if (oldId === user.id) return;

    const code = socket.data.roomCode;
    const room = code ? await ctx.store.get(code) : undefined;
    const p = room?.players.get(oldId);
    if (!room || !p) return;

    room.players.delete(oldId);
    p.id = user.id;
    p.isGuest = false;
    p.name = user.name;
    room.players.set(user.id, p);
    if (room.hostId === oldId) room.hostId = user.id;
    if (room.drawerId === oldId) room.drawerId = user.id;
    room.turnOrder = room.turnOrder.map((id) => (id === oldId ? user.id : id));
    const delta = room.turnDeltas.get(oldId);
    if (delta !== undefined) {
      room.turnDeltas.delete(oldId);
      room.turnDeltas.set(user.id, delta);
    }
    await ctx.store.update(room);
    broadcastRoomState(ctx, room);
  });

  socket.on('leaveRoom', async (_input, ack) => {
    const code = socket.data.roomCode;
    socket.data.roomCode = undefined;
    if (code) {
      await socket.leave(code);
      await finalizeRemoval(ctx, code, socket.data.user.id, { force: true });
    }
    // Ack so the client can safely disconnect AFTER the leave is processed
    // (otherwise an immediate disconnect races the leave -> grace path instead).
    if (typeof ack === 'function') ack();
  });

  // Network drop / tab close: keep the seat for the grace window.
  socket.on('disconnect', async (reason) => {
    ctx.log.info({ socketId: socket.id, reason }, 'socket disconnected');
    const code = socket.data.roomCode;
    if (!code) return;
    const room = await ctx.store.get(code);
    if (!room) return;
    await markDisconnected(ctx, room, socket.data.user.id, socket.id);
  });
}
