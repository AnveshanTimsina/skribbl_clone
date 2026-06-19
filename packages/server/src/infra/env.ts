// In production, fail fast if a required secret is missing or is a known dev
// placeholder, so an insecure default can never reach prod.
const IS_PROD = process.env.NODE_ENV === 'production';

const DEV_PLACEHOLDERS = new Set([
  'dev-cookie-secret',
  'dev-only-insecure-secret-change-me',
  'change-me',
  '',
]);

function requireSecret(name: string, devFallback: string): string {
  const value = process.env[name];
  if (IS_PROD) {
    if (!value || DEV_PLACEHOLDERS.has(value)) {
      throw new Error(`${name} must be set to a strong value in production`);
    }
    return value;
  }
  return value ?? devFallback;
}

export function jwtSecret(): string {
  return requireSecret('JWT_SECRET', 'dev-only-insecure-secret-change-me');
}

export function cookieSecret(): string {
  return requireSecret('COOKIE_SECRET', 'dev-cookie-secret');
}

// Comma-separated allow-list shared by Fastify CORS and the Socket.IO server.
export function clientOrigins(): string[] {
  return (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

// Validate secrets at startup so a misconfigured prod server refuses to boot
// rather than failing lazily on the first token/cookie op.
export function validateSecrets(): void {
  jwtSecret();
  cookieSecret();
}

export const isProd = IS_PROD;
