import { tokenLifetimeMs } from '../auth/token-lifetime';

/** The placeholder values from .env.example and .env.test.example. */
const EXAMPLE_SECRETS = [
  'change-me-to-a-long-random-string',
  'test-only-secret-not-for-production',
];
const MIN_PRODUCTION_SECRET_LENGTH = 32;

/**
 * Checks the environment once at start-up (ConfigModule `validate`), so a
 * missing or weak setting stops the server with a clear message instead of
 * failing later. In production the JWT secret must be long and must not be
 * one of the example values, because anyone who knows it can sign a token
 * for any user and role.
 */
export function validateEnv(env: Record<string, unknown>): Record<string, unknown> {
  for (const name of ['DATABASE_URL', 'JWT_SECRET']) {
    if (typeof env[name] !== 'string' || env[name] === '') {
      throw new Error(`Missing environment variable ${name}; see .env.example.`);
    }
  }

  const lifetime = env.JWT_EXPIRES_IN;
  if (lifetime !== undefined && (typeof lifetime !== 'string' || !tokenLifetimeMs(lifetime))) {
    throw new Error('JWT_EXPIRES_IN must look like "8h", "30m", "1d" or a number of seconds.');
  }

  if (env.NODE_ENV === 'production') {
    const secret = env.JWT_SECRET as string;
    if (secret.length < MIN_PRODUCTION_SECRET_LENGTH || EXAMPLE_SECRETS.includes(secret)) {
      throw new Error(
        `JWT_SECRET must be a random string of at least ${MIN_PRODUCTION_SECRET_LENGTH} characters in production.`,
      );
    }
  }
  return env;
}
