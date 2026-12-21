# Test Report

> Generated automatically by `npm run test:report` on 2026-12-21T17:37:26.840Z.
> Do not edit by hand: every row below comes from the JSON output of a real Jest run.

## Test strategy

- **Unit tests** (`apps/api/src/**/*.spec.ts`): domain classes and services in isolation.
  Services are tested with in-memory fake repositories, so no database is needed.
- **Integration tests** (`apps/api/test/*.e2e-spec.ts`): the whole NestJS application is
  started in memory and called over HTTP with Supertest, against a separate PostgreSQL
  database (`ajil_test`) that is reset (migrations + seed) before the run.
- **Web unit tests** (`apps/web/src/**/*.test.ts`): pure front-end functions (money
  parsing and formatting, date formatting, the API client's error handling, the sidebar
  navigation and unread badge, the statement CSV file and the printable invoice summary),
  run with Node's built-in test runner (DECISIONS D-47). Their coverage counts only the
  files these tests load.
- Every feature is tested with normal and error scenarios (invalid input, missing
  authentication, wrong role, business rule violations). The required scenarios table
  maps the minimum scenarios of the project brief to the test IDs.

## Summary

| Suite | Command | Total | Passed | Failed | Skipped |
|-------|---------|-------|--------|--------|---------|
| Unit tests | `jest --coverage` | 339 | 339 | 0 | 0 |
| Integration tests | `jest --config ./test/jest-e2e.config.js --runInBand --coverage` | 177 | 177 | 0 | 0 |
| Web unit tests | `node --test --experimental-test-coverage 'src/**/*.test.ts'` | 59 | 59 | 0 | 0 |

## Coverage summary

| Suite | Statements | Branches | Functions | Lines |
|-------|------------|----------|-----------|-------|
| Unit tests | 73.7% | 46.0% | 67.6% | 75.0% |
| Integration tests | 93.2% | 72.4% | 92.3% | 93.9% |
| Web unit tests | n/a | 100.0% | 93.1% | 97.8% |

## Required scenarios

Each minimum scenario from the project brief, the tests that cover it (IDs from the tables
below) and the expected result taken from their assertions. The actual result is "Passed"
only if every listed test ran and passed in this run.

| # | Scenario | Tests | Expected result | Actual result |
|---|----------|-------|-----------------|---------------|
| 1 | Approval when the limit is sufficient | IT-091, UT-050 | Order `APPROVED`; snapshot stores limit, exposure, available = limit − exposure, policy version 1 and all three rules passed; decider recorded | Passed |
| 2 | Explained rejection when the limit is not sufficient | IT-092, UT-088 | Order `REJECTED` with "exceeds the available credit"; `CreditLimitRule` failed in the snapshot | Passed |
| 3 | Two simultaneous approvals cannot jointly exceed the limit | IT-094 | Two orders that each fit but not together, approved at the same time: one `APPROVED`, one `REJECTED`; available credit stays ≥ 0 | Passed |
| 4 | Rejection for a workshop with a seriously overdue invoice | IT-093, UT-085 | Order `REJECTED` with "days overdue"; oldest overdue days above the policy maximum in the snapshot | Passed |
| 5 | Rejection for a workshop that is on hold | IT-025 | Admin sets `ON_HOLD` with a reason (audited); the next order is `REJECTED` with `AccountStatusRule` failed | Passed |
| 6 | Illegal state transition (delivering a rejected order) | IT-042, UT-182 | 409 `ILLEGAL_ORDER_TRANSITION`; no invoice is issued | Passed |
| 7 | Invoice status and balance after a partial payment | IT-107, UT-102 | Invoice `PARTIALLY_PAID` with the open amount reduced by the payment; balance = invoice amount − payment | Passed |
| 8 | FIFO allocation | IT-109, UT-228 | The invoice with the oldest due date is paid first, the rest goes to the next one | Passed |
| 9 | Overpayment becomes an advance | IT-110, UT-229 | The part above the open invoices stays unallocated; the balance becomes negative (workshop credit) | Passed |
| 10 | Partial return | IT-133 | Open amount and balance fall by the returned parts; a `RETURN_CREDIT` line appears on the statement | Passed |
| 11 | Rejection of a return exceeding the invoiced quantity | IT-135, UT-259 | 422 `RETURN_QUANTITY_EXCEEDED`; no return is recorded | Passed |
| 12 | Return on a paid invoice | IT-142, UT-298 | The paid invoice stays `PAID`; the credit pays the overdue invoice and the rest stays as workshop credit (balance negative) | Passed |
| 13 | UPDATE or DELETE on `LedgerEntry` fails at the database level | IT-064, IT-065 | Raw SQL UPDATE and DELETE are refused by the trigger with an "append-only" error | Passed |
| 14 | A limit change does not affect existing invoices | IT-030, IT-057 | The invoice keeps its due date and amount; the next approval is `REJECTED` with the new limit in the snapshot | Passed |
| 15 | Invalid input (negative amount, missing field) returns 400 | IT-113, IT-162 | 400 with an error code in `{ error: { code, message } }` | Passed |
| 16 | Unauthenticated access returns 401 | IT-154, IT-155 | 401 for a protected endpoint without a cookie and for a forged token | Passed |
| 17 | Access to another workshop's data returns 403 | IT-102, IT-055, IT-060 | 403 when a workshop opens another workshop's order, invoice or statement | Passed |
| 18 | User management: duplicates and roles | IT-167, IT-168, IT-176 | 409 for a used tax number or email (nothing created); 403 for staff and workshop users | Passed |

## Test cases: unit tests

| ID | Test file | Description | Type | Expected result | Actual result |
|----|-----------|-------------|------|-----------------|---------------|
| UT-001 | `src/auth/auth.service.spec.ts` | AuthService › logs in with correct credentials and returns a token with the role and workshop | Unit | Test passes | Passed |
| UT-002 | `src/auth/auth.service.spec.ts` | AuthService › treats the email case-insensitively | Unit | Test passes | Passed |
| UT-003 | `src/auth/auth.service.spec.ts` | AuthService › rejects a wrong password | Unit | Test passes | Passed |
| UT-004 | `src/auth/auth.service.spec.ts` | AuthService › rejects an unknown email with the same error as a wrong password | Unit | Test passes | Passed |
| UT-005 | `src/auth/auth.service.spec.ts` | AuthService › still verifies a password for an unknown email, so timing does not reveal which emails exist | Unit | Test passes | Passed |
| UT-006 | `src/auth/auth.service.spec.ts` | AuthService › returns the current user, or 401 if the user no longer exists | Unit | Test passes | Passed |
| UT-007 | `src/catalog/catalog.service.spec.ts` | CatalogService › shows workshops only active products | Unit | Test passes | Passed |
| UT-008 | `src/catalog/catalog.service.spec.ts` | CatalogService › shows the supplier inactive products too | Unit | Test passes | Passed |
| UT-009 | `src/catalog/catalog.service.spec.ts` | CatalogService › hides an inactive product from a workshop (404) | Unit | Test passes | Passed |
| UT-010 | `src/catalog/catalog.service.spec.ts` | CatalogService › creates a product and records who created it in the audit log | Unit | Test passes | Passed |
| UT-011 | `src/catalog/catalog.service.spec.ts` | CatalogService › refuses a duplicate SKU with 409 | Unit | Test passes | Passed |
| UT-012 | `src/catalog/catalog.service.spec.ts` | CatalogService › deactivates a product and audits the previous values | Unit | Test passes | Passed |
| UT-013 | `src/catalog/catalog.service.spec.ts` | CatalogService › returns 404 when updating a missing product | Unit | Test passes | Passed |
| UT-014 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › reads "8h" as 28800000 ms | Unit | Test passes | Passed |
| UT-015 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › reads "30m" as 1800000 ms | Unit | Test passes | Passed |
| UT-016 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › reads "1d" as 86400000 ms | Unit | Test passes | Passed |
| UT-017 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › reads "45s" as 45000 ms | Unit | Test passes | Passed |
| UT-018 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › reads "3600" as 3600000 ms | Unit | Test passes | Passed |
| UT-019 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › refuses "" | Unit | Test passes | Passed |
| UT-020 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › refuses "abc" | Unit | Test passes | Passed |
| UT-021 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › refuses "8 hours" | Unit | Test passes | Passed |
| UT-022 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › refuses "1w" | Unit | Test passes | Passed |
| UT-023 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › refuses "0h" | Unit | Test passes | Passed |
| UT-024 | `src/common/auth/token-lifetime.spec.ts` | tokenLifetimeMs › refuses "-1h" | Unit | Test passes | Passed |
| UT-025 | `src/common/auth/workshop-access.spec.ts` | Workshop access › allows supplier admin and staff to access any workshop | Unit | Test passes | Passed |
| UT-026 | `src/common/auth/workshop-access.spec.ts` | Workshop access › allows a workshop user to access their own workshop | Unit | Test passes | Passed |
| UT-027 | `src/common/auth/workshop-access.spec.ts` | Workshop access › denies a workshop user access to another workshop's data | Unit | Test passes | Passed |
| UT-028 | `src/common/auth/workshop-access.spec.ts` | Workshop access › denies a workshop user without a workshop | Unit | Test passes | Passed |
| UT-029 | `src/common/config/env.validation.spec.ts` | Environment validation › accepts a development environment with a short secret | Unit | Test passes | Passed |
| UT-030 | `src/common/config/env.validation.spec.ts` | Environment validation › refuses to start without JWT_SECRET | Unit | Test passes | Passed |
| UT-031 | `src/common/config/env.validation.spec.ts` | Environment validation › refuses to start without DATABASE_URL | Unit | Test passes | Passed |
| UT-032 | `src/common/config/env.validation.spec.ts` | Environment validation › refuses a short JWT secret in production | Unit | Test passes | Passed |
| UT-033 | `src/common/config/env.validation.spec.ts` | Environment validation › refuses the example JWT secret in production even though it is long enough | Unit | Test passes | Passed |
| UT-034 | `src/common/config/env.validation.spec.ts` | Environment validation › accepts a long random secret in production | Unit | Test passes | Passed |
| UT-035 | `src/common/config/env.validation.spec.ts` | Environment validation › refuses a JWT_EXPIRES_IN that is not a duration, so the cookie and token agree | Unit | Test passes | Passed |
| UT-036 | `src/common/config/env.validation.spec.ts` | Environment validation › accepts a JWT_EXPIRES_IN such as "1h" | Unit | Test passes | Passed |
| UT-037 | `src/common/filters/http-exception.filter.spec.ts` | HttpExceptionFilter › returns a domain error with its own code, message and status | Unit | Test passes | Passed |
| UT-038 | `src/common/filters/http-exception.filter.spec.ts` | HttpExceptionFilter › joins the validation messages of a 400 into one string | Unit | Test passes | Passed |
| UT-039 | `src/common/filters/http-exception.filter.spec.ts` | HttpExceptionFilter › maps an HTTP exception to a readable code | Unit | Test passes | Passed |
| UT-040 | `src/common/filters/http-exception.filter.spec.ts` | HttpExceptionFilter › answers a rate-limit error with a plain message, without the internal class name | Unit | Test passes | Passed |
| UT-041 | `src/common/filters/http-exception.filter.spec.ts` | HttpExceptionFilter › hides the details of an unexpected error behind a generic 500 | Unit | Test passes | Passed |
| UT-042 | `src/common/guards/jwt-auth.guard.spec.ts` | JwtAuthGuard › lets a @Public() endpoint through without a cookie | Unit | Test passes | Passed |
| UT-043 | `src/common/guards/jwt-auth.guard.spec.ts` | JwtAuthGuard › rejects a request without the auth cookie with 401 | Unit | Test passes | Passed |
| UT-044 | `src/common/guards/jwt-auth.guard.spec.ts` | JwtAuthGuard › rejects a token signed with another secret with 401 | Unit | Test passes | Passed |
| UT-045 | `src/common/guards/jwt-auth.guard.spec.ts` | JwtAuthGuard › rejects an expired token with 401 | Unit | Test passes | Passed |
| UT-046 | `src/common/guards/jwt-auth.guard.spec.ts` | JwtAuthGuard › attaches the user from a valid token, including the workshop | Unit | Test passes | Passed |
| UT-047 | `src/common/guards/roles.guard.spec.ts` | RolesGuard › allows any logged-in user when the endpoint has no @Roles | Unit | Test passes | Passed |
| UT-048 | `src/common/guards/roles.guard.spec.ts` | RolesGuard › allows a user whose role is listed | Unit | Test passes | Passed |
| UT-049 | `src/common/guards/roles.guard.spec.ts` | RolesGuard › rejects a user whose role is not listed with 403 | Unit | Test passes | Passed |
| UT-050 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › approves when the limit is sufficient and every rule passes | Unit | Test passes | Passed |
| UT-051 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › counts approved but undelivered orders in the exposure | Unit | Test passes | Passed |
| UT-052 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › rejects a workshop with an invoice overdue longer than the policy allows | Unit | Test passes | Passed |
| UT-053 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › rejects a workshop that is on hold, while still reporting every rule | Unit | Test passes | Passed |
| UT-054 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › runs any rule it is given without knowing its class (Open/Closed) | Unit | Test passes | Passed |
| UT-055 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › fails clearly when the workshop has no credit account | Unit | Test passes | Passed |
| UT-056 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › fails clearly when no credit policy is in force | Unit | Test passes | Passed |
| UT-057 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › locks the credit account row of the workshop | Unit | Test passes | Passed |
| UT-058 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › previews limit, exposure and available credit for the workshop | Unit | Test passes | Passed |
| UT-059 | `src/credit/credit-limit.service.spec.ts` | CreditLimitService › changes the limit under the account lock and keeps the old value in the history | Unit | Test passes | Passed |
| UT-060 | `src/credit/credit-limit.service.spec.ts` | CreditLimitService › rejects a change that keeps both the limit and the payment term | Unit | Test passes | Passed |
| UT-061 | `src/credit/credit-limit.service.spec.ts` | CreditLimitService › changes only the payment term when the limit stays the same | Unit | Test passes | Passed |
| UT-062 | `src/credit/credit-limit.service.spec.ts` | CreditLimitService › returns 404 for a workshop without a credit account | Unit | Test passes | Passed |
| UT-063 | `src/credit/credit-limit.service.spec.ts` | CreditLimitService › lists the limit history with the name of the user who changed it | Unit | Test passes | Passed |
| UT-064 | `src/credit/credit-policy.service.spec.ts` | CreditPolicyService › saves a change as a new version and keeps the old version unchanged | Unit | Test passes | Passed |
| UT-065 | `src/credit/credit-policy.service.spec.ts` | CreditPolicyService › marks only the version in force as active | Unit | Test passes | Passed |
| UT-066 | `src/credit/credit-policy.service.spec.ts` | CreditPolicyService › rejects a version that would start in the past | Unit | Test passes | Passed |
| UT-067 | `src/credit/domain/credit-check-result.spec.ts` | CreditCheckResult › is approved only when every rule passed | Unit | Test passes | Passed |
| UT-068 | `src/credit/domain/credit-check-result.spec.ts` | CreditCheckResult › uses the message of the first failed rule as the rejection reason | Unit | Test passes | Passed |
| UT-069 | `src/credit/domain/credit-check-result.spec.ts` | CreditCheckResult › has no rejection reason when approved | Unit | Test passes | Passed |
| UT-070 | `src/credit/domain/credit-check-result.spec.ts` | CreditCheckResult › builds a snapshot with limit, exposure, available, policy version and rule results | Unit | Test passes | Passed |
| UT-071 | `src/credit/domain/overdue.spec.ts` | Oldest overdue days (credit check input) › returns the days of the oldest overdue open invoice | Unit | Test passes | Passed |
| UT-072 | `src/credit/domain/overdue.spec.ts` | Oldest overdue days (credit check input) › ignores fully paid invoices even if their due date has passed | Unit | Test passes | Passed |
| UT-073 | `src/credit/domain/overdue.spec.ts` | Oldest overdue days (credit check input) › ignores an overdue invoice that was covered by return credit | Unit | Test passes | Passed |
| UT-074 | `src/credit/domain/overdue.spec.ts` | Oldest overdue days (credit check input) › returns 0 when invoices are not due yet | Unit | Test passes | Passed |
| UT-075 | `src/credit/domain/policy-version.spec.ts` | Next credit policy version › numbers the new version after the latest one and starts it now by default | Unit | Test passes | Passed |
| UT-076 | `src/credit/domain/policy-version.spec.ts` | Next credit policy version › accepts a start date in the future | Unit | Test passes | Passed |
| UT-077 | `src/credit/domain/policy-version.spec.ts` | Next credit policy version › starts at version 1 when there is no policy yet | Unit | Test passes | Passed |
| UT-078 | `src/credit/domain/policy-version.spec.ts` | Next credit policy version › rejects a version that would take effect in the past (no retroactive change) | Unit | Test passes | Passed |
| UT-079 | `src/credit/domain/policy-version.spec.ts` | Next credit policy version › rejects a version that starts before an already scheduled later version | Unit | Test passes | Passed |
| UT-080 | `src/credit/domain/rules/credit-rules.spec.ts` | AccountStatusRule › passes for an ACTIVE workshop | Unit | Test passes | Passed |
| UT-081 | `src/credit/domain/rules/credit-rules.spec.ts` | AccountStatusRule › fails for a workshop that is ON_HOLD and names the status | Unit | Test passes | Passed |
| UT-082 | `src/credit/domain/rules/credit-rules.spec.ts` | AccountStatusRule › fails for a workshop that is BLOCKED and names the status | Unit | Test passes | Passed |
| UT-083 | `src/credit/domain/rules/credit-rules.spec.ts` | OverdueInvoiceRule › passes when no invoice is overdue | Unit | Test passes | Passed |
| UT-084 | `src/credit/domain/rules/credit-rules.spec.ts` | OverdueInvoiceRule › passes when the oldest overdue invoice is exactly at the policy maximum | Unit | Test passes | Passed |
| UT-085 | `src/credit/domain/rules/credit-rules.spec.ts` | OverdueInvoiceRule › fails when an invoice is overdue by more than the policy maximum | Unit | Test passes | Passed |
| UT-086 | `src/credit/domain/rules/credit-rules.spec.ts` | CreditLimitRule › passes when the order total is below the available credit | Unit | Test passes | Passed |
| UT-087 | `src/credit/domain/rules/credit-rules.spec.ts` | CreditLimitRule › passes when the order total is exactly the available credit | Unit | Test passes | Passed |
| UT-088 | `src/credit/domain/rules/credit-rules.spec.ts` | CreditLimitRule › fails when the order total exceeds the available credit by one kuruş | Unit | Test passes | Passed |
| UT-089 | `src/credit/domain/rules/credit-rules.spec.ts` | CreditLimitRule › fails when the exposure is already above the limit | Unit | Test passes | Passed |
| UT-090 | `src/credit/repositories/prisma-credit-policy.repository.spec.ts` | PrismaCreditPolicyRepository.create › turns a duplicate version (two admins saving at once) into 409 CONCURRENT_UPDATE | Unit | Test passes | Passed |
| UT-091 | `src/credit/repositories/prisma-credit-policy.repository.spec.ts` | PrismaCreditPolicyRepository.create › passes any other database error through unchanged | Unit | Test passes | Passed |
| UT-092 | `src/credit/workshop-status.service.spec.ts` | WorkshopStatusService › puts a workshop on hold under the account lock and audits the reason | Unit | Test passes | Passed |
| UT-093 | `src/credit/workshop-status.service.spec.ts` | WorkshopStatusService › refuses to set the status the workshop already has (422) | Unit | Test passes | Passed |
| UT-094 | `src/credit/workshop-status.service.spec.ts` | WorkshopStatusService › returns 404 for a workshop without a credit account | Unit | Test passes | Passed |
| UT-095 | `src/invoicing/domain/invoice-number.spec.ts` | nextInvoiceNumber › starts at INV-00001 when no invoice exists | Unit | Test passes | Passed |
| UT-096 | `src/invoicing/domain/invoice-number.spec.ts` | nextInvoiceNumber › adds one to the latest number and keeps the zero padding | Unit | Test passes | Passed |
| UT-097 | `src/invoicing/domain/invoice-number.spec.ts` | nextInvoiceNumber › refuses a number in an unknown format | Unit | Test passes | Passed |
| UT-098 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › open amount › subtracts payment allocations and return credit allocations from the amount | Unit | Test passes | Passed |
| UT-099 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › open amount › is paid by return credit alone, e.g. credit left over from a return on another invoice | Unit | Test passes | Passed |
| UT-100 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › open amount › never goes below zero, even if the allocations were too large | Unit | Test passes | Passed |
| UT-101 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › status › is OPEN when nothing is paid and the due date has not passed | Unit | Test passes | Passed |
| UT-102 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › status › is PARTIALLY_PAID after a partial payment before the due date | Unit | Test passes | Passed |
| UT-103 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › status › is PAID when the open amount is zero, even after the due date | Unit | Test passes | Passed |
| UT-104 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › status › is OVERDUE when money is still open after the due date | Unit | Test passes | Passed |
| UT-105 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › status › has zero overdue days while it is not overdue | Unit | Test passes | Passed |
| UT-106 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › due date › is the issue date plus the payment term | Unit | Test passes | Passed |
| UT-107 | `src/invoicing/domain/invoice.spec.ts` | Invoice (derived open amount and status) › due date › refuses a negative payment term | Unit | Test passes | Passed |
| UT-108 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService issuing an invoice on delivery › records the delivery with who delivered it, when, and the note | Unit | Test passes | Passed |
| UT-109 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService issuing an invoice on delivery › issues an invoice with the next number, the order lines and due date = delivery + term | Unit | Test passes | Passed |
| UT-110 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService issuing an invoice on delivery › appends a positive INVOICE ledger entry that references the invoice | Unit | Test passes | Passed |
| UT-111 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService issuing an invoice on delivery › writes an INVOICE_ISSUED audit record and returns the event to publish | Unit | Test passes | Passed |
| UT-112 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService issuing an invoice on delivery › starts numbering at INV-00001 when there is no invoice yet | Unit | Test passes | Passed |
| UT-113 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService issuing an invoice on delivery › uses the payment term it is given, so a later term change does not affect this invoice | Unit | Test passes | Passed |
| UT-114 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService reading invoices › gives a workshop only its own invoices, even if it asks for another workshop's | Unit | Test passes | Passed |
| UT-115 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService reading invoices › lets the supplier see all invoices or filter by workshop | Unit | Test passes | Passed |
| UT-116 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService reading invoices › returns the derived status and open amount and filters by status | Unit | Test passes | Passed |
| UT-117 | `src/invoicing/invoicing.service.spec.ts` | InvoicingService reading invoices › returns 403 when a workshop opens another workshop's invoice and 404 for an unknown one | Unit | Test passes | Passed |
| UT-118 | `src/ledger/domain/ledger-entry-factory.spec.ts` | LedgerEntryFactory › creates an INVOICE entry as a positive debit referencing the invoice | Unit | Test passes | Passed |
| UT-119 | `src/ledger/domain/ledger-entry-factory.spec.ts` | LedgerEntryFactory › creates a PAYMENT entry as a negative credit referencing the payment | Unit | Test passes | Passed |
| UT-120 | `src/ledger/domain/ledger-entry-factory.spec.ts` | LedgerEntryFactory › creates a RETURN_CREDIT entry as a negative credit referencing the return | Unit | Test passes | Passed |
| UT-121 | `src/ledger/domain/ledger-entry-factory.spec.ts` | LedgerEntryFactory › keeps the business date given by the caller | Unit | Test passes | Passed |
| UT-122 | `src/ledger/domain/ledger-entry-factory.spec.ts` | LedgerEntryFactory › refuses a zero amount, so the caller cannot flip the sign | Unit | Test passes | Passed |
| UT-123 | `src/ledger/domain/ledger-entry-factory.spec.ts` | LedgerEntryFactory › refuses a negative amount, so the caller cannot flip the sign | Unit | Test passes | Passed |
| UT-124 | `src/ledger/domain/ledger-entry-factory.spec.ts` | LedgerEntryFactory › reversal › creates an entry with the opposite sign that links to the original | Unit | Test passes | Passed |
| UT-125 | `src/ledger/domain/ledger-entry-factory.spec.ts` | LedgerEntryFactory › reversal › makes the original and the reversal add up to zero | Unit | Test passes | Passed |
| UT-126 | `src/ledger/domain/ledger-entry-factory.spec.ts` | LedgerEntryFactory › reversal › refuses to reverse a zero entry | Unit | Test passes | Passed |
| UT-127 | `src/ledger/domain/statement.spec.ts` | Statement › lists entries in date order with a running balance | Unit | Test passes | Passed |
| UT-128 | `src/ledger/domain/statement.spec.ts` | Statement › shows debits and credits as separate positive columns | Unit | Test passes | Passed |
| UT-129 | `src/ledger/domain/statement.spec.ts` | Statement › has a closing balance equal to the sum of all amounts (a negative balance is an advance) | Unit | Test passes | Passed |
| UT-130 | `src/ledger/domain/statement.spec.ts` | Statement › orders entries with the same timestamp by id, so the result is stable | Unit | Test passes | Passed |
| UT-131 | `src/ledger/domain/statement.spec.ts` | Statement › has a zero closing balance when there are no entries | Unit | Test passes | Passed |
| UT-132 | `src/ledger/ledger.service.spec.ts` | LedgerService statement › returns the workshop's own entries with debit, credit and running balance | Unit | Test passes | Passed |
| UT-133 | `src/ledger/ledger.service.spec.ts` | LedgerService statement › returns 403 when a workshop asks for another workshop's statement | Unit | Test passes | Passed |
| UT-134 | `src/ledger/ledger.service.spec.ts` | LedgerService statement › lets a supplier user read any workshop, but requires the workshop id | Unit | Test passes | Passed |
| UT-135 | `src/notifications/domain/invoice-reminder.spec.ts` | Invoice reminder rule › creates a DUE_SOON reminder for an open invoice due within the reminder window | Unit | Test passes | Passed |
| UT-136 | `src/notifications/domain/invoice-reminder.spec.ts` | Invoice reminder rule › includes the last day of the window and skips the day after it | Unit | Test passes | Passed |
| UT-137 | `src/notifications/domain/invoice-reminder.spec.ts` | Invoice reminder rule › says "today" for an invoice due later today | Unit | Test passes | Passed |
| UT-138 | `src/notifications/domain/invoice-reminder.spec.ts` | Invoice reminder rule › creates an OVERDUE reminder with the number of days past due | Unit | Test passes | Passed |
| UT-139 | `src/notifications/domain/invoice-reminder.spec.ts` | Invoice reminder rule › uses the open amount after partial payments and return credits | Unit | Test passes | Passed |
| UT-140 | `src/notifications/domain/invoice-reminder.spec.ts` | Invoice reminder rule › sends no reminder for an invoice paid in full by an advance | Unit | Test passes | Passed |
| UT-141 | `src/notifications/domain/invoice-reminder.spec.ts` | Invoice reminder rule › sends no reminder for a past-due invoice closed by a return credit | Unit | Test passes | Passed |
| UT-142 | `src/notifications/domain/invoice-reminder.spec.ts` | Invoice reminder rule › counts "today" in Istanbul time, not in UTC | Unit | Test passes | Passed |
| UT-143 | `src/notifications/listeners/domain-event-notification.listener.spec.ts` | DomainEventNotificationListener (Observer) › notifies the workshop when its order is approved | Unit | Test passes | Passed |
| UT-144 | `src/notifications/listeners/domain-event-notification.listener.spec.ts` | DomainEventNotificationListener (Observer) › notifies the workshop with the reason when its order is rejected | Unit | Test passes | Passed |
| UT-145 | `src/notifications/listeners/domain-event-notification.listener.spec.ts` | DomainEventNotificationListener (Observer) › notifies the workshop of a new invoice with its number, amount and due date | Unit | Test passes | Passed |
| UT-146 | `src/notifications/listeners/domain-event-notification.listener.spec.ts` | DomainEventNotificationListener (Observer) › notifies the workshop of a recorded payment | Unit | Test passes | Passed |
| UT-147 | `src/notifications/listeners/domain-event-notification.listener.spec.ts` | DomainEventNotificationListener (Observer) › tells the workshop how much of an overpayment was kept as credit | Unit | Test passes | Passed |
| UT-148 | `src/notifications/listeners/domain-event-notification.listener.spec.ts` | DomainEventNotificationListener (Observer) › notifies the workshop when its return is approved or rejected | Unit | Test passes | Passed |
| UT-149 | `src/notifications/listeners/domain-event-notification.listener.spec.ts` | DomainEventNotificationListener (Observer) › notifies the workshop of a received return with the credit and any unused part | Unit | Test passes | Passed |
| UT-150 | `src/notifications/listeners/domain-event-notification.listener.spec.ts` | DomainEventNotificationListener (Observer) › does not throw when saving the notification fails (the action is already committed) | Unit | Test passes | Passed |
| UT-151 | `src/notifications/notification.service.spec.ts` | NotificationService › lists only the logged-in user's notifications | Unit | Test passes | Passed |
| UT-152 | `src/notifications/notification.service.spec.ts` | NotificationService › marks the own notification as read | Unit | Test passes | Passed |
| UT-153 | `src/notifications/notification.service.spec.ts` | NotificationService › returns 404 for another user's notification and leaves it unread | Unit | Test passes | Passed |
| UT-154 | `src/notifications/reminder.service.spec.ts` | ReminderService › notifies the workshop about due-soon and overdue invoices only | Unit | Test passes | Passed |
| UT-155 | `src/notifications/reminder.service.spec.ts` | ReminderService › creates no duplicates when it runs twice on the same day | Unit | Test passes | Passed |
| UT-156 | `src/notifications/reminder.service.spec.ts` | ReminderService › reminds again on the next day | Unit | Test passes | Passed |
| UT-157 | `src/notifications/reminder.service.spec.ts` | ReminderService › uses the reminder window of the policy in force | Unit | Test passes | Passed |
| UT-158 | `src/notifications/reminder.service.spec.ts` | ReminderService › records who started the run in the audit log | Unit | Test passes | Passed |
| UT-159 | `src/notifications/reminder.service.spec.ts` | ReminderService › fails with a clear error when no credit policy is in force | Unit | Test passes | Passed |
| UT-160 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from PENDING_APPROVAL › approve moves the order to APPROVED | Unit | Test passes | Passed |
| UT-161 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from PENDING_APPROVAL › reject moves the order to REJECTED | Unit | Test passes | Passed |
| UT-162 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from PENDING_APPROVAL › cancel moves the order to CANCELLED | Unit | Test passes | Passed |
| UT-163 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from PENDING_APPROVAL › deliver is an illegal transition | Unit | Test passes | Passed |
| UT-164 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from APPROVED › approve is an illegal transition | Unit | Test passes | Passed |
| UT-165 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from APPROVED › reject is an illegal transition | Unit | Test passes | Passed |
| UT-166 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from APPROVED › cancel is an illegal transition | Unit | Test passes | Passed |
| UT-167 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from APPROVED › deliver moves the order to DELIVERED | Unit | Test passes | Passed |
| UT-168 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from DELIVERED › approve is an illegal transition | Unit | Test passes | Passed |
| UT-169 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from DELIVERED › reject is an illegal transition | Unit | Test passes | Passed |
| UT-170 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from DELIVERED › cancel is an illegal transition | Unit | Test passes | Passed |
| UT-171 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from DELIVERED › deliver is an illegal transition | Unit | Test passes | Passed |
| UT-172 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from REJECTED › approve is an illegal transition | Unit | Test passes | Passed |
| UT-173 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from REJECTED › reject is an illegal transition | Unit | Test passes | Passed |
| UT-174 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from REJECTED › cancel is an illegal transition | Unit | Test passes | Passed |
| UT-175 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from REJECTED › deliver is an illegal transition | Unit | Test passes | Passed |
| UT-176 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from CANCELLED › approve is an illegal transition | Unit | Test passes | Passed |
| UT-177 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from CANCELLED › reject is an illegal transition | Unit | Test passes | Passed |
| UT-178 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from CANCELLED › cancel is an illegal transition | Unit | Test passes | Passed |
| UT-179 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from CANCELLED › deliver is an illegal transition | Unit | Test passes | Passed |
| UT-180 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › rebuilds a state object with the same status from the database value | Unit | Test passes | Passed |
| UT-181 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › marks DELIVERED, REJECTED and CANCELLED as final states | Unit | Test passes | Passed |
| UT-182 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › returns a meaningful 409 error when delivering a rejected order | Unit | Test passes | Passed |
| UT-183 | `src/orders/domain/order.spec.ts` | Order › placing an order › starts as PENDING_APPROVAL with line totals and the order total in kuruş | Unit | Test passes | Passed |
| UT-184 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects an empty order | Unit | Test passes | Passed |
| UT-185 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects an inactive product | Unit | Test passes | Passed |
| UT-186 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects quantity 0 | Unit | Test passes | Passed |
| UT-187 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects quantity -1 | Unit | Test passes | Passed |
| UT-188 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects quantity 1.5 | Unit | Test passes | Passed |
| UT-189 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects the same product twice | Unit | Test passes | Passed |
| UT-190 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects an order whose total does not fit in a database money column | Unit | Test passes | Passed |
| UT-191 | `src/orders/domain/order.spec.ts` | Order › transitions › stores the decision and snapshot when approved | Unit | Test passes | Passed |
| UT-192 | `src/orders/domain/order.spec.ts` | Order › transitions › stores the reason when rejected | Unit | Test passes | Passed |
| UT-193 | `src/orders/domain/order.spec.ts` | Order › transitions › requires a rejection reason | Unit | Test passes | Passed |
| UT-194 | `src/orders/domain/order.spec.ts` | Order › transitions › can be cancelled while pending | Unit | Test passes | Passed |
| UT-195 | `src/orders/domain/order.spec.ts` | Order › transitions › cannot be cancelled after approval | Unit | Test passes | Passed |
| UT-196 | `src/orders/domain/order.spec.ts` | Order › transitions › cannot be approved twice | Unit | Test passes | Passed |
| UT-197 | `src/orders/domain/order.spec.ts` | Order › transitions › cannot deliver a rejected order and keeps its status | Unit | Test passes | Passed |
| UT-198 | `src/orders/domain/order.spec.ts` | Order › transitions › can be delivered after approval | Unit | Test passes | Passed |
| UT-199 | `src/orders/domain/order.spec.ts` | Order › transitions › refuses a delivery date in the future and stays APPROVED | Unit | Test passes | Passed |
| UT-200 | `src/orders/domain/order.spec.ts` | Order › transitions › refuses a delivery date before the approval | Unit | Test passes | Passed |
| UT-201 | `src/orders/domain/order.spec.ts` | Order › restoring from the database › rebuilds status, lines and decision | Unit | Test passes | Passed |
| UT-202 | `src/orders/order.service.spec.ts` | OrderService › placing an order › creates a pending order for the user's workshop with current prices | Unit | Test passes | Passed |
| UT-203 | `src/orders/order.service.spec.ts` | OrderService › placing an order › returns 404 for an unknown product | Unit | Test passes | Passed |
| UT-204 | `src/orders/order.service.spec.ts` | OrderService › placing an order › refuses an inactive product | Unit | Test passes | Passed |
| UT-205 | `src/orders/order.service.spec.ts` | OrderService › placing an order › does not let a supplier user place an order | Unit | Test passes | Passed |
| UT-206 | `src/orders/order.service.spec.ts` | OrderService › approval › approves when the credit check passes, stores the snapshot and publishes OrderApproved | Unit | Test passes | Passed |
| UT-207 | `src/orders/order.service.spec.ts` | OrderService › approval › rejects automatically with the failed rule as the reason | Unit | Test passes | Passed |
| UT-208 | `src/orders/order.service.spec.ts` | OrderService › approval › counts other approved orders of the workshop in the exposure | Unit | Test passes | Passed |
| UT-209 | `src/orders/order.service.spec.ts` | OrderService › approval › refuses to approve an order that is already rejected (409) | Unit | Test passes | Passed |
| UT-210 | `src/orders/order.service.spec.ts` | OrderService › approval › returns 404 for an unknown order | Unit | Test passes | Passed |
| UT-211 | `src/orders/order.service.spec.ts` | OrderService › manual rejection › rejects with the supplier's reason even if the credit check would pass | Unit | Test passes | Passed |
| UT-212 | `src/orders/order.service.spec.ts` | OrderService › cancellation › lets the workshop cancel its pending order | Unit | Test passes | Passed |
| UT-213 | `src/orders/order.service.spec.ts` | OrderService › cancellation › refuses to cancel an approved order | Unit | Test passes | Passed |
| UT-214 | `src/orders/order.service.spec.ts` | OrderService › cancellation › refuses to cancel another workshop's order (403) | Unit | Test passes | Passed |
| UT-215 | `src/orders/order.service.spec.ts` | OrderService › reading orders › gives a workshop only its own orders, even if it asks for another workshop | Unit | Test passes | Passed |
| UT-216 | `src/orders/order.service.spec.ts` | OrderService › reading orders › lets the supplier filter by status | Unit | Test passes | Passed |
| UT-217 | `src/orders/order.service.spec.ts` | OrderService › reading orders › returns 403 when a workshop opens another workshop's order | Unit | Test passes | Passed |
| UT-218 | `src/orders/order.service.spec.ts` | OrderService › delivery › marks an approved order DELIVERED and asks invoicing for the invoice | Unit | Test passes | Passed |
| UT-219 | `src/orders/order.service.spec.ts` | OrderService › delivery › applies the workshop's advance and unused return credit right after issuing the invoice, in the same transaction | Unit | Test passes | Passed |
| UT-220 | `src/orders/order.service.spec.ts` | OrderService › delivery › does not apply an advance when the delivery is refused | Unit | Test passes | Passed |
| UT-221 | `src/orders/order.service.spec.ts` | OrderService › delivery › publishes InvoiceIssued after the transaction and audits the delivery | Unit | Test passes | Passed |
| UT-222 | `src/orders/order.service.spec.ts` | OrderService › delivery › no longer counts a delivered order as approved but not delivered | Unit | Test passes | Passed |
| UT-223 | `src/orders/order.service.spec.ts` | OrderService › delivery › refuses to deliver a rejected order (409) and issues no invoice | Unit | Test passes | Passed |
| UT-224 | `src/orders/order.service.spec.ts` | OrderService › delivery › refuses to deliver a pending order or the same order twice | Unit | Test passes | Passed |
| UT-225 | `src/orders/order.service.spec.ts` | OrderService › delivery › refuses a delivery date in the future | Unit | Test passes | Passed |
| UT-226 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › pays an invoice exactly and leaves no remainder | Unit | Test passes | Passed |
| UT-227 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › pays part of an invoice when the amount is smaller than its open amount | Unit | Test passes | Passed |
| UT-228 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › starts with the oldest due date and spreads over several invoices | Unit | Test passes | Passed |
| UT-229 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › returns the overpayment as remainder (advance) after every invoice is covered | Unit | Test passes | Passed |
| UT-230 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › skips invoices that are already paid | Unit | Test passes | Passed |
| UT-231 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › breaks a due-date tie by issue date and then by invoice number | Unit | Test passes | Passed |
| UT-232 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › keeps the whole amount as remainder when there is no open invoice | Unit | Test passes | Passed |
| UT-233 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › does not reorder the array it was given | Unit | Test passes | Passed |
| UT-234 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › rejects a non-positive amount (0 kuruş) | Unit | Test passes | Passed |
| UT-235 | `src/payments/domain/fifo-allocation.strategy.spec.ts` | FifoAllocationStrategy › rejects a non-positive amount (-500 kuruş) | Unit | Test passes | Passed |
| UT-236 | `src/payments/payment.service.spec.ts` | PaymentService › recording a payment › allocates FIFO, appends a negative PAYMENT entry and locks the credit account | Unit | Test passes | Passed |
| UT-237 | `src/payments/payment.service.spec.ts` | PaymentService › recording a payment › keeps an overpayment as advance and reports it in the PaymentRecorded event | Unit | Test passes | Passed |
| UT-238 | `src/payments/payment.service.spec.ts` | PaymentService › recording a payment › runs every repository call in the same transaction | Unit | Test passes | Passed |
| UT-239 | `src/payments/payment.service.spec.ts` | PaymentService › recording a payment › refuses a payment date in the future and saves nothing | Unit | Test passes | Passed |
| UT-240 | `src/payments/payment.service.spec.ts` | PaymentService › recording a payment › returns 404 for an unknown workshop | Unit | Test passes | Passed |
| UT-241 | `src/payments/payment.service.spec.ts` | PaymentService › applying advances to a new invoice › allocates unused parts of earlier payments, oldest payment first, without a ledger entry | Unit | Test passes | Passed |
| UT-242 | `src/payments/payment.service.spec.ts` | PaymentService › applying advances to a new invoice › does nothing when the workshop has no advance | Unit | Test passes | Passed |
| UT-243 | `src/payments/payment.service.spec.ts` | PaymentService › applying advances to a new invoice › keeps the advance when there is no open invoice | Unit | Test passes | Passed |
| UT-244 | `src/payments/payment.service.spec.ts` | PaymentService › reading payments › gives a workshop user only their own payments, whatever filter they send | Unit | Test passes | Passed |
| UT-245 | `src/payments/payment.service.spec.ts` | PaymentService › reading payments › lets supplier users filter by workshop | Unit | Test passes | Passed |
| UT-246 | `src/payments/payment.service.spec.ts` | PaymentService › reading payments › forbids a workshop user from reading another workshop's payment | Unit | Test passes | Passed |
| UT-247 | `src/payments/payment.service.spec.ts` | PaymentService › reading payments › returns 404 for an unknown payment | Unit | Test passes | Passed |
| UT-248 | `src/reports/domain/credit-usage.spec.ts` | Credit usage and the near-limit flag (80%) › counts approved, not yet delivered orders in the exposure | Unit | Test passes | Passed |
| UT-249 | `src/reports/domain/credit-usage.spec.ts` | Credit usage and the near-limit flag (80%) › flags a workshop at exactly 80% of its limit | Unit | Test passes | Passed |
| UT-250 | `src/reports/domain/credit-usage.spec.ts` | Credit usage and the near-limit flag (80%) › flags a workshop over its limit and shows a negative available credit | Unit | Test passes | Passed |
| UT-251 | `src/reports/domain/credit-usage.spec.ts` | Credit usage and the near-limit flag (80%) › does not flag a workshop with an advance (negative balance) | Unit | Test passes | Passed |
| UT-252 | `src/reports/domain/credit-usage.spec.ts` | Credit usage and the near-limit flag (80%) › handles a zero limit without dividing by zero | Unit | Test passes | Passed |
| UT-253 | `src/reports/domain/receivables.spec.ts` | Receivables summary › adds up only the open amount of overdue invoices | Unit | Test passes | Passed |
| UT-254 | `src/reports/domain/receivables.spec.ts` | Receivables summary › keeps advances apart from the receivables | Unit | Test passes | Passed |
| UT-255 | `src/reports/reports.service.spec.ts` | ReportsService › shows exposure and available credit per workshop like the credit check | Unit | Test passes | Passed |
| UT-256 | `src/reports/reports.service.spec.ts` | ReportsService › builds the dashboard figures from the ledger, the invoices and the orders | Unit | Test passes | Passed |
| UT-257 | `src/returns/domain/product-return.spec.ts` | ProductReturn › request › creates a REQUESTED return priced at the invoice unit price | Unit | Test passes | Passed |
| UT-258 | `src/returns/domain/product-return.spec.ts` | ProductReturn › request › allows exactly the returnable quantity (invoiced minus already returned) | Unit | Test passes | Passed |
| UT-259 | `src/returns/domain/product-return.spec.ts` | ProductReturn › request › rejects a quantity above the returnable quantity | Unit | Test passes | Passed |
| UT-260 | `src/returns/domain/product-return.spec.ts` | ProductReturn › request › refuses a line that is not on the invoice | Unit | Test passes | Passed |
| UT-261 | `src/returns/domain/product-return.spec.ts` | ProductReturn › request › refuses no lines | Unit | Test passes | Passed |
| UT-262 | `src/returns/domain/product-return.spec.ts` | ProductReturn › request › refuses a zero quantity | Unit | Test passes | Passed |
| UT-263 | `src/returns/domain/product-return.spec.ts` | ProductReturn › request › refuses the same line twice | Unit | Test passes | Passed |
| UT-264 | `src/returns/domain/product-return.spec.ts` | ProductReturn › request › requires a reason | Unit | Test passes | Passed |
| UT-265 | `src/returns/domain/product-return.spec.ts` | ProductReturn › lifecycle › records who approved and received it, and when | Unit | Test passes | Passed |
| UT-266 | `src/returns/domain/product-return.spec.ts` | ProductReturn › lifecycle › stores the rejection reason and refuses an empty one | Unit | Test passes | Passed |
| UT-267 | `src/returns/domain/product-return.spec.ts` | ProductReturn › lifecycle › cannot be received before it is approved | Unit | Test passes | Passed |
| UT-268 | `src/returns/domain/product-return.spec.ts` | ProductReturn › lifecycle › is rebuilt from database data with its status and amounts | Unit | Test passes | Passed |
| UT-269 | `src/returns/domain/return-credit.spec.ts` | Return credit › planReturnCredit › credits the return’s own invoice first, even if another invoice is older | Unit | Test passes | Passed |
| UT-270 | `src/returns/domain/return-credit.spec.ts` | Return credit › planReturnCredit › sends the excess over the own invoice to the other open invoices, oldest due date first | Unit | Test passes | Passed |
| UT-271 | `src/returns/domain/return-credit.spec.ts` | Return credit › planReturnCredit › on a fully paid invoice, gives the whole credit to other invoices | Unit | Test passes | Passed |
| UT-272 | `src/returns/domain/return-credit.spec.ts` | Return credit › planReturnCredit › keeps everything as unused credit when no invoice is open | Unit | Test passes | Passed |
| UT-273 | `src/returns/domain/return-credit.spec.ts` | Return credit › unusedReturnCredit › is the received total minus what was already applied | Unit | Test passes | Passed |
| UT-274 | `src/returns/domain/return-credit.spec.ts` | Return credit › unusedReturnCredit › is zero for a return that was not received | Unit | Test passes | Passed |
| UT-275 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from REQUESTED › approve moves the return to APPROVED | Unit | Test passes | Passed |
| UT-276 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from REQUESTED › reject moves the return to REJECTED | Unit | Test passes | Passed |
| UT-277 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from REQUESTED › receive is an illegal transition (409) | Unit | Test passes | Passed |
| UT-278 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from APPROVED › approve is an illegal transition (409) | Unit | Test passes | Passed |
| UT-279 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from APPROVED › reject is an illegal transition (409) | Unit | Test passes | Passed |
| UT-280 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from APPROVED › receive moves the return to RECEIVED | Unit | Test passes | Passed |
| UT-281 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from REJECTED › approve is an illegal transition (409) | Unit | Test passes | Passed |
| UT-282 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from REJECTED › reject is an illegal transition (409) | Unit | Test passes | Passed |
| UT-283 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from REJECTED › receive is an illegal transition (409) | Unit | Test passes | Passed |
| UT-284 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from RECEIVED › approve is an illegal transition (409) | Unit | Test passes | Passed |
| UT-285 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from RECEIVED › reject is an illegal transition (409) | Unit | Test passes | Passed |
| UT-286 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › from RECEIVED › receive is an illegal transition (409) | Unit | Test passes | Passed |
| UT-287 | `src/returns/domain/return-state.spec.ts` | Return states (State pattern) › marks only REJECTED and RECEIVED as final | Unit | Test passes | Passed |
| UT-288 | `src/returns/return.service.spec.ts` | ReturnService › requesting a return › saves a REQUESTED return priced at the invoice price, under the account lock | Unit | Test passes | Passed |
| UT-289 | `src/returns/return.service.spec.ts` | ReturnService › requesting a return › counts pending requests, so two requests cannot return more than was invoiced | Unit | Test passes | Passed |
| UT-290 | `src/returns/return.service.spec.ts` | ReturnService › requesting a return › frees the quantity of a rejected request | Unit | Test passes | Passed |
| UT-291 | `src/returns/return.service.spec.ts` | ReturnService › requesting a return › returns 403 for another workshop's invoice and 404 for an unknown invoice | Unit | Test passes | Passed |
| UT-292 | `src/returns/return.service.spec.ts` | ReturnService › requesting a return › shows the returnable quantity per invoice line | Unit | Test passes | Passed |
| UT-293 | `src/returns/return.service.spec.ts` | ReturnService › approving and rejecting › approves a request, records who decided and publishes ReturnDecided | Unit | Test passes | Passed |
| UT-294 | `src/returns/return.service.spec.ts` | ReturnService › approving and rejecting › rejects a request with a reason | Unit | Test passes | Passed |
| UT-295 | `src/returns/return.service.spec.ts` | ReturnService › approving and rejecting › refuses an illegal transition (approving a rejected return) and saves nothing | Unit | Test passes | Passed |
| UT-296 | `src/returns/return.service.spec.ts` | ReturnService › approving and rejecting › returns 404 for an unknown return | Unit | Test passes | Passed |
| UT-297 | `src/returns/return.service.spec.ts` | ReturnService › receiving a return › appends a negative RETURN_CREDIT entry and credits its own open invoice | Unit | Test passes | Passed |
| UT-298 | `src/returns/return.service.spec.ts` | ReturnService › receiving a return › on a paid invoice, applies the credit to another open invoice and keeps the rest | Unit | Test passes | Passed |
| UT-299 | `src/returns/return.service.spec.ts` | ReturnService › receiving a return › refuses to receive a return that was not approved (409) and writes no ledger entry | Unit | Test passes | Passed |
| UT-300 | `src/returns/return.service.spec.ts` | ReturnService › applying unused return credit on delivery › spends unused credit on a new open invoice without a ledger entry | Unit | Test passes | Passed |
| UT-301 | `src/returns/return.service.spec.ts` | ReturnService › applying unused return credit on delivery › does nothing when there is no unused credit | Unit | Test passes | Passed |
| UT-302 | `src/returns/return.service.spec.ts` | ReturnService › reading returns › gives a workshop user only its own returns and 403 for another workshop | Unit | Test passes | Passed |
| UT-303 | `src/shared/domain/business-calendar.spec.ts` | Business calendar (Europe/Istanbul) › returns the Istanbul date, which is already the next day late in the UTC evening | Unit | Test passes | Passed |
| UT-304 | `src/shared/domain/business-calendar.spec.ts` | Business calendar (Europe/Istanbul) › counts whole calendar days between two dates | Unit | Test passes | Passed |
| UT-305 | `src/shared/domain/business-calendar.spec.ts` | Business calendar (Europe/Istanbul) › counts across a month and a year boundary | Unit | Test passes | Passed |
| UT-306 | `src/shared/domain/money.spec.ts` | Money › creation › creates money from an integer number of kuruş | Unit | Test passes | Passed |
| UT-307 | `src/shared/domain/money.spec.ts` | Money › creation › creates money from lira and kuruş | Unit | Test passes | Passed |
| UT-308 | `src/shared/domain/money.spec.ts` | Money › creation › rejects a fractional kuruş value | Unit | Test passes | Passed |
| UT-309 | `src/shared/domain/money.spec.ts` | Money › creation › rejects NaN and Infinity | Unit | Test passes | Passed |
| UT-310 | `src/shared/domain/money.spec.ts` | Money › creation › rejects kuruş outside 0-99 in fromLira | Unit | Test passes | Passed |
| UT-311 | `src/shared/domain/money.spec.ts` | Money › arithmetic › adds and subtracts without floating point errors | Unit | Test passes | Passed |
| UT-312 | `src/shared/domain/money.spec.ts` | Money › arithmetic › multiplies by an integer quantity | Unit | Test passes | Passed |
| UT-313 | `src/shared/domain/money.spec.ts` | Money › arithmetic › rejects multiplying by a fractional quantity | Unit | Test passes | Passed |
| UT-314 | `src/shared/domain/money.spec.ts` | Money › arithmetic › negates and takes the absolute value | Unit | Test passes | Passed |
| UT-315 | `src/shared/domain/money.spec.ts` | Money › arithmetic › sums a list of amounts and returns zero for an empty list | Unit | Test passes | Passed |
| UT-316 | `src/shared/domain/money.spec.ts` | Money › arithmetic › returns the smaller of two amounts | Unit | Test passes | Passed |
| UT-317 | `src/shared/domain/money.spec.ts` | Money › immutability › does not change the original object when doing arithmetic | Unit | Test passes | Passed |
| UT-318 | `src/shared/domain/money.spec.ts` | Money › immutability › treats negative zero as zero | Unit | Test passes | Passed |
| UT-319 | `src/shared/domain/money.spec.ts` | Money › comparison › compares amounts | Unit | Test passes | Passed |
| UT-320 | `src/shared/domain/money.spec.ts` | Money › comparison › reports the sign | Unit | Test passes | Passed |
| UT-321 | `src/shared/domain/money.spec.ts` | Money › storable range › accepts amounts up to the 32-bit database column limit, in either sign | Unit | Test passes | Passed |
| UT-322 | `src/shared/domain/money.spec.ts` | Money › storable range › flags an amount one kuruş above the limit as not storable | Unit | Test passes | Passed |
| UT-323 | `src/shared/domain/money.spec.ts` | Money › formatting › formats as lira with two decimals | Unit | Test passes | Passed |
| UT-324 | `src/shared/domain/money.spec.ts` | Money › formatting › formats for display in Turkish style with thousands dots and a decimal comma | Unit | Test passes | Passed |
| UT-325 | `src/shared/domain/money.spec.ts` | Money › formatting › formats the same text as Intl tr-TR currency, which the web UI uses | Unit | Test passes | Passed |
| UT-326 | `src/shared/domain/money.spec.ts` | Money › formatting › serialises to JSON as integer kuruş | Unit | Test passes | Passed |
| UT-327 | `src/shared/events/domain-events.spec.ts` | Domain events › uses a unique name for every event | Unit | Test passes | Passed |
| UT-328 | `src/shared/events/domain-events.spec.ts` | Domain events › carries the actor, workshop and time of the event | Unit | Test passes | Passed |
| UT-329 | `src/shared/events/domain-events.spec.ts` | Domain events › creates every event type with its specific data | Unit | Test passes | Passed |
| UT-330 | `src/users/user-management.service.spec.ts` | UserManagementService › opening a workshop › creates the workshop, its account and its login in one transaction | Unit | Test passes | Passed |
| UT-331 | `src/users/user-management.service.spec.ts` | UserManagementService › opening a workshop › takes the payment term from the policy in force (its default for new accounts) | Unit | Test passes | Passed |
| UT-332 | `src/users/user-management.service.spec.ts` | UserManagementService › opening a workshop › refuses a tax number that is already used (409) and creates nothing | Unit | Test passes | Passed |
| UT-333 | `src/users/user-management.service.spec.ts` | UserManagementService › opening a workshop › refuses an email that is already used (409) and creates nothing | Unit | Test passes | Passed |
| UT-334 | `src/users/user-management.service.spec.ts` | UserManagementService › opening a workshop › refuses to open an account when no credit policy is in force | Unit | Test passes | Passed |
| UT-335 | `src/users/user-management.service.spec.ts` | UserManagementService › adding a staff user › creates a SUPPLIER_STAFF user with a hashed password and audits it | Unit | Test passes | Passed |
| UT-336 | `src/users/user-management.service.spec.ts` | UserManagementService › adding a staff user › refuses an email that is already used (409) | Unit | Test passes | Passed |
| UT-337 | `test/test-env.spec.ts` | Integration test database guard › accepts a DATABASE_URL that points to ajil_test | Unit | Test passes | Passed |
| UT-338 | `test/test-env.spec.ts` | Integration test database guard › refuses the development database so it is never reset by tests | Unit | Test passes | Passed |
| UT-339 | `test/test-env.spec.ts` | Integration test database guard › refuses an empty DATABASE_URL | Unit | Test passes | Passed |

## Test cases: integration tests

| ID | Test file | Description | Type | Expected result | Actual result |
|----|-----------|-------------|------|-----------------|---------------|
| IT-001 | `test/auth.e2e-spec.ts` | Authentication (integration) › logs in with valid credentials and sets an httpOnly cookie | Integration | Test passes | Passed |
| IT-002 | `test/auth.e2e-spec.ts` | Authentication (integration) › rejects a wrong password with 401 and the standard error format | Integration | Test passes | Passed |
| IT-003 | `test/auth.e2e-spec.ts` | Authentication (integration) › returns the current user from /auth/me when logged in | Integration | Test passes | Passed |
| IT-004 | `test/auth.e2e-spec.ts` | Authentication (integration) › returns 401 from /auth/me without a cookie | Integration | Test passes | Passed |
| IT-005 | `test/auth.e2e-spec.ts` | Authentication (integration) › clears the cookie on logout | Integration | Test passes | Passed |
| IT-006 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › browsing › returns 401 without a login | Integration | Test passes | Passed |
| IT-007 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › browsing › searches by text across name, SKU, brand and compatibility | Integration | Test passes | Passed |
| IT-008 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › browsing › filters by brand | Integration | Test passes | Passed |
| IT-009 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › browsing › hides discontinued products from workshops but shows them to the supplier | Integration | Test passes | Passed |
| IT-010 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › browsing › returns 400 for a malformed product id | Integration | Test passes | Passed |
| IT-011 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › product management › lets supplier staff create a product with a price in kuruş | Integration | Test passes | Passed |
| IT-012 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › product management › returns 403 when a workshop tries to create a product | Integration | Test passes | Passed |
| IT-013 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › product management › returns 400 for a negative price | Integration | Test passes | Passed |
| IT-014 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › product management › returns 400 for a fractional price | Integration | Test passes | Passed |
| IT-015 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › product management › returns 400 for a missing name | Integration | Test passes | Passed |
| IT-016 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › product management › returns 400 for an unknown field | Integration | Test passes | Passed |
| IT-017 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › product management › returns 409 for a duplicate SKU | Integration | Test passes | Passed |
| IT-018 | `test/catalog.e2e-spec.ts` | Catalogue (integration) › product management › changes the price and deactivates a product | Integration | Test passes | Passed |
| IT-019 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit policy versions › lists the versions with the one in force marked | Integration | Test passes | Passed |
| IT-020 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit policy versions › saves a change as a new version and leaves the old version untouched | Integration | Test passes | Passed |
| IT-021 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit policy versions › rejects a version that would take effect in the past | Integration | Test passes | Passed |
| IT-022 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit policy versions › rejects a version that starts before the latest scheduled version | Integration | Test passes | Passed |
| IT-023 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit policy versions › returns 400 for a negative or missing value | Integration | Test passes | Passed |
| IT-024 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit policy versions › returns 403 when supplier staff tries to add a version | Integration | Test passes | Passed |
| IT-025 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › workshop status › puts a workshop ON_HOLD with a reason, so AccountStatusRule rejects its next order | Integration | Test passes | Passed |
| IT-026 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › workshop status › rejects setting the status the workshop already has (422) | Integration | Test passes | Passed |
| IT-027 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › workshop status › returns 400 for an unknown status or a missing reason | Integration | Test passes | Passed |
| IT-028 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › workshop status › returns 403 when supplier staff or a workshop user tries to change the status | Integration | Test passes | Passed |
| IT-029 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit limit changes › changes the limit and records the old value, the reason and who changed it | Integration | Test passes | Passed |
| IT-030 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit limit changes › does not change existing invoices; the new limit applies to later credit checks | Integration | Test passes | Passed |
| IT-031 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit limit changes › rejects a change that keeps both the limit and the payment term | Integration | Test passes | Passed |
| IT-032 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit limit changes › changes the payment term with a reason and keeps the old and new term in the history | Integration | Test passes | Passed |
| IT-033 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit limit changes › returns 400 for a payment term outside 0–365 days | Integration | Test passes | Passed |
| IT-034 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit limit changes › returns 400 for a negative limit or a missing reason | Integration | Test passes | Passed |
| IT-035 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit limit changes › returns 404 for a workshop without a credit account | Integration | Test passes | Passed |
| IT-036 | `test/credit.e2e-spec.ts` | Credit policy and limits (integration) › credit limit changes › returns 403 for staff changing a limit and for a workshop reading the history | Integration | Test passes | Passed |
| IT-037 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › recording a delivery › issues an invoice with due date = delivery date + payment term and the order lines | Integration | Test passes | Passed |
| IT-038 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › recording a delivery › appends a positive INVOICE ledger entry and leaves the exposure unchanged | Integration | Test passes | Passed |
| IT-039 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › recording a delivery › records who delivered and issued it in the audit log and notifies the workshop | Integration | Test passes | Passed |
| IT-040 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › recording a delivery › gives consecutive invoice numbers | Integration | Test passes | Passed |
| IT-041 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › recording a delivery › notifies the workshop when its order is approved (Observer) | Integration | Test passes | Passed |
| IT-042 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › delivery errors › returns 409 when delivering a rejected order and issues no invoice | Integration | Test passes | Passed |
| IT-043 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › delivery errors › returns 409 when delivering a pending order | Integration | Test passes | Passed |
| IT-044 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › delivery errors › returns 409 when the same order is delivered twice and keeps a single invoice | Integration | Test passes | Passed |
| IT-045 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › delivery errors › returns 422 for a delivery date in the future or before the approval | Integration | Test passes | Passed |
| IT-046 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › delivery errors › returns 400 for a note longer than 500 characters | Integration | Test passes | Passed |
| IT-047 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › delivery errors › returns 400 for an invalid date | Integration | Test passes | Passed |
| IT-048 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › delivery errors › returns 400 for an unknown field | Integration | Test passes | Passed |
| IT-049 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › delivery errors › returns 403 when a workshop tries to record a delivery | Integration | Test passes | Passed |
| IT-050 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › delivery errors › returns 401 for a delivery without a login | Integration | Test passes | Passed |
| IT-051 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › invoices › shows a new invoice as OPEN with the full amount still open | Integration | Test passes | Passed |
| IT-052 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › invoices › shows a partially paid invoice with its open amount (seed data) | Integration | Test passes | Passed |
| IT-053 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › invoices › lists only the workshop's own invoices, even when it asks for another workshop | Integration | Test passes | Passed |
| IT-054 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › invoices › filters invoices by derived status | Integration | Test passes | Passed |
| IT-055 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › invoices › returns 403 when a workshop opens another workshop's invoice | Integration | Test passes | Passed |
| IT-056 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › invoices › returns 400 for an unknown status filter and 401 without a login | Integration | Test passes | Passed |
| IT-057 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › invoices › does not change the due date of existing invoices when the payment term changes | Integration | Test passes | Passed |
| IT-058 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › account statement › lists the ledger with a running balance that ends at the ledger balance | Integration | Test passes | Passed |
| IT-059 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › account statement › shows payments and return credits as credits (seed data) | Integration | Test passes | Passed |
| IT-060 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › account statement › returns 403 when a workshop asks for another workshop's statement | Integration | Test passes | Passed |
| IT-061 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › account statement › lets staff read any statement but requires a workshop id | Integration | Test passes | Passed |
| IT-062 | `test/invoicing.e2e-spec.ts` | Delivery, invoicing and ledger (integration) › account statement › returns 401 for the statement without a login | Integration | Test passes | Passed |
| IT-063 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › allows inserting a new ledger entry | Integration | Test passes | Passed |
| IT-064 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › rejects UPDATE on a ledger entry at the database level | Integration | Test passes | Passed |
| IT-065 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › rejects DELETE on a ledger entry at the database level | Integration | Test passes | Passed |
| IT-066 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › rejects updates made through the Prisma client as well | Integration | Test passes | Passed |
| IT-067 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › keeps the entry unchanged after the rejected attempts | Integration | Test passes | Passed |
| IT-068 | `test/login-rate-limit.e2e-spec.ts` | Login rate limiting (integration) › returns 429 with a plain message after 5 login attempts within a minute | Integration | Test passes | Passed |
| IT-069 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › running the reminder job › lets an admin run the job and reports what it did | Integration | Test passes | Passed |
| IT-070 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › running the reminder job › sends a due-soon reminder and an overdue reminder to the workshop user | Integration | Test passes | Passed |
| IT-071 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › running the reminder job › sends no reminder for an invoice paid by an advance | Integration | Test passes | Passed |
| IT-072 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › running the reminder job › creates no duplicate reminders when the job runs again on the same day | Integration | Test passes | Passed |
| IT-073 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › running the reminder job › stores a per-user dedup key with the Istanbul date | Integration | Test passes | Passed |
| IT-074 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › running the reminder job › records the manual run with the admin as actor in the audit log | Integration | Test passes | Passed |
| IT-075 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › running the reminder job › returns 403 when supplier staff or a workshop user tries to run the job | Integration | Test passes | Passed |
| IT-076 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › running the reminder job › returns 401 when the job is started without logging in | Integration | Test passes | Passed |
| IT-077 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › reading notifications › never shows a workshop another workshop's notifications | Integration | Test passes | Passed |
| IT-078 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › reading notifications › marks the own notification as read | Integration | Test passes | Passed |
| IT-079 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › reading notifications › returns 404 when marking another user's notification and leaves it unread | Integration | Test passes | Passed |
| IT-080 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › reading notifications › returns 400 for an id that is not a UUID | Integration | Test passes | Passed |
| IT-081 | `test/notifications.e2e-spec.ts` | Notifications and reminders (integration) › reading notifications › returns 401 without logging in | Integration | Test passes | Passed |
| IT-082 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › creates a pending order with prices taken from the catalogue | Integration | Test passes | Passed |
| IT-083 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 400 for a negative quantity | Integration | Test passes | Passed |
| IT-084 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 400 for a missing quantity | Integration | Test passes | Passed |
| IT-085 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 400 for an empty order | Integration | Test passes | Passed |
| IT-086 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 400 for a missing lines field | Integration | Test passes | Passed |
| IT-087 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 422 for an order total too large to store, instead of a database error | Integration | Test passes | Passed |
| IT-088 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 422 for a discontinued product | Integration | Test passes | Passed |
| IT-089 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 403 when supplier staff try to place an order | Integration | Test passes | Passed |
| IT-090 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › shows the workshop its available credit before ordering | Integration | Test passes | Passed |
| IT-091 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › approves when the limit is sufficient and stores an explainable snapshot | Integration | Test passes | Passed |
| IT-092 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › rejects an order above the available credit with an explained reason | Integration | Test passes | Passed |
| IT-093 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › rejects a workshop that has a seriously overdue invoice | Integration | Test passes | Passed |
| IT-094 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › does not let two simultaneous approvals jointly exceed the limit | Integration | Test passes | Passed |
| IT-095 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › lets staff reject an order manually with a reason | Integration | Test passes | Passed |
| IT-096 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › returns 400 for a manual rejection without a reason | Integration | Test passes | Passed |
| IT-097 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › returns 409 when approving an order that was already rejected | Integration | Test passes | Passed |
| IT-098 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › returns 403 when a workshop tries to approve an order | Integration | Test passes | Passed |
| IT-099 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › shows staff a rule-by-rule credit check for a pending order without deciding | Integration | Test passes | Passed |
| IT-100 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › lets the workshop cancel its own pending order | Integration | Test passes | Passed |
| IT-101 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › returns 409 when cancelling an approved order | Integration | Test passes | Passed |
| IT-102 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › returns 403 when a workshop opens or cancels another workshop's order | Integration | Test passes | Passed |
| IT-103 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › lists only the workshop's own orders | Integration | Test passes | Passed |
| IT-104 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › lets the supplier list pending orders of all workshops | Integration | Test passes | Passed |
| IT-105 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › returns 401 for orders without a login | Integration | Test passes | Passed |
| IT-106 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › returns 404 for an order that does not exist | Integration | Test passes | Passed |
| IT-107 | `test/payments.e2e-spec.ts` | Payments (integration) › recording payments, FIFO allocation and advances › marks an invoice PARTIALLY_PAID after a partial payment and lowers the balance | Integration | Test passes | Passed |
| IT-108 | `test/payments.e2e-spec.ts` | Payments (integration) › recording payments, FIFO allocation and advances › appends a negative PAYMENT ledger entry, an audit record and a workshop notification | Integration | Test passes | Passed |
| IT-109 | `test/payments.e2e-spec.ts` | Payments (integration) › recording payments, FIFO allocation and advances › pays the invoice with the oldest due date first and continues with the next (FIFO) | Integration | Test passes | Passed |
| IT-110 | `test/payments.e2e-spec.ts` | Payments (integration) › recording payments, FIFO allocation and advances › keeps an overpayment as workshop credit (advance): the balance becomes negative | Integration | Test passes | Passed |
| IT-111 | `test/payments.e2e-spec.ts` | Payments (integration) › recording payments, FIFO allocation and advances › applies the advance to the next invoice when it is delivered, without a new ledger entry | Integration | Test passes | Passed |
| IT-112 | `test/payments.e2e-spec.ts` | Payments (integration) › recording payments, FIFO allocation and advances › never allocates more than an invoice amount when two payments arrive at the same time | Integration | Test passes | Passed |
| IT-113 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 400 for a negative amount | Integration | Test passes | Passed |
| IT-114 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 400 for a zero amount | Integration | Test passes | Passed |
| IT-115 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 400 for a fractional amount of kuruş | Integration | Test passes | Passed |
| IT-116 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 400 for an amount sent as text | Integration | Test passes | Passed |
| IT-117 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 400 for an unknown method | Integration | Test passes | Passed |
| IT-118 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 400 for a workshop id that is not a UUID | Integration | Test passes | Passed |
| IT-119 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 400 for an unexpected field | Integration | Test passes | Passed |
| IT-120 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 400 when a required field is missing | Integration | Test passes | Passed |
| IT-121 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 422 for a payment date in the future and records nothing | Integration | Test passes | Passed |
| IT-122 | `test/payments.e2e-spec.ts` | Payments (integration) › validation › returns 404 for a workshop that does not exist | Integration | Test passes | Passed |
| IT-123 | `test/payments.e2e-spec.ts` | Payments (integration) › authorization › returns 401 without a login | Integration | Test passes | Passed |
| IT-124 | `test/payments.e2e-spec.ts` | Payments (integration) › authorization › returns 403 when a workshop user tries to record a payment | Integration | Test passes | Passed |
| IT-125 | `test/payments.e2e-spec.ts` | Payments (integration) › authorization › returns 403 when a workshop user opens another workshop's payment | Integration | Test passes | Passed |
| IT-126 | `test/payments.e2e-spec.ts` | Payments (integration) › authorization › lists only the workshop user's own payments, even when another workshop is requested | Integration | Test passes | Passed |
| IT-127 | `test/payments.e2e-spec.ts` | Payments (integration) › authorization › lets only supplier users read the workshop list of the payment form | Integration | Test passes | Passed |
| IT-128 | `test/reports.e2e-spec.ts` | Dashboard and credit accounts (integration) › shows the same overdue amount as the open amounts of the overdue invoices | Integration | Test passes | Passed |
| IT-129 | `test/reports.e2e-spec.ts` | Dashboard and credit accounts (integration) › counts the orders waiting for approval | Integration | Test passes | Passed |
| IT-130 | `test/reports.e2e-spec.ts` | Dashboard and credit accounts (integration) › derives each balance from the ledger and exposure like the credit check | Integration | Test passes | Passed |
| IT-131 | `test/reports.e2e-spec.ts` | Dashboard and credit accounts (integration) › lists the seeded workshop close to its limit among the workshops near their limit | Integration | Test passes | Passed |
| IT-132 | `test/reports.e2e-spec.ts` | Dashboard and credit accounts (integration) › returns 403 to a workshop user and 401 without logging in | Integration | Test passes | Passed |
| IT-133 | `test/returns.e2e-spec.ts` | Returns (integration) › partial return on an open invoice and quantity checks › lowers the open amount and the balance by the returned parts (partial return) | Integration | Test passes | Passed |
| IT-134 | `test/returns.e2e-spec.ts` | Returns (integration) › partial return on an open invoice and quantity checks › shows the returnable quantity per invoice line | Integration | Test passes | Passed |
| IT-135 | `test/returns.e2e-spec.ts` | Returns (integration) › partial return on an open invoice and quantity checks › rejects a return exceeding the invoiced quantity (422) and records nothing | Integration | Test passes | Passed |
| IT-136 | `test/returns.e2e-spec.ts` | Returns (integration) › partial return on an open invoice and quantity checks › counts a pending request, so a second request cannot exceed the invoiced quantity | Integration | Test passes | Passed |
| IT-137 | `test/returns.e2e-spec.ts` | Returns (integration) › partial return on an open invoice and quantity checks › lets only one of two simultaneous requests take the last unit (concurrency) | Integration | Test passes | Passed |
| IT-138 | `test/returns.e2e-spec.ts` | Returns (integration) › partial return on an open invoice and quantity checks › frees the quantity of a rejected request | Integration | Test passes | Passed |
| IT-139 | `test/returns.e2e-spec.ts` | Returns (integration) › illegal transitions › refuses to receive a return that was not approved (409) and writes no ledger entry | Integration | Test passes | Passed |
| IT-140 | `test/returns.e2e-spec.ts` | Returns (integration) › illegal transitions › refuses to approve a rejected return (409) | Integration | Test passes | Passed |
| IT-141 | `test/returns.e2e-spec.ts` | Returns (integration) › return on a paid invoice: the credit pays later invoices (D-33) › rejects an order while an invoice is seriously overdue (baseline) | Integration | Test passes | Passed |
| IT-142 | `test/returns.e2e-spec.ts` | Returns (integration) › return on a paid invoice: the credit pays later invoices (D-33) › applies the credit to the overdue invoice in the same receipt and keeps the rest | Integration | Test passes | Passed |
| IT-143 | `test/returns.e2e-spec.ts` | Returns (integration) › return on a paid invoice: the credit pays later invoices (D-33) › no longer holds the workshop: the next approval passes OverdueInvoiceRule | Integration | Test passes | Passed |
| IT-144 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 400 for a negative quantity | Integration | Test passes | Passed |
| IT-145 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 400 for a zero quantity | Integration | Test passes | Passed |
| IT-146 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 400 for a missing reason | Integration | Test passes | Passed |
| IT-147 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 400 for an unknown field | Integration | Test passes | Passed |
| IT-148 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 401 without a login | Integration | Test passes | Passed |
| IT-149 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 403 when a workshop opens another workshop's return or invoice | Integration | Test passes | Passed |
| IT-150 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 403 when a workshop requests a return on another workshop's invoice | Integration | Test passes | Passed |
| IT-151 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 403 when a workshop user tries to approve or receive a return | Integration | Test passes | Passed |
| IT-152 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 403 when a supplier user tries to request a return | Integration | Test passes | Passed |
| IT-153 | `test/returns.e2e-spec.ts` | Returns (integration) › validation and access control › returns 404 for an unknown return | Integration | Test passes | Passed |
| IT-154 | `test/security.e2e-spec.ts` | Security and validation (integration) › authentication › returns 401 for a protected endpoint without a cookie | Integration | Test passes | Passed |
| IT-155 | `test/security.e2e-spec.ts` | Security and validation (integration) › authentication › returns 401 for a forged or invalid token | Integration | Test passes | Passed |
| IT-156 | `test/security.e2e-spec.ts` | Security and validation (integration) › role-based authorization › allows a workshop user to call a workshop endpoint | Integration | Test passes | Passed |
| IT-157 | `test/security.e2e-spec.ts` | Security and validation (integration) › role-based authorization › returns 403 when a workshop user calls a supplier-only endpoint | Integration | Test passes | Passed |
| IT-158 | `test/security.e2e-spec.ts` | Security and validation (integration) › role-based authorization › allows supplier staff to call a supplier-only endpoint | Integration | Test passes | Passed |
| IT-159 | `test/security.e2e-spec.ts` | Security and validation (integration) › security headers and error details › sends the helmet security headers and hides the framework name | Integration | Test passes | Passed |
| IT-160 | `test/security.e2e-spec.ts` | Security and validation (integration) › security headers and error details › sets the login cookie as httpOnly and SameSite=Lax | Integration | Test passes | Passed |
| IT-161 | `test/security.e2e-spec.ts` | Security and validation (integration) › security headers and error details › answers an unknown route with the standard error format only | Integration | Test passes | Passed |
| IT-162 | `test/security.e2e-spec.ts` | Security and validation (integration) › input validation › returns 400 when a required field is missing | Integration | Test passes | Passed |
| IT-163 | `test/security.e2e-spec.ts` | Security and validation (integration) › input validation › returns 400 for an invalid email format | Integration | Test passes | Passed |
| IT-164 | `test/security.e2e-spec.ts` | Security and validation (integration) › input validation › returns 400 when unknown fields are sent (forbidNonWhitelisted) | Integration | Test passes | Passed |
| IT-165 | `test/users.e2e-spec.ts` | User management (integration) › opening a workshop › creates the workshop, its credit account and its login user together | Integration | Test passes | Passed |
| IT-166 | `test/users.e2e-spec.ts` | User management (integration) › opening a workshop › lets the new workshop user log in and see its available credit | Integration | Test passes | Passed |
| IT-167 | `test/users.e2e-spec.ts` | User management (integration) › opening a workshop › returns 409 for a tax number that is already used and creates nothing | Integration | Test passes | Passed |
| IT-168 | `test/users.e2e-spec.ts` | User management (integration) › opening a workshop › returns 409 for an email that is already used and creates no workshop | Integration | Test passes | Passed |
| IT-169 | `test/users.e2e-spec.ts` | User management (integration) › opening a workshop › returns 400 for a short password | Integration | Test passes | Passed |
| IT-170 | `test/users.e2e-spec.ts` | User management (integration) › opening a workshop › returns 400 for a tax number that is not 10 or 11 digits | Integration | Test passes | Passed |
| IT-171 | `test/users.e2e-spec.ts` | User management (integration) › opening a workshop › returns 400 for a negative credit limit | Integration | Test passes | Passed |
| IT-172 | `test/users.e2e-spec.ts` | User management (integration) › opening a workshop › returns 400 for an invalid email | Integration | Test passes | Passed |
| IT-173 | `test/users.e2e-spec.ts` | User management (integration) › opening a workshop › returns 400 for an unexpected field | Integration | Test passes | Passed |
| IT-174 | `test/users.e2e-spec.ts` | User management (integration) › staff users and the user list › adds a staff user, who appears in the list without a password hash | Integration | Test passes | Passed |
| IT-175 | `test/users.e2e-spec.ts` | User management (integration) › staff users and the user list › returns 409 for a staff email that is already used | Integration | Test passes | Passed |
| IT-176 | `test/users.e2e-spec.ts` | User management (integration) › authorization › returns 403 when supplier staff or a workshop user manages users | Integration | Test passes | Passed |
| IT-177 | `test/users.e2e-spec.ts` | User management (integration) › authorization › returns 401 without a login | Integration | Test passes | Passed |

## Test cases: web unit tests

| ID | Test file | Description | Type | Expected result | Actual result |
|----|-----------|-------------|------|-----------------|---------------|
| WT-001 | `src/api/client.test.ts` | api client › sends the auth cookie and a JSON body to the /api prefix | Unit (web) | Test passes | Passed |
| WT-002 | `src/api/client.test.ts` | api client › turns the backend's { error: { code, message } } into an ApiError | Unit (web) | Test passes | Passed |
| WT-003 | `src/api/client.test.ts` | api client › uses a generic message when the error response is not JSON | Unit (web) | Test passes | Passed |
| WT-004 | `src/api/client.test.ts` | api client › returns nothing for 204 No Content | Unit (web) | Test passes | Passed |
| WT-005 | `src/api/money.test.ts` | parseLiraToKurus › reads "10.000" as ten thousand lira (dot groups thousands) | Unit (web) | Test passes | Passed |
| WT-006 | `src/api/money.test.ts` | parseLiraToKurus › reads "10.000,50" with a thousands dot and a decimal comma | Unit (web) | Test passes | Passed |
| WT-007 | `src/api/money.test.ts` | parseLiraToKurus › reads "10000" without separators | Unit (web) | Test passes | Passed |
| WT-008 | `src/api/money.test.ts` | parseLiraToKurus › reads "10000,50" with a decimal comma | Unit (web) | Test passes | Passed |
| WT-009 | `src/api/money.test.ts` | parseLiraToKurus › reads several thousands groups such as "1.250.000,5" | Unit (web) | Test passes | Passed |
| WT-010 | `src/api/money.test.ts` | parseLiraToKurus › still reads a dot followed by one or two digits as the decimal point | Unit (web) | Test passes | Passed |
| WT-011 | `src/api/money.test.ts` | parseLiraToKurus › ignores surrounding spaces | Unit (web) | Test passes | Passed |
| WT-012 | `src/api/money.test.ts` | parseLiraToKurus › rejects zero and negative amounts | Unit (web) | Test passes | Passed |
| WT-013 | `src/api/money.test.ts` | parseLiraToKurus › rejects more than two decimals | Unit (web) | Test passes | Passed |
| WT-014 | `src/api/money.test.ts` | parseLiraToKurus › rejects badly grouped thousands | Unit (web) | Test passes | Passed |
| WT-015 | `src/api/money.test.ts` | parseLiraToKurus › rejects the English format and other text | Unit (web) | Test passes | Passed |
| WT-016 | `src/api/money.test.ts` | parseLiraToKurus › rejects amounts above 999.999.999 lira | Unit (web) | Test passes | Passed |
| WT-017 | `src/api/money.test.ts` | formatMoney › shows integer kuruş as Turkish lira with thousands dots and a decimal comma | Unit (web) | Test passes | Passed |
| WT-018 | `src/api/money.test.ts` | formatMoney › keeps the minus sign of a credit balance (advance) | Unit (web) | Test passes | Passed |
| WT-019 | `src/api/money.test.ts` | kurusToLiraText › turns kuruş into an editable amount that parseLiraToKurus reads back | Unit (web) | Test passes | Passed |
| WT-020 | `src/api/money.test.ts` | kurusToLiraText › writes whole lira with two zero decimals | Unit (web) | Test passes | Passed |
| WT-021 | `src/format/date.test.ts` | formatDate › shows a date as DD.MM.YYYY | Unit (web) | Test passes | Passed |
| WT-022 | `src/format/date.test.ts` | formatDate › pads single-digit days and months with a zero | Unit (web) | Test passes | Passed |
| WT-023 | `src/format/date.test.ts` | formatDate › accepts an ISO string from the API | Unit (web) | Test passes | Passed |
| WT-024 | `src/format/date.test.ts` | formatDate › reads a plain YYYY-MM-DD date as that calendar day in any time zone | Unit (web) | Test passes | Passed |
| WT-025 | `src/format/date.test.ts` | formatDate › returns "-" for an invalid date string | Unit (web) | Test passes | Passed |
| WT-026 | `src/format/date.test.ts` | formatDate › returns "-" for an empty value | Unit (web) | Test passes | Passed |
| WT-027 | `src/format/date.test.ts` | formatDateTime › shows a date-time as DD.MM.YYYY HH:mm | Unit (web) | Test passes | Passed |
| WT-028 | `src/format/date.test.ts` | formatDateTime › pads hours and minutes with a zero | Unit (web) | Test passes | Passed |
| WT-029 | `src/format/date.test.ts` | formatDateTime › uses the 24-hour clock and shows midnight as 00:00 | Unit (web) | Test passes | Passed |
| WT-030 | `src/format/date.test.ts` | formatDateTime › accepts an ISO string from the API | Unit (web) | Test passes | Passed |
| WT-031 | `src/format/date.test.ts` | formatDateTime › returns "-" for an invalid or empty value | Unit (web) | Test passes | Passed |
| WT-032 | `src/navigation.test.ts` | homePathFor (target of the 404 page link) › sends a workshop user to the catalogue | Unit (web) | Test passes | Passed |
| WT-033 | `src/navigation.test.ts` | homePathFor (target of the 404 page link) › sends supplier staff and admins to the dashboard | Unit (web) | Test passes | Passed |
| WT-034 | `src/navigation.test.ts` | NAV_ITEMS badges › puts the unread badge only on the Notifications entry | Unit (web) | Test passes | Passed |
| WT-035 | `src/navigation.test.ts` | NAV_ITEMS badges › shows the Notifications entry, and so its badge, only to workshop users | Unit (web) | Test passes | Passed |
| WT-036 | `src/pages/invoicing/invoicePrint.test.ts` | invoiceHeaderFields › lists number, issue date, due date, workshop and status in print order | Unit (web) | Test passes | Passed |
| WT-037 | `src/pages/invoicing/invoicePrint.test.ts` | invoiceHeaderFields › shows the dates as DD.MM.YYYY and keeps Turkish characters in the workshop name | Unit (web) | Test passes | Passed |
| WT-038 | `src/pages/invoicing/invoicePrint.test.ts` | invoiceSummaryRows › shows total, paid, return credit and open amount of a partially paid invoice | Unit (web) | Test passes | Passed |
| WT-039 | `src/pages/invoicing/invoicePrint.test.ts` | invoiceSummaryRows › shows a zero open amount for a paid invoice | Unit (web) | Test passes | Passed |
| WT-040 | `src/pages/invoicing/invoicePrint.test.ts` | invoiceStatusText › names each derived status in plain words | Unit (web) | Test passes | Passed |
| WT-041 | `src/pages/invoicing/invoicePrint.test.ts` | invoiceStatusText › includes the overdue days, with "day" for exactly one | Unit (web) | Test passes | Passed |
| WT-042 | `src/pages/ledger/statementCsv.test.ts` | kurusToCsvAmount › writes kuruş as lira with a decimal comma and no thousands dots | Unit (web) | Test passes | Passed |
| WT-043 | `src/pages/ledger/statementCsv.test.ts` | kurusToCsvAmount › writes a negative amount with one leading minus sign | Unit (web) | Test passes | Passed |
| WT-044 | `src/pages/ledger/statementCsv.test.ts` | buildStatementCsv › starts with a UTF-8 BOM so Excel reads Turkish characters correctly | Unit (web) | Test passes | Passed |
| WT-045 | `src/pages/ledger/statementCsv.test.ts` | buildStatementCsv › writes the header in the order date, description, debit, credit, balance | Unit (web) | Test passes | Passed |
| WT-046 | `src/pages/ledger/statementCsv.test.ts` | buildStatementCsv › writes each entry with a DD.MM.YYYY date and a blank debit or credit for zero | Unit (web) | Test passes | Passed |
| WT-047 | `src/pages/ledger/statementCsv.test.ts` | buildStatementCsv › ends with a total row and CRLF line endings | Unit (web) | Test passes | Passed |
| WT-048 | `src/pages/ledger/statementCsv.test.ts` | buildStatementCsv › keeps Turkish characters unchanged | Unit (web) | Test passes | Passed |
| WT-049 | `src/pages/ledger/statementCsv.test.ts` | buildStatementCsv › quotes a description containing the separator or quotes | Unit (web) | Test passes | Passed |
| WT-050 | `src/pages/ledger/statementCsv.test.ts` | buildStatementCsv › prevents a description from running as an Excel formula | Unit (web) | Test passes | Passed |
| WT-051 | `src/pages/ledger/statementCsv.test.ts` | buildStatementCsv › gives only the header and a zero total for an empty statement | Unit (web) | Test passes | Passed |
| WT-052 | `src/pages/ledger/statementCsv.test.ts` | statementCsvFileName › names the file after the date when there is no workshop name | Unit (web) | Test passes | Passed |
| WT-053 | `src/pages/ledger/statementCsv.test.ts` | statementCsvFileName › adds the workshop name with spaces and unsafe characters replaced | Unit (web) | Test passes | Passed |
| WT-054 | `src/pages/notifications/unread.test.ts` | countUnread › returns 0 for an empty list | Unit (web) | Test passes | Passed |
| WT-055 | `src/pages/notifications/unread.test.ts` | countUnread › returns 0 when every notification is read | Unit (web) | Test passes | Passed |
| WT-056 | `src/pages/notifications/unread.test.ts` | countUnread › counts only the notifications without a read date | Unit (web) | Test passes | Passed |
| WT-057 | `src/pages/notifications/unread.test.ts` | badgeText › is empty for zero so the badge is hidden | Unit (web) | Test passes | Passed |
| WT-058 | `src/pages/notifications/unread.test.ts` | badgeText › shows the exact number from 1 to 99 | Unit (web) | Test passes | Passed |
| WT-059 | `src/pages/notifications/unread.test.ts` | badgeText › shows "99+" above 99 so the badge stays small | Unit (web) | Test passes | Passed |

