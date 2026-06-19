import { Discord, Google, generateCodeVerifier, generateState } from 'arctic';
import { nanoid } from 'nanoid';
import { prisma } from '../db/prisma.js';

export type OAuthProviderName = 'google' | 'discord';

interface OAuthProfile {
  providerAccountId: string;
  email: string | null;
  emailVerified: boolean;
}

const REDIRECT_BASE = process.env.OAUTH_REDIRECT_BASE ?? 'http://localhost:3001';

function googleClient(): Google | null {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret) return null;
  return new Google(id, secret, `${REDIRECT_BASE}/auth/google/callback`);
}

function discordClient(): Discord | null {
  const id = process.env.DISCORD_CLIENT_ID;
  const secret = process.env.DISCORD_CLIENT_SECRET;
  if (!id || !secret) return null;
  return new Discord(id, secret, `${REDIRECT_BASE}/auth/discord/callback`);
}

export function isProviderConfigured(provider: OAuthProviderName): boolean {
  return provider === 'google' ? googleClient() !== null : discordClient() !== null;
}

// Returns the provider authorization URL plus the state/PKCE pair to stash in a signed cookie.
export function createAuthorization(provider: OAuthProviderName): { url: URL; state: string; verifier: string } {
  const state = generateState();
  const verifier = generateCodeVerifier();
  if (provider === 'google') {
    const client = googleClient();
    if (!client) throw new Error('google not configured');
    return { url: client.createAuthorizationURL(state, verifier, ['openid', 'profile', 'email']), state, verifier };
  }
  const client = discordClient();
  if (!client) throw new Error('discord not configured');
  // Arctic's Discord uses state (no PKCE); `verifier` is kept for cookie uniformity.
  return { url: client.createAuthorizationURL(state, ['identify', 'email']), state, verifier };
}

export async function fetchProfile(
  provider: OAuthProviderName,
  code: string,
  verifier: string,
): Promise<OAuthProfile> {
  if (provider === 'google') {
    const client = googleClient();
    if (!client) throw new Error('google not configured');
    const tokens = await client.validateAuthorizationCode(code, verifier);
    const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokens.accessToken()}` },
    });
    const p = (await res.json()) as { sub: string; email?: string; email_verified?: boolean };
    return { providerAccountId: p.sub, email: p.email ?? null, emailVerified: p.email_verified === true };
  }
  const client = discordClient();
  if (!client) throw new Error('discord not configured');
  void verifier; // Discord (arctic) doesn't use PKCE
  const tokens = await client.validateAuthorizationCode(code);
  const res = await fetch('https://discord.com/api/users/@me', {
    headers: { Authorization: `Bearer ${tokens.accessToken()}` },
  });
  const p = (await res.json()) as { id: string; email?: string; verified?: boolean };
  return { providerAccountId: p.id, email: p.email ?? null, emailVerified: p.verified === true };
}

async function uniqueUsername(base: string): Promise<string> {
  const clean = base.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 14) || 'player';
  for (let i = 0; i < 10; i++) {
    const candidate = i === 0 ? clean : `${clean}_${nanoid(5)}`;
    const exists = await prisma.user.findUnique({ where: { username: candidate } });
    if (!exists) return candidate;
  }
  return `player_${nanoid(8)}`;
}

// Link policy: existing provider link -> that user; else verified email match ->
// link to it; else create a fresh account.
export async function upsertOAuthUser(
  provider: OAuthProviderName,
  profile: OAuthProfile,
): Promise<{ id: string; username: string }> {
  const linked = await prisma.oAuthAccount.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId: profile.providerAccountId } },
    include: { user: true },
  });
  if (linked) return linked.user;

  if (profile.email && profile.emailVerified) {
    const byEmail = await prisma.user.findUnique({ where: { email: profile.email } });
    if (byEmail) {
      await prisma.oAuthAccount.create({
        data: { userId: byEmail.id, provider, providerAccountId: profile.providerAccountId },
      });
      return byEmail;
    }
  }

  // Only claim the email if it isn't already taken by someone else.
  let email: string | null = profile.email;
  if (email && (await prisma.user.findUnique({ where: { email } }))) email = null;
  const username = await uniqueUsername(profile.email?.split('@')[0] ?? provider);
  const user = await prisma.user.create({ data: { username, email, isGuest: false } });
  await prisma.oAuthAccount.create({
    data: { userId: user.id, provider, providerAccountId: profile.providerAccountId },
  });
  return user;
}
