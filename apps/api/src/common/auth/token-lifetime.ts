const UNIT_MS: Record<string, number> = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/** The lifetime used when JWT_EXPIRES_IN is not set. */
export const DEFAULT_TOKEN_LIFETIME = '8h';

/**
 * Converts a JWT lifetime such as "8h", "30m", "1d" or "3600" (seconds, as
 * jsonwebtoken reads a plain number) into milliseconds, so the login cookie
 * expires at the same moment as the token inside it.
 * Returns null for a value it does not understand.
 */
export function tokenLifetimeMs(value: string): number | null {
  const match = /^(\d+)\s*([smhd]?)$/.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]);
  if (amount <= 0) return null;
  return amount * UNIT_MS[match[2] || 's'];
}
