/**
 * Unit tests: *.spec.ts next to the code (and test/test-env.spec.ts).
 * No database needed. Integration tests (*.e2e-spec.ts) use test/jest-e2e.config.js.
 */
module.exports = {
  displayName: 'unit',
  rootDir: '.',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: '.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  testEnvironment: 'node',
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.spec.ts',
    '!src/main.ts',
    '!src/**/*.module.ts',
    '!src/**/*.dto.ts',
    '!src/**/testing/**',
  ],
  coverageDirectory: '<rootDir>/coverage/unit',
  coverageReporters: ['text-summary', 'json-summary', 'lcov'],
};
