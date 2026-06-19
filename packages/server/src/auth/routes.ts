import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { RateLimiterAbstract } from 'rate-limiter-flexible';
import {
  GuestAuthRequestSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
} from '@skribbl/shared';
import { prisma } from '../db/prisma.js';
import { tryConsume } from '../infra/rateLimiters.js';
import { isProfane } from './profanity.js';
import { hashPassword, verifyPassword } from './password.js';
import { signAccessToken, signGuestToken } from './tokens.js';
import { issueSession } from './session.js';
import { REFRESH_COOKIE, clearRefreshCookie, setRefreshCookie } from './cookies.js';
import { createRefreshToken, revokeRefreshToken, rotateRefreshToken } from './refreshTokens.js';
import { requireAuth } from './restAuth.js';
import {
  createAuthorization,
  fetchProfile,
  isProviderConfigured,
  upsertOAuthUser,
  type OAuthProviderName,
} from './oauth.js';

const CLIENT_ORIGIN = (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();
const OAUTH_COOKIE = 'oauth_tx';

const HistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(0).catch(0),
});

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  authLimiter: RateLimiterAbstract,
): Promise<void> {
  // Cap auth attempts per client IP; replies 429 and returns true when spent.
  const brutForceBlocked = async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<boolean> => {
    if (await tryConsume(authLimiter, request.ip)) return false;
    reply.code(429).send({ code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' });
    return true;
  };

  app.post('/auth/guest', async (request, reply) => {
    if (await brutForceBlocked(request, reply)) return reply;
    const parsed = GuestAuthRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: 'INVALID_NAME', message: 'Name must be 1–20 characters.' });
    }
    const { name } = parsed.data;
    if (isProfane(name)) {
      return reply.code(400).send({ code: 'PROFANE_NAME', message: 'Please choose a different name.' });
    }
    return reply.send({ token: await signGuestToken(name) });
  });

  app.post('/auth/register', async (request, reply) => {
    if (await brutForceBlocked(request, reply)) return reply;
    const parsed = RegisterRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: 'INVALID', message: 'Invalid registration details.' });
    }
    const { username, email, password } = parsed.data;
    if (isProfane(username)) {
      return reply.code(400).send({ code: 'PROFANE_NAME', message: 'Please choose a different username.' });
    }
    try {
      const passwordHash = await hashPassword(password);
      const user = await prisma.user.create({ data: { username, email, passwordHash, isGuest: false } });
      return reply.send(await issueSession(reply, user));
    } catch (err) {
      if (isUniqueViolation(err)) {
        return reply.code(409).send({ code: 'TAKEN', message: 'Username or email already in use.' });
      }
      throw err;
    }
  });

  app.post('/auth/login', async (request, reply) => {
    if (await brutForceBlocked(request, reply)) return reply;
    const parsed = LoginRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: 'INVALID', message: 'Invalid login details.' });
    }
    const { usernameOrEmail, password } = parsed.data;
    const user = await prisma.user.findFirst({
      where: { isGuest: false, OR: [{ username: usernameOrEmail }, { email: usernameOrEmail }] },
    });
    if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
      return reply.code(401).send({ code: 'INVALID_CREDENTIALS', message: 'Invalid username or password.' });
    }
    return reply.send(await issueSession(reply, user));
  });

  app.post('/auth/refresh', async (request, reply) => {
    const raw = request.cookies[REFRESH_COOKIE];
    if (!raw) return reply.code(401).send({ code: 'NO_REFRESH', message: 'No refresh token.' });
    const rotated = await rotateRefreshToken(raw);
    if (!rotated) {
      clearRefreshCookie(reply);
      return reply.code(401).send({ code: 'INVALID_REFRESH', message: 'Refresh token invalid or expired.' });
    }
    const user = await prisma.user.findUnique({ where: { id: rotated.userId } });
    if (!user) {
      clearRefreshCookie(reply);
      return reply.code(401).send({ code: 'INVALID_REFRESH', message: 'Account not found.' });
    }
    setRefreshCookie(reply, rotated.newRaw);
    return reply.send({
      accessToken: await signAccessToken(user),
      user: { id: user.id, username: user.username, isGuest: false },
    });
  });

  app.post('/auth/logout', async (request, reply) => {
    const raw = request.cookies[REFRESH_COOKIE];
    if (raw) await revokeRefreshToken(raw);
    clearRefreshCookie(reply);
    return reply.code(204).send();
  });

  app.get<{ Params: { provider: string } }>('/auth/:provider', async (request, reply) => {
    const provider = request.params.provider as OAuthProviderName;
    if (provider !== 'google' && provider !== 'discord') {
      return reply.code(404).send({ code: 'UNKNOWN_PROVIDER', message: 'Unknown provider.' });
    }
    if (!isProviderConfigured(provider)) {
      return reply.code(503).send({ code: 'OAUTH_DISABLED', message: `${provider} OAuth is not configured.` });
    }
    const { url, state, verifier } = createAuthorization(provider);
    // Stash state + PKCE verifier in a short-lived signed cookie (CSRF + PKCE).
    reply.setCookie(OAUTH_COOKIE, JSON.stringify({ provider, state, verifier }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/auth',
      maxAge: 600,
      signed: true,
    });
    return reply.redirect(url.toString());
  });

  app.get<{ Params: { provider: string }; Querystring: { code?: string; state?: string } }>(
    '/auth/:provider/callback',
    async (request, reply) => {
      const provider = request.params.provider as OAuthProviderName;
      if (provider !== 'google' && provider !== 'discord') {
        return reply.code(404).send({ code: 'UNKNOWN_PROVIDER', message: 'Unknown provider.' });
      }
      const raw = request.cookies[OAUTH_COOKIE];
      const unsigned = raw ? request.unsignCookie(raw) : { valid: false, value: null };
      reply.clearCookie(OAUTH_COOKIE, { path: '/auth' });
      if (!unsigned.valid || !unsigned.value) {
        return reply.code(400).send({ code: 'BAD_STATE', message: 'Missing OAuth state.' });
      }
      const tx = JSON.parse(unsigned.value) as { provider: string; state: string; verifier: string };
      const { code, state } = request.query;
      if (!code || !state || state !== tx.state || tx.provider !== provider) {
        return reply.code(400).send({ code: 'BAD_STATE', message: 'OAuth state mismatch.' });
      }
      try {
        const profile = await fetchProfile(provider, code, tx.verifier);
        const user = await upsertOAuthUser(provider, profile);
        // Set the refresh cookie; the client then calls /auth/refresh for the
        // access token, keeping it out of the URL.
        setRefreshCookie(reply, await createRefreshToken(user.id));
        return reply.redirect(`${CLIENT_ORIGIN}/?oauth=success`);
      } catch (err) {
        request.log.error({ err, provider }, 'oauth callback failed');
        return reply.redirect(`${CLIENT_ORIGIN}/?oauth=error`);
      }
    },
  );

  app.get('/me/stats', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.authUser!.id;
    const s = await prisma.playerStats.findUnique({ where: { userId } });
    return reply.send({
      gamesPlayed: s?.gamesPlayed ?? 0,
      wins: s?.wins ?? 0,
      totalPoints: s?.totalPoints ?? 0,
      wordsGuessedCorrect: s?.wordsGuessedCorrect ?? 0,
      fastestGuessMs: s?.fastestGuessMs ?? null,
      avgPlacement: s?.avgPlacement ?? null,
    });
  });

  app.get<{ Querystring: { page?: string } }>(
    '/me/history',
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.authUser!.id;
      const pageSize = 10;
      const page = HistoryQuerySchema.parse(request.query).page;
      const where = { userId };
      const [total, rows] = await Promise.all([
        prisma.gamePlayer.count({ where }),
        prisma.gamePlayer.findMany({
          where,
          include: { game: true },
          orderBy: { game: { endedAt: 'desc' } },
          skip: page * pageSize,
          take: pageSize,
        }),
      ]);
      return reply.send({
        page,
        pageSize,
        total,
        entries: rows.map((r) => ({
          gameId: r.gameId,
          endedAt: r.game.endedAt ? r.game.endedAt.toISOString() : null,
          finalScore: r.finalScore,
          placement: r.placement,
          numRounds: r.game.numRounds,
        })),
      });
    },
  );
}
