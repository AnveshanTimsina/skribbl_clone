import {
  AuthResponseSchema,
  GuestAuthResponseSchema,
  type AchievementDto,
  type AuthResponse,
  type Leaderboard,
  type MatchHistory,
  type PlayerStats,
  type PublicRoom,
} from '@skribbl/shared';

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3001';

async function jsonOrThrow(res: Response): Promise<unknown> {
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message ?? `Request failed (${res.status})`);
  }
  return res.json();
}

export async function postGuest(name: string): Promise<string> {
  const res = await fetch(`${SERVER_URL}/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const { token } = GuestAuthResponseSchema.parse(await jsonOrThrow(res));
  return token;
}

// credentials:'include' so the refresh cookie is set/sent.
export async function postRegister(username: string, email: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${SERVER_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, email, password }),
  });
  return AuthResponseSchema.parse(await jsonOrThrow(res));
}

export async function postLogin(usernameOrEmail: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${SERVER_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ usernameOrEmail, password }),
  });
  return AuthResponseSchema.parse(await jsonOrThrow(res));
}

export async function postRefresh(): Promise<AuthResponse | null> {
  const res = await fetch(`${SERVER_URL}/auth/refresh`, { method: 'POST', credentials: 'include' });
  if (!res.ok) return null;
  return AuthResponseSchema.parse(await res.json());
}

export async function postLogout(): Promise<void> {
  await fetch(`${SERVER_URL}/auth/logout`, { method: 'POST', credentials: 'include' });
}

export async function getStats(accessToken: string): Promise<PlayerStats> {
  const res = await fetch(`${SERVER_URL}/me/stats`, { headers: { Authorization: `Bearer ${accessToken}` } });
  return (await jsonOrThrow(res)) as PlayerStats;
}

export async function getHistory(accessToken: string, page: number): Promise<MatchHistory> {
  const res = await fetch(`${SERVER_URL}/me/history?page=${page}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return (await jsonOrThrow(res)) as MatchHistory;
}

export async function getLeaderboard(type: 'alltime' | 'weekly'): Promise<Leaderboard> {
  const res = await fetch(`${SERVER_URL}/leaderboard${type === 'weekly' ? '/weekly' : ''}`);
  return (await jsonOrThrow(res)) as Leaderboard;
}

export async function getAchievements(accessToken: string): Promise<AchievementDto[]> {
  const res = await fetch(`${SERVER_URL}/me/achievements`, { headers: { Authorization: `Bearer ${accessToken}` } });
  return (await jsonOrThrow(res)) as AchievementDto[];
}

export async function getPublicRooms(): Promise<PublicRoom[]> {
  const res = await fetch(`${SERVER_URL}/public-rooms`);
  const body = (await jsonOrThrow(res)) as { rooms: PublicRoom[] };
  return body.rooms;
}

export const oauthUrl = (provider: 'google' | 'discord'): string => `${SERVER_URL}/auth/${provider}`;

export function decodeSub(token: string): string | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: string };
    return json.sub ?? null;
  } catch {
    return null;
  }
}
