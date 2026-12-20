/**
 * A reporter for Node's built-in test runner that writes the results in the
 * same JSON shape as `jest --json`, so scripts/test-report.ts in the API can
 * put the web unit tests in docs/TEST_REPORT.md the same way.
 *
 *   node --test --test-reporter=./scripts/json-reporter.mjs --test-reporter-destination=out.json
 */
export default async function* jsonReporter(source) {
  const files = new Map(); // file -> assertionResults
  const titles = []; // titles[nesting] = name of the describe/it currently running
  let passed = 0;
  let failed = 0;
  let skipped = 0;

  for await (const event of source) {
    const { type, data } = event;
    if (type === 'test:start') {
      titles[data.nesting] = data.name;
      continue;
    }
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    if (data.details?.type === 'suite' || !data.file) continue; // describe blocks are not test cases

    const status = data.skip || data.todo ? 'pending' : type === 'test:pass' ? 'passed' : 'failed';
    if (status === 'passed') passed += 1;
    else if (status === 'failed') failed += 1;
    else skipped += 1;

    const results = files.get(data.file) ?? [];
    results.push({
      ancestorTitles: titles.slice(0, data.nesting),
      title: data.name,
      status,
      duration: data.details?.duration_ms ?? null,
      failureMessages: status === 'failed' ? [String(data.details?.error?.message ?? '')] : [],
    });
    files.set(data.file, results);
  }

  yield JSON.stringify({
    numTotalTests: passed + failed + skipped,
    numPassedTests: passed,
    numFailedTests: failed,
    numPendingTests: skipped,
    success: failed === 0 && passed > 0,
    testResults: [...files].map(([name, assertionResults]) => ({ name, assertionResults })),
  });
}
