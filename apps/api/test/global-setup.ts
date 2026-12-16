import { execSync } from 'child_process';
import * as path from 'path';
import { assertTestDatabase, loadTestEnv } from './test-env';

/**
 * Runs once before all integration tests: resets the test database
 * (drops everything, applies all migrations, runs the seed).
 */
export default function globalSetup(): void {
  loadTestEnv();
  // Checked again right before the destructive command, on purpose.
  assertTestDatabase(process.env.DATABASE_URL);

  execSync('npx prisma migrate reset --force', {
    cwd: path.join(__dirname, '..'),
    env: process.env,
    stdio: 'inherit',
  });
}
