/**
 * The minimum test scenarios required by CLAUDE.md ("Tests (required)") and
 * the tests that cover each one. Used by test-report.ts for the scenario
 * table in docs/TEST_REPORT.md.
 *
 * Only the scenario and the expected result are written here, taken from the
 * assertions of the tests. The test IDs and the actual result are looked up
 * in the real run: a test that did not run, or was renamed, shows up as
 * "No matching test" instead of a made-up result.
 */
export interface TestRef {
  /** End of the test file path, e.g. 'test/orders.e2e-spec.ts'. */
  file: string;
  /** The test's own name (the `it` text), exactly as written. */
  title: string;
}

export interface RequiredScenario {
  scenario: string;
  expected: string;
  tests: TestRef[];
}

export const REQUIRED_SCENARIOS: RequiredScenario[] = [
  {
    scenario: 'Approval when the limit is sufficient',
    expected:
      'Order `APPROVED`; snapshot stores limit, exposure, available = limit − exposure, policy version 1 and all three rules passed; decider recorded',
    tests: [
      {
        file: 'test/orders.e2e-spec.ts',
        title: 'approves when the limit is sufficient and stores an explainable snapshot',
      },
      {
        file: 'src/credit/credit-approval.service.spec.ts',
        title: 'approves when the limit is sufficient and every rule passes',
      },
    ],
  },
  {
    scenario: 'Explained rejection when the limit is not sufficient',
    expected:
      'Order `REJECTED` with "exceeds the available credit"; `CreditLimitRule` failed in the snapshot',
    tests: [
      {
        file: 'test/orders.e2e-spec.ts',
        title: 'rejects an order above the available credit with an explained reason',
      },
      {
        file: 'src/credit/domain/rules/credit-rules.spec.ts',
        title: 'fails when the order total exceeds the available credit by one kuruş',
      },
    ],
  },
  {
    scenario: 'Two simultaneous approvals cannot jointly exceed the limit',
    expected:
      'Two orders that each fit but not together, approved at the same time: one `APPROVED`, one `REJECTED`; available credit stays ≥ 0',
    tests: [
      {
        file: 'test/orders.e2e-spec.ts',
        title: 'does not let two simultaneous approvals jointly exceed the limit',
      },
    ],
  },
  {
    scenario: 'Rejection for a workshop with a seriously overdue invoice',
    expected:
      'Order `REJECTED` with "days overdue"; oldest overdue days above the policy maximum in the snapshot',
    tests: [
      {
        file: 'test/orders.e2e-spec.ts',
        title: 'rejects a workshop that has a seriously overdue invoice',
      },
      {
        file: 'src/credit/domain/rules/credit-rules.spec.ts',
        title: 'fails when an invoice is overdue by more than the policy maximum',
      },
    ],
  },
  {
    scenario: 'Rejection for a workshop that is on hold',
    expected:
      'Admin sets `ON_HOLD` with a reason (audited); the next order is `REJECTED` with `AccountStatusRule` failed',
    tests: [
      {
        file: 'test/credit.e2e-spec.ts',
        title: 'puts a workshop ON_HOLD with a reason, so AccountStatusRule rejects its next order',
      },
    ],
  },
  {
    scenario: 'Illegal state transition (delivering a rejected order)',
    expected: '409 `ILLEGAL_ORDER_TRANSITION`; no invoice is issued',
    tests: [
      {
        file: 'test/invoicing.e2e-spec.ts',
        title: 'returns 409 when delivering a rejected order and issues no invoice',
      },
      {
        file: 'src/orders/domain/order-state.spec.ts',
        title: 'returns a meaningful 409 error when delivering a rejected order',
      },
    ],
  },
  {
    scenario: 'Invoice status and balance after a partial payment',
    expected:
      'Invoice `PARTIALLY_PAID` with the open amount reduced by the payment; balance = invoice amount − payment',
    tests: [
      {
        file: 'test/payments.e2e-spec.ts',
        title: 'marks an invoice PARTIALLY_PAID after a partial payment and lowers the balance',
      },
      {
        file: 'src/invoicing/domain/invoice.spec.ts',
        title: 'is PARTIALLY_PAID after a partial payment before the due date',
      },
    ],
  },
  {
    scenario: 'FIFO allocation',
    expected: 'The invoice with the oldest due date is paid first, the rest goes to the next one',
    tests: [
      {
        file: 'test/payments.e2e-spec.ts',
        title: 'pays the invoice with the oldest due date first and continues with the next (FIFO)',
      },
      {
        file: 'src/payments/domain/fifo-allocation.strategy.spec.ts',
        title: 'starts with the oldest due date and spreads over several invoices',
      },
    ],
  },
  {
    scenario: 'Overpayment becomes an advance',
    expected:
      'The part above the open invoices stays unallocated; the balance becomes negative (workshop credit)',
    tests: [
      {
        file: 'test/payments.e2e-spec.ts',
        title: 'keeps an overpayment as workshop credit (advance): the balance becomes negative',
      },
      {
        file: 'src/payments/domain/fifo-allocation.strategy.spec.ts',
        title: 'returns the overpayment as remainder (advance) after every invoice is covered',
      },
    ],
  },
  {
    scenario: 'Partial return',
    expected:
      'Open amount and balance fall by the returned parts; a `RETURN_CREDIT` line appears on the statement',
    tests: [
      {
        file: 'test/returns.e2e-spec.ts',
        title: 'lowers the open amount and the balance by the returned parts (partial return)',
      },
    ],
  },
  {
    scenario: 'Rejection of a return exceeding the invoiced quantity',
    expected: '422 `RETURN_QUANTITY_EXCEEDED`; no return is recorded',
    tests: [
      {
        file: 'test/returns.e2e-spec.ts',
        title: 'rejects a return exceeding the invoiced quantity (422) and records nothing',
      },
      {
        file: 'src/returns/domain/product-return.spec.ts',
        title: 'rejects a quantity above the returnable quantity',
      },
    ],
  },
  {
    scenario: 'Return on a paid invoice',
    expected:
      'The paid invoice stays `PAID`; the credit pays the overdue invoice and the rest stays as workshop credit (balance negative)',
    tests: [
      {
        file: 'test/returns.e2e-spec.ts',
        title: 'applies the credit to the overdue invoice in the same receipt and keeps the rest',
      },
      {
        file: 'src/returns/return.service.spec.ts',
        title: 'on a paid invoice, applies the credit to another open invoice and keeps the rest',
      },
    ],
  },
  {
    scenario: 'UPDATE or DELETE on `LedgerEntry` fails at the database level',
    expected: 'Raw SQL UPDATE and DELETE are refused by the trigger with an "append-only" error',
    tests: [
      {
        file: 'test/ledger-append-only.e2e-spec.ts',
        title: 'rejects UPDATE on a ledger entry at the database level',
      },
      {
        file: 'test/ledger-append-only.e2e-spec.ts',
        title: 'rejects DELETE on a ledger entry at the database level',
      },
    ],
  },
  {
    scenario: 'A limit change does not affect existing invoices',
    expected:
      'The invoice keeps its due date and amount; the next approval is `REJECTED` with the new limit in the snapshot',
    tests: [
      {
        file: 'test/credit.e2e-spec.ts',
        title: 'does not change existing invoices; the new limit applies to later credit checks',
      },
      {
        file: 'test/invoicing.e2e-spec.ts',
        title: 'does not change the due date of existing invoices when the payment term changes',
      },
    ],
  },
  {
    scenario: 'Invalid input (negative amount, missing field) returns 400',
    expected: '400 with an error code in `{ error: { code, message } }`',
    tests: [
      { file: 'test/payments.e2e-spec.ts', title: 'returns 400 for a negative amount' },
      { file: 'test/security.e2e-spec.ts', title: 'returns 400 when a required field is missing' },
    ],
  },
  {
    scenario: 'Unauthenticated access returns 401',
    expected: '401 for a protected endpoint without a cookie and for a forged token',
    tests: [
      {
        file: 'test/security.e2e-spec.ts',
        title: 'returns 401 for a protected endpoint without a cookie',
      },
      { file: 'test/security.e2e-spec.ts', title: 'returns 401 for a forged or invalid token' },
    ],
  },
  {
    scenario: "Access to another workshop's data returns 403",
    expected: "403 when a workshop opens another workshop's order, invoice or statement",
    tests: [
      {
        file: 'test/orders.e2e-spec.ts',
        title: "returns 403 when a workshop opens or cancels another workshop's order",
      },
      {
        file: 'test/invoicing.e2e-spec.ts',
        title: "returns 403 when a workshop opens another workshop's invoice",
      },
      {
        file: 'test/invoicing.e2e-spec.ts',
        title: "returns 403 when a workshop asks for another workshop's statement",
      },
    ],
  },
  {
    scenario: 'User management: duplicates and roles',
    expected:
      '409 for a used tax number or email (nothing created); 403 for staff and workshop users',
    tests: [
      {
        file: 'test/users.e2e-spec.ts',
        title: 'returns 409 for a tax number that is already used and creates nothing',
      },
      {
        file: 'test/users.e2e-spec.ts',
        title: 'returns 409 for an email that is already used and creates no workshop',
      },
      {
        file: 'test/users.e2e-spec.ts',
        title: 'returns 403 when supplier staff or a workshop user manages users',
      },
    ],
  },
];
