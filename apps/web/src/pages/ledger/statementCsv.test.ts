import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Statement, StatementRow } from './ledgerApi.ts';
import { buildStatementCsv, kurusToCsvAmount, statementCsvFileName } from './statementCsv.ts';

function row(overrides: Partial<StatementRow>): StatementRow {
  return {
    entryId: 'e1',
    date: '2026-12-01',
    type: 'INVOICE',
    description: 'Invoice INV-0001',
    referenceId: 'r1',
    debit: 0,
    credit: 0,
    balance: 0,
    ...overrides,
  };
}

function statement(rows: StatementRow[], totals: Partial<Statement> = {}): Statement {
  return {
    workshopId: 'w1',
    rows,
    totalDebit: 0,
    totalCredit: 0,
    closingBalance: 0,
    ...totals,
  };
}

/** The CSV without its BOM, split into lines. */
function lines(csv: string): string[] {
  return csv.slice(1).split('\r\n').slice(0, -1);
}

describe('kurusToCsvAmount', () => {
  it('writes kuruş as lira with a decimal comma and no thousands dots', () => {
    assert.equal(kurusToCsvAmount(125_000_050), '1250000,50');
    assert.equal(kurusToCsvAmount(5), '0,05');
  });

  it('writes a negative amount with one leading minus sign', () => {
    assert.equal(kurusToCsvAmount(-12_550), '-125,50');
  });
});

describe('buildStatementCsv', () => {
  const sample = statement(
    [
      row({
        date: '2026-12-01',
        description: 'Invoice INV-0001',
        debit: 150_000,
        balance: 150_000,
      }),
      row({
        entryId: 'e2',
        date: '2026-12-15',
        type: 'PAYMENT',
        description: 'Payment (bank transfer)',
        credit: 200_000,
        balance: -50_000,
      }),
    ],
    { totalDebit: 150_000, totalCredit: 200_000, closingBalance: -50_000 },
  );

  it('starts with a UTF-8 BOM so Excel reads Turkish characters correctly', () => {
    assert.equal(buildStatementCsv(sample).charCodeAt(0), 0xfeff);
  });

  it('writes the header in the order date, description, debit, credit, balance', () => {
    assert.equal(lines(buildStatementCsv(sample))[0], 'Date;Description;Debit;Credit;Balance');
  });

  it('writes each entry with a DD.MM.YYYY date and a blank debit or credit for zero', () => {
    const [, invoice, payment] = lines(buildStatementCsv(sample));
    assert.equal(invoice, '01.12.2026;Invoice INV-0001;1500,00;;1500,00');
    assert.equal(payment, '15.12.2026;Payment (bank transfer);;2000,00;-500,00');
  });

  it('ends with a total row and CRLF line endings', () => {
    const csv = buildStatementCsv(sample);
    assert.ok(csv.endsWith(';Total;1500,00;2000,00;-500,00\r\n'));
    assert.equal(csv.split('\r\n').length, 5); // header, 2 entries, total, final empty part
  });

  it('keeps Turkish characters unchanged', () => {
    const csv = buildStatementCsv(
      statement([row({ description: 'İade: şanzıman, göğüs çubuğu' })]),
    );
    assert.equal(lines(csv)[1].split(';')[1], 'İade: şanzıman, göğüs çubuğu');
  });

  it('quotes a description containing the separator or quotes', () => {
    const csv = buildStatementCsv(statement([row({ description: 'Return; "damaged" part' })]));
    assert.equal(lines(csv)[1].split(';').length, 6); // the quoted ";" adds one split
    assert.ok(lines(csv)[1].includes('"Return; ""damaged"" part"'));
  });

  it('prevents a description from running as an Excel formula', () => {
    const csv = buildStatementCsv(statement([row({ description: '=HYPERLINK("x")' })]));
    assert.ok(lines(csv)[1].includes(`"'=HYPERLINK(""x"")"`));
  });

  it('gives only the header and a zero total for an empty statement', () => {
    assert.deepEqual(lines(buildStatementCsv(statement([]))), [
      'Date;Description;Debit;Credit;Balance',
      ';Total;0,00;0,00;0,00',
    ]);
  });
});

describe('statementCsvFileName', () => {
  const today = new Date(2026, 11, 21);

  it('names the file after the date when there is no workshop name', () => {
    assert.equal(statementCsvFileName(today), 'statement-2026-12-21.csv');
  });

  it('adds the workshop name with spaces and unsafe characters replaced', () => {
    assert.equal(
      statementCsvFileName(today, ' Usta Oto / Servis '),
      'statement-Usta-Oto-Servis-2026-12-21.csv',
    );
  });
});
