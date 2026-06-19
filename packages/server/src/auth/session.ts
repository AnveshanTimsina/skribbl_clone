import type { FastifyReply } from 'fastify';
import type { AuthResponse } from '@skribbl/shared';
import { setRefreshCookie } from './cookies.js';
import { createRefreshToken } from './refreshTokens.js';
import { signAccessToken } from './tokens.js';

interface SessionUser {
  id: string;
  username: string;
}

// Access token in the body (client memory) + refresh token in the httpOnly cookie.
export async function issueSession(reply: FastifyReply, user: SessionUser): Promise<AuthResponse> {
  const accessToken = await signAccessToken(user);
  const raw = await createRefreshToken(user.id);
  setRefreshCookie(reply, raw);
  return { accessToken, user: { id: user.id, username: user.username, isGuest: false } };
}
