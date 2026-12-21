/**
 * Generates docs/TEST_REPORT.md from the output of tests that actually ran.
 *
 *   npm run test:report
 *
 * 1. Runs the unit tests (with coverage) and the integration tests, asking
 *    Jest for machine-readable JSON results.
 * 2. Writes a Markdown table with one row per test case, using the
 *    describe/it names, and the coverage summary.
 *
 * Nothing in the report is typed by hand: if a test did not run, it is not
 * in the report. Re-run this script after the tests change.
 */
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { REQUIRED_SCENARIOS, type TestRef } from './required-scenarios';

const API_DIR = path.join(__dirname, '..');
const WEB_DIR = path.join(API_DIR, '..', 'web');
const REPORT_FILE = path.join(API_DIR, '..', '..', 'docs', 'TEST_REPORT.md');
const RESULTS_DIR = path.join(API_DIR, 'coverage');
const JEST_BIN = path.join(path.dirname(require.resolve('jest/package.json')), 'bin', 'jest.js');

interface JestAssertion {
  ancestorTitles: string[];
  title: string;
  status: 'passed' | 'failed' | 'pending' | 'skipped' | 'todo' | 'disabled';
  duration?: number | null;
  failureMessages: string[];
}

interface JestFileResult {
  name: string;
  assertionResults: JestAssertion[];
}

interface JestJson {
  numTotalTests: number;
  numPassedTests: number;
  numFailedTests: number;
  numPendingTests: number;
  success: boolean;
  testResults: JestFileResult[];
}

interface CoverageTotals {
  lines: { pct: number };
  statements?: { pct: number }; // Node's test runner does not report statements
  functions: { pct: number };
  branches: { pct: number };
}

interface SuiteRun {
  label: string;
  baseDir: string; // test file paths in the report are relative to this folder
  idPrefix: string;
  type: string;
  command: string;
  results: JestJson | null;
  coverage: CoverageTotals | null;
}

function runJest(
  label: string,
  idPrefix: string,
  type: string,
  args: string[],
  coverageDir: string,
): SuiteRun {
  const outputFile = path.join(RESULTS_DIR, `${idPrefix.toLowerCase()}-results.json`);
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  fs.rmSync(outputFile, { force: true });

  const jestArgs = [...args, '--coverage', '--json', `--outputFile=${outputFile}`];
  const command = ['jest', ...args, '--coverage'].join(' ');
  console.log(`\n> ${command}\n`);
  // NestJS 12 is published as ES modules; this flag lets Jest load them (as in the NestJS starter).
  spawnSync(process.execPath, ['--experimental-vm-modules', JEST_BIN, ...jestArgs], {
    cwd: API_DIR,
    stdio: 'inherit',
    env: process.env,
  });

  const results = fs.existsSync(outputFile)
    ? (JSON.parse(fs.readFileSync(outputFile, 'utf8')) as JestJson)
    : null;
  const summaryFile = path.join(API_DIR, coverageDir, 'coverage-summary.json');
  const coverage = fs.existsSync(summaryFile)
    ? (JSON.parse(fs.readFileSync(summaryFile, 'utf8')).total as CoverageTotals)
    : null;
  return { label, baseDir: API_DIR, idPrefix, type, command, results, coverage };
}

/**
 * Runs the web unit tests with Node's built-in test runner. Its JSON reporter
 * (apps/web/scripts/json-reporter.mjs) writes the same shape as `jest --json`,
 * and coverage comes from the runner's lcov output.
 */
function runWebTests(): SuiteRun {
  const outputFile = path.join(RESULTS_DIR, 'web-results.json');
  const lcovFile = path.join(RESULTS_DIR, 'web', 'lcov.info');
  fs.mkdirSync(path.dirname(lcovFile), { recursive: true });
  fs.rmSync(outputFile, { force: true });
  fs.rmSync(lcovFile, { force: true });

  const testFiles = 'src/**/*.test.ts';
  const command = `node --test --experimental-test-coverage '${testFiles}'`;
  console.log(`\n> ${command} (in apps/web)\n`);
  spawnSync(
    process.execPath,
    [
      '--test',
      '--experimental-test-coverage',
      '--test-coverage-exclude=src/**/*.test.ts',
      '--test-reporter=spec',
      '--test-reporter-destination=stdout',
      '--test-reporter=./scripts/json-reporter.mjs',
      `--test-reporter-destination=${outputFile}`,
      '--test-reporter=lcov',
      `--test-reporter-destination=${lcovFile}`,
      testFiles,
    ],
    { cwd: WEB_DIR, stdio: 'inherit', env: process.env },
  );

  const results = fs.existsSync(outputFile)
    ? (JSON.parse(fs.readFileSync(outputFile, 'utf8')) as JestJson)
    : null;
  const coverage = fs.existsSync(lcovFile) ? lcovTotals(fs.readFileSync(lcovFile, 'utf8')) : null;
  return {
    label: 'Web unit tests',
    baseDir: WEB_DIR,
    idPrefix: 'WT',
    type: 'Unit (web)',
    command,
    results,
    coverage,
  };
}

/** Adds up the found/hit counters (LF/LH, FNF/FNH, BRF/BRH) of an lcov file. */
function lcovTotals(lcov: string): CoverageTotals {
  const sum = (key: string) =>
    [...lcov.matchAll(new RegExp(`^${key}:(\\d+)$`, 'gm'))].reduce((t, m) => t + Number(m[1]), 0);
  const percent = (hit: number, found: number) => ({
    pct: found === 0 ? 100 : (100 * hit) / found,
  });
  return {
    lines: percent(sum('LH'), sum('LF')),
    functions: percent(sum('FNH'), sum('FNF')),
    branches: percent(sum('BRH'), sum('BRF')),
  };
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function statusText(status: JestAssertion['status']): string {
  if (status === 'passed') return 'Passed';
  if (status === 'failed') return '**Failed**';
  return 'Skipped';
}

/** The report ID of every test that ran, so other tables can refer to it. */
interface IndexedTest {
  id: string;
  file: string; // path relative to the repository root
  title: string;
  status: JestAssertion['status'];
}

function sortedFiles(run: SuiteRun): JestFileResult[] {
  return [...(run.results?.testResults ?? [])].sort((a, b) => a.name.localeCompare(b.name));
}

/** Numbers the tests exactly like caseTable(), so both tables show the same IDs. */
function indexTests(runs: SuiteRun[]): IndexedTest[] {
  const index: IndexedTest[] = [];
  for (const run of runs) {
    let counter = 0;
    for (const file of sortedFiles(run)) {
      for (const test of file.assertionResults) {
        counter += 1;
        index.push({
          id: `${run.idPrefix}-${String(counter).padStart(3, '0')}`,
          file: path.relative(path.join(API_DIR, '..', '..'), file.name),
          title: test.title,
          status: test.status,
        });
      }
    }
  }
  return index;
}

function findTest(index: IndexedTest[], ref: TestRef): IndexedTest | undefined {
  return index.find((t) => t.file.endsWith(ref.file) && t.title === ref.title);
}

/** The course's required scenarios with the IDs and results of the tests that cover them. */
function scenarioTable(runs: SuiteRun[]): string[] {
  const index = indexTests(runs);
  const lines = [
    '## Required scenarios',
    '',
    'Each minimum scenario from the project brief, the tests that cover it (IDs from the tables',
    'below) and the expected result taken from their assertions. The actual result is "Passed"',
    'only if every listed test ran and passed in this run.',
    '',
    '| # | Scenario | Tests | Expected result | Actual result |',
    '|---|----------|-------|-----------------|---------------|',
  ];
  REQUIRED_SCENARIOS.forEach((scenario, i) => {
    const found = scenario.tests.map((ref) => findTest(index, ref));
    const ids = found.map((t, j) => t?.id ?? `_missing: ${scenario.tests[j].title}_`).join(', ');
    let actual: string;
    if (found.some((t) => !t)) actual = '**No matching test**';
    else if (found.every((t) => t!.status === 'passed')) actual = 'Passed';
    else if (found.some((t) => t!.status === 'failed')) actual = '**Failed**';
    else actual = 'Skipped';
    lines.push(
      `| ${i + 1} | ${escapeCell(scenario.scenario)} | ${escapeCell(ids)} | ${escapeCell(scenario.expected)} | ${actual} |`,
    );
  });
  lines.push('');
  return lines;
}

function caseTable(run: SuiteRun): string[] {
  if (!run.results) {
    return [
      `_The ${run.label.toLowerCase()} did not produce results (see the console output of the run)._`,
      '',
    ];
  }
  const lines = [
    '| ID | Test file | Description | Type | Expected result | Actual result |',
    '|----|-----------|-------------|------|-----------------|---------------|',
  ];
  let counter = 0;
  for (const file of sortedFiles(run)) {
    const relative = path.relative(run.baseDir, file.name);
    for (const test of file.assertionResults) {
      counter += 1;
      const id = `${run.idPrefix}-${String(counter).padStart(3, '0')}`;
      const description = [...test.ancestorTitles, test.title].join(' › ');
      lines.push(
        `| ${id} | \`${relative}\` | ${escapeCell(description)} | ${run.type} | Test passes | ${statusText(test.status)} |`,
      );
    }
  }
  lines.push('');
  return lines;
}

function failures(run: SuiteRun): string[] {
  if (!run.results) return [];
  const failed = run.results.testResults.flatMap((file) =>
    file.assertionResults
      .filter((test) => test.status === 'failed')
      .map((test) => ({ file: path.relative(run.baseDir, file.name), test })),
  );
  if (failed.length === 0) return [];
  const lines = [`### Failures (${run.label.toLowerCase()})`, ''];
  for (const { file, test } of failed) {
    lines.push(`- \`${file}\`: ${escapeCell([...test.ancestorTitles, test.title].join(' › '))}`);
    const firstLine = (test.failureMessages[0] ?? '').split('\n')[0];
    if (firstLine) lines.push(`  - ${escapeCell(firstLine)}`);
  }
  lines.push('');
  return lines;
}

function pct(value: number | undefined): string {
  return value === undefined ? 'n/a' : `${value.toFixed(1)}%`;
}

function buildReport(runs: SuiteRun[]): string {
  const generatedAt = new Date().toISOString();
  const lines: string[] = [
    '# Test Report',
    '',
    `> Generated automatically by \`npm run test:report\` on ${generatedAt}.`,
    '> Do not edit by hand: every row below comes from the JSON output of a real Jest run.',
    '',
    '## Test strategy',
    '',
    '- **Unit tests** (`apps/api/src/**/*.spec.ts`): domain classes and services in isolation.',
    '  Services are tested with in-memory fake repositories, so no database is needed.',
    '- **Integration tests** (`apps/api/test/*.e2e-spec.ts`): the whole NestJS application is',
    '  started in memory and called over HTTP with Supertest, against a separate PostgreSQL',
    '  database (`ajil_test`) that is reset (migrations + seed) before the run.',
    '- **Web unit tests** (`apps/web/src/**/*.test.ts`): pure front-end functions (money',
    "  parsing and formatting, date formatting, the API client's error handling, the sidebar",
    '  navigation and unread badge, the statement CSV file and the printable invoice summary),',
    "  run with Node's built-in test runner (DECISIONS D-47). Their coverage counts only the",
    '  files these tests load.',
    '- Every feature is tested with normal and error scenarios (invalid input, missing',
    '  authentication, wrong role, business rule violations). The required scenarios table',
    '  maps the minimum scenarios of the project brief to the test IDs.',
    '',
    '## Summary',
    '',
    '| Suite | Command | Total | Passed | Failed | Skipped |',
    '|-------|---------|-------|--------|--------|---------|',
  ];

  for (const run of runs) {
    const r = run.results;
    lines.push(
      r
        ? `| ${run.label} | \`${run.command}\` | ${r.numTotalTests} | ${r.numPassedTests} | ${r.numFailedTests} | ${r.numPendingTests} |`
        : `| ${run.label} | \`${run.command}\` | – | – | – | – (did not run) |`,
    );
  }

  lines.push('', '## Coverage summary', '');
  lines.push('| Suite | Statements | Branches | Functions | Lines |');
  lines.push('|-------|------------|----------|-----------|-------|');
  for (const run of runs) {
    const c = run.coverage;
    lines.push(
      `| ${run.label} | ${pct(c?.statements?.pct)} | ${pct(c?.branches.pct)} | ${pct(c?.functions.pct)} | ${pct(c?.lines.pct)} |`,
    );
  }
  lines.push('');
  lines.push(...scenarioTable(runs));

  for (const run of runs) {
    lines.push(`## Test cases: ${run.label.toLowerCase()}`, '');
    lines.push(...caseTable(run));
    lines.push(...failures(run));
  }

  return lines.join('\n');
}

function main(): void {
  const runs = [
    runJest('Unit tests', 'UT', 'Unit', [], 'coverage/unit'),
    runJest(
      'Integration tests',
      'IT',
      'Integration',
      ['--config', './test/jest-e2e.config.js', '--runInBand'],
      'coverage/integration',
    ),
    runWebTests(),
  ];
  fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  fs.writeFileSync(REPORT_FILE, buildReport(runs) + '\n');
  console.log(`\nTest report written to ${path.relative(process.cwd(), REPORT_FILE)}`);

  const allPassed = runs.every((run) => run.results?.success === true);
  process.exitCode = allPassed ? 0 : 1;
}

main();
