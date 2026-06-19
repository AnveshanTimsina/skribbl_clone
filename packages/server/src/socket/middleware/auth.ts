import { verifyAuthToken } from '../../auth/tokens.js';
import type { AppSocket } from '../types.js';

// Authenticates the socket in the handshake, before any room join. Guest and
// real tokens share this path; throws so the caller can reject the handshake.
export async function handshakeAuth(socket: AppSocket): Promise<void> {
  const token = socket.handshake.auth?.token;
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('unauthorized');
  }
  socket.data.user = await verifyAuthToken(token);
}
