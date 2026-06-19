import { randomBytes, createHash } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { nanoid } from 'nanoid';
import { ACCESS_TOKEN_TTL_S, GUEST_TOKEN_TTL_S } from '@skribbl/shared';
import { jwtSecret } from '../infra/env.js';

export interface AuthUser {
  id: string; // token `sub`
  isGuest: boolean;
  name: string;
}

const ALG = 'HS256';

function getSecret(): Uint8Array {
  return new TextEncoder().encode(jwtSecret());
}

// Guests are never persisted; the token IS their identity. `sub` is `guest:<nanoid>`.
export async function signGuestToken(name: string): Promise<string> {
  return new SignJWT({ isGuest: true, name })
    .setProtectedHeader({ alg: ALG })
    .setSubject(`guest:${nanoid()}`)
    .setIssuedAt()
    .setExpirationTime(`${GUEST_TOKEN_TTL_S}s`)
    .sign(getSecret());
}

// Same shape + secret as the guest token, so the handshake verifies both through
// one path. Returned in the response body (client keeps it in memory).
export async function signAccessToken(user: { id: string; username: string }): Promise<string> {
  return new SignJWT({ isGuest: false, name: user.username })
    .setProtectedHeader({ alg: ALG })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_S}s`)
    .sign(getSecret());
}

// Verify a token (guest or real, same path); throws if missing/invalid/expired.
export async function verifyAuthToken(token: string): Promise<AuthUser> {
  const { payload } = await jwtVerify(token, getSecret(), { algorithms: [ALG] });
  const { sub, isGuest, name } = payload;
  if (typeof sub !== 'string' || typeof name !== 'string' || typeof isGuest !== 'boolean') {
    throw new Error('malformed token claims');
  }
  return { id: sub, isGuest, name };
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
