import { ChatMessageInputSchema } from '@skribbl/shared';
import { censor } from '../../auth/profanity.js';
import { tryConsume } from '../../infra/rateLimiters.js';
import type { AppSocket, SocketContext } from '../types.js';

// During DRAWING the chat box is the guess channel, so chatMessage is rejected
// for everyone; during WORD_SELECTION the active drawer is muted; otherwise open.
export function registerChatHandlers(ctx: SocketContext, socket: AppSocket): void {
  socket.on('chatMessage', async (input) => {
    const parsed = ChatMessageInputSchema.safeParse(input);
    if (!parsed.success) {
      socket.emit('errorMsg', { code: 'INVALID_INPUT', message: 'Invalid chat message.' });
      return;
    }

    const code = socket.data.roomCode;
    const room = code ? await ctx.store.get(code) : undefined;
    if (!code || !room || !room.players.has(socket.data.user.id)) {
      socket.emit('errorMsg', { code: 'NOT_IN_ROOM', message: 'You are not in this room.' });
      return;
    }

    const isDrawer = socket.data.user.id === room.drawerId;
    if (room.phase === 'DRAWING') return;
    if (room.phase === 'WORD_SELECTION' && isDrawer) return;

    if (!(await tryConsume(ctx.messageLimiter, socket.id))) return;

    ctx.io.to(code).emit('chat', {
      playerId: socket.data.user.id,
      name: socket.data.user.name,
      text: censor(parsed.data.text),
    });
  });
}
