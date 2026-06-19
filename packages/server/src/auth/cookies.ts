import type { FastifyReply } from 'fastify';
import { REFRESH_TOKEN_TTL_S } from '@skribbl/shared';

// Refresh token cookie: httpOnly + Secure(prod) + SameSite=Lax.
export const REFRESH_COOKIE = 'refresh_token';
const SECURE = process.env.NODE_ENV === 'production';
const COOKIE_PATH = '/auth';

export function setRefreshCookie(reply: FastifyReply, raw: string): void {
  reply.setCookie(REFRESH_COOKIE, raw, {
    httpOnly: true,
    secure: SECURE,
    sameSite: 'lax',
    path: COOKIE_PATH,
    maxAge: REFRESH_TOKEN_TTL_S,
  });
}

export function clearRefreshCookie(reply: FastifyReply): void {
  reply.clearCookie(REFRESH_COOKIE, { path: COOKIE_PATH });
}
