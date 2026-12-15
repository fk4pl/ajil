import { assertTestDatabase } from './test-env';

describe('Integration test database guard', () => {
  it('accepts a DATABASE_URL that points to ajil_test', () => {
    expect(() =>
      assertTestDatabase('postgresql://ajil:ajil@localhost:5432/ajil_test?schema=public'),
    ).not.toThrow();
  });

  it('refuses the development database so it is never reset by tests', () => {
    expect(() =>
      assertTestDatabase('postgresql://ajil:ajil@localhost:5432/ajil?schema=public'),
    ).toThrow(/ajil_test/);
  });

  it('refuses an empty DATABASE_URL', () => {
    expect(() => assertTestDatabase(undefined)).toThrow(/ajil_test/);
  });
});
