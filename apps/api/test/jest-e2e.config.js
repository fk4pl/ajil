/**
 * Integration tests: test/*.e2e-spec.ts, run against the real "ajil_test"
 * database. globalSetup resets that database (migrations + seed) once.
 */
module.exports = {
  displayName: 'integration',
  rootDir: '..',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: 'test/.*\\.e2e-spec\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  testEnvironment: 'node',
  globalSetup: '<rootDir>/test/global-setup.ts',
  setupFiles: ['<rootDir>/test/load-test-env.ts'],
  testTimeout: 30000,
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.spec.ts', '!src/main.ts'],
  coverageDirectory: '<rootDir>/coverage/integration',
  coverageReporters: ['text-summary', 'json-summary', 'lcov'],
};
