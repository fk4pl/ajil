import { validateEnv } from './env.validation';

const base = { DATABASE_URL: 'postgresql://localhost/ajil', JWT_SECRET: 'dev-secret' };
const strongSecret = 'k3J9xQ2vR7mN4pL8sT1wY6zB0cF5hD2a';

describe('Environment validation', () => {
  it('accepts a development environment with a short secret', () => {
    expect(validateEnv(base)).toBe(base);
  });

  it('refuses to start without JWT_SECRET', () => {
    expect(() => validateEnv({ DATABASE_URL: base.DATABASE_URL })).toThrow(/JWT_SECRET/);
  });

  it('refuses to start without DATABASE_URL', () => {
    expect(() => validateEnv({ JWT_SECRET: strongSecret })).toThrow(/DATABASE_URL/);
  });

  it('refuses a short JWT secret in production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(/at least 32/);
  });

  it('refuses the example JWT secret in production even though it is long enough', () => {
    expect(() =>
      validateEnv({
        ...base,
        NODE_ENV: 'production',
        JWT_SECRET: 'change-me-to-a-long-random-string',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('accepts a long random secret in production', () => {
    const env = { ...base, NODE_ENV: 'production', JWT_SECRET: strongSecret };
    expect(validateEnv(env)).toBe(env);
  });

  it('refuses a JWT_EXPIRES_IN that is not a duration, so the cookie and token agree', () => {
    expect(() => validateEnv({ ...base, JWT_EXPIRES_IN: '8 hours' })).toThrow(/JWT_EXPIRES_IN/);
  });

  it('accepts a JWT_EXPIRES_IN such as "1h"', () => {
    expect(() => validateEnv({ ...base, JWT_EXPIRES_IN: '1h' })).not.toThrow();
  });
});
