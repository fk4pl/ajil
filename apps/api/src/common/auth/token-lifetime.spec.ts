import { tokenLifetimeMs } from './token-lifetime';

describe('tokenLifetimeMs', () => {
  it.each([
    ['8h', 8 * 60 * 60 * 1000],
    ['30m', 30 * 60 * 1000],
    ['1d', 24 * 60 * 60 * 1000],
    ['45s', 45 * 1000],
    ['3600', 3600 * 1000], // a plain number means seconds, as in jsonwebtoken
  ])('reads "%s" as %d ms', (value, expected) => {
    expect(tokenLifetimeMs(value)).toBe(expected);
  });

  it.each(['', 'abc', '8 hours', '1w', '0h', '-1h'])('refuses "%s"', (value) => {
    expect(tokenLifetimeMs(value)).toBeNull();
  });
});
