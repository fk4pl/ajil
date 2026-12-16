import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

const ENV_FILE = path.join(__dirname, '..', '.env.test');

/**
 * Loads apps/api/.env.test into process.env and makes sure it points to the
 * test database. Throwing here stops the test run BEFORE anything touches a
 * database, so a wrong DATABASE_URL can never wipe the development data.
 */
export function loadTestEnv(): void {
  if (!fs.existsSync(ENV_FILE)) {
    throw new Error('apps/api/.env.test is missing. Copy apps/api/.env.test.example to create it.');
  }
  dotenv.config({ path: ENV_FILE, override: true });
  assertTestDatabase(process.env.DATABASE_URL);
}

export function assertTestDatabase(url: string | undefined): void {
  if (!url || !url.includes('ajil_test')) {
    throw new Error(
      `Refusing to run integration tests: DATABASE_URL must point to the "ajil_test" database, got "${url ?? '(empty)'}".`,
    );
  }
}
