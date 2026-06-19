import { REFRESH_TOKEN_TTL_S } from '@skribbl/shared';
import { prisma } from '../db/prisma.js';
import { generateRefreshToken, hashRefreshToken } from './tokens.js';

function expiry(): Date {
  return new Date(Date.now() + REFRESH_TOKEN_TTL_S * 1000);
}

// Stores only the hash; returns the raw token.
export async function createRefreshToken(userId: string): Promise<string> {
  const raw = generateRefreshToken();
  await prisma.refreshToken.create({
    data: { userId, tokenHash: hashRefreshToken(raw), expiresAt: expiry() },
  });
  return raw;
}

// Validate, revoke the old row, and issue a new token in one transaction.
// Returns null if invalid/revoked/expired.
export async function rotateRefreshToken(raw: string): Promise<{ userId: string; newRaw: string } | null> {
  const row = await prisma.refreshToken.findFirst({
    where: { tokenHash: hashRefreshToken(raw), revoked: false, expiresAt: { gt: new Date() } },
  });
  if (!row) return null;
  const newRaw = generateRefreshToken();
  await prisma.$transaction([
    prisma.refreshToken.update({ where: { id: row.id }, data: { revoked: true } }),
    prisma.refreshToken.create({
      data: { userId: row.userId, tokenHash: hashRefreshToken(newRaw), expiresAt: expiry() },
    }),
  ]);
  return { userId: row.userId, newRaw };
}

export async function revokeRefreshToken(raw: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashRefreshToken(raw), revoked: false },
    data: { revoked: true },
  });
}
