import type { FastifyReply, FastifyRequest } from 'fastify';
import './types.js'; // augments FastifyRequest with `authUser`
import { verifyAuthToken } from './tokens.js';

// preHandler: require a valid (non-guest) access token in Authorization: Bearer.
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const header = request.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    await reply.code(401).send({ code: 'UNAUTHENTICATED', message: 'Missing access token.' });
    return;
  }
  try {
    const user = await verifyAuthToken(token);
    if (user.isGuest) {
      await reply.code(403).send({ code: 'ACCOUNT_REQUIRED', message: 'A registered account is required.' });
      return;
    }
    request.authUser = user;
  } catch {
    await reply.code(401).send({ code: 'UNAUTHENTICATED', message: 'Invalid or expired access token.' });
  }
}
