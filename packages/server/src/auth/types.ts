import 'fastify';
import type { AuthUser } from './tokens.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}
