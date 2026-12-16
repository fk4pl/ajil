# Test Report

> Generated automatically by `npm run test:report` on 2026-12-16T08:44:05.681Z.
> Do not edit by hand: every row below comes from the JSON output of a real Jest run.

## Test strategy

- **Unit tests** (`apps/api/src/**/*.spec.ts`): domain classes and services in isolation.
  Services are tested with in-memory fake repositories, so no database is needed.
- **Integration tests** (`apps/api/test/*.e2e-spec.ts`): the whole NestJS application is
  started in memory and called over HTTP with Supertest, against a separate PostgreSQL
  database (`ajil_test`) that is reset (migrations + seed) before the run.
- Every feature is tested with normal and error scenarios (invalid input, missing
  authentication, wrong role, business rule violations).

## Summary

| Suite | Command | Total | Passed | Failed | Skipped |
|-------|---------|-------|--------|--------|---------|
| Unit tests | `jest --coverage` | 125 | 125 | 0 | 0 |
| Integration tests | `jest --config ./test/jest-e2e.config.js --runInBand --coverage` | 56 | 56 | 0 | 0 |

## Coverage summary

| Suite | Statements | Branches | Functions | Lines |
|-------|------------|----------|-----------|-------|
| Unit tests | 58.6% | 38.5% | 60.2% | 61.6% |
| Integration tests | 91.5% | 74.9% | 82.6% | 91.1% |

## Test cases: unit tests

| ID | Test file | Description | Type | Expected result | Actual result |
|----|-----------|-------------|------|-----------------|---------------|
| UT-001 | `src/auth/auth.service.spec.ts` | AuthService › logs in with correct credentials and returns a token with the role and workshop | Unit | Test passes | Passed |
| UT-002 | `src/auth/auth.service.spec.ts` | AuthService › treats the email case-insensitively | Unit | Test passes | Passed |
| UT-003 | `src/auth/auth.service.spec.ts` | AuthService › rejects a wrong password | Unit | Test passes | Passed |
| UT-004 | `src/auth/auth.service.spec.ts` | AuthService › rejects an unknown email with the same error as a wrong password | Unit | Test passes | Passed |
| UT-005 | `src/auth/auth.service.spec.ts` | AuthService › returns the current user, or 401 if the user no longer exists | Unit | Test passes | Passed |
| UT-006 | `src/catalog/catalog.service.spec.ts` | CatalogService › shows workshops only active products | Unit | Test passes | Passed |
| UT-007 | `src/catalog/catalog.service.spec.ts` | CatalogService › shows the supplier inactive products too | Unit | Test passes | Passed |
| UT-008 | `src/catalog/catalog.service.spec.ts` | CatalogService › hides an inactive product from a workshop (404) | Unit | Test passes | Passed |
| UT-009 | `src/catalog/catalog.service.spec.ts` | CatalogService › creates a product and records who created it in the audit log | Unit | Test passes | Passed |
| UT-010 | `src/catalog/catalog.service.spec.ts` | CatalogService › refuses a duplicate SKU with 409 | Unit | Test passes | Passed |
| UT-011 | `src/catalog/catalog.service.spec.ts` | CatalogService › deactivates a product and audits the previous values | Unit | Test passes | Passed |
| UT-012 | `src/catalog/catalog.service.spec.ts` | CatalogService › returns 404 when updating a missing product | Unit | Test passes | Passed |
| UT-013 | `src/common/auth/workshop-access.spec.ts` | Workshop access › allows supplier admin and staff to access any workshop | Unit | Test passes | Passed |
| UT-014 | `src/common/auth/workshop-access.spec.ts` | Workshop access › allows a workshop user to access their own workshop | Unit | Test passes | Passed |
| UT-015 | `src/common/auth/workshop-access.spec.ts` | Workshop access › denies a workshop user access to another workshop's data | Unit | Test passes | Passed |
| UT-016 | `src/common/auth/workshop-access.spec.ts` | Workshop access › denies a workshop user without a workshop | Unit | Test passes | Passed |
| UT-017 | `src/common/guards/roles.guard.spec.ts` | RolesGuard › allows any logged-in user when the endpoint has no @Roles | Unit | Test passes | Passed |
| UT-018 | `src/common/guards/roles.guard.spec.ts` | RolesGuard › allows a user whose role is listed | Unit | Test passes | Passed |
| UT-019 | `src/common/guards/roles.guard.spec.ts` | RolesGuard › rejects a user whose role is not listed with 403 | Unit | Test passes | Passed |
| UT-020 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › approves when the limit is sufficient and every rule passes | Unit | Test passes | Passed |
| UT-021 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › counts approved but undelivered orders in the exposure | Unit | Test passes | Passed |
| UT-022 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › rejects a workshop with an invoice overdue longer than the policy allows | Unit | Test passes | Passed |
| UT-023 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › rejects a workshop that is on hold, while still reporting every rule | Unit | Test passes | Passed |
| UT-024 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › runs any rule it is given without knowing its class (Open/Closed) | Unit | Test passes | Passed |
| UT-025 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › fails clearly when the workshop has no credit account | Unit | Test passes | Passed |
| UT-026 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › fails clearly when no credit policy is in force | Unit | Test passes | Passed |
| UT-027 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › locks the credit account row of the workshop | Unit | Test passes | Passed |
| UT-028 | `src/credit/credit-approval.service.spec.ts` | CreditApprovalService › previews limit, exposure and available credit for the workshop | Unit | Test passes | Passed |
| UT-029 | `src/credit/domain/credit-check-result.spec.ts` | CreditCheckResult › is approved only when every rule passed | Unit | Test passes | Passed |
| UT-030 | `src/credit/domain/credit-check-result.spec.ts` | CreditCheckResult › uses the message of the first failed rule as the rejection reason | Unit | Test passes | Passed |
| UT-031 | `src/credit/domain/credit-check-result.spec.ts` | CreditCheckResult › has no rejection reason when approved | Unit | Test passes | Passed |
| UT-032 | `src/credit/domain/credit-check-result.spec.ts` | CreditCheckResult › builds a snapshot with limit, exposure, available, policy version and rule results | Unit | Test passes | Passed |
| UT-033 | `src/credit/domain/overdue.spec.ts` | Invoice open amount and overdue days (credit check input) › subtracts payment allocations and received return credits from the amount | Unit | Test passes | Passed |
| UT-034 | `src/credit/domain/overdue.spec.ts` | Invoice open amount and overdue days (credit check input) › ignores returns that are not RECEIVED yet | Unit | Test passes | Passed |
| UT-035 | `src/credit/domain/overdue.spec.ts` | Invoice open amount and overdue days (credit check input) › returns the days of the oldest overdue open invoice | Unit | Test passes | Passed |
| UT-036 | `src/credit/domain/overdue.spec.ts` | Invoice open amount and overdue days (credit check input) › ignores fully paid invoices even if their due date has passed | Unit | Test passes | Passed |
| UT-037 | `src/credit/domain/overdue.spec.ts` | Invoice open amount and overdue days (credit check input) › returns 0 when invoices are not due yet | Unit | Test passes | Passed |
| UT-038 | `src/credit/domain/rules/credit-rules.spec.ts` | AccountStatusRule › passes for an ACTIVE workshop | Unit | Test passes | Passed |
| UT-039 | `src/credit/domain/rules/credit-rules.spec.ts` | AccountStatusRule › fails for a workshop that is ON_HOLD and names the status | Unit | Test passes | Passed |
| UT-040 | `src/credit/domain/rules/credit-rules.spec.ts` | AccountStatusRule › fails for a workshop that is BLOCKED and names the status | Unit | Test passes | Passed |
| UT-041 | `src/credit/domain/rules/credit-rules.spec.ts` | OverdueInvoiceRule › passes when no invoice is overdue | Unit | Test passes | Passed |
| UT-042 | `src/credit/domain/rules/credit-rules.spec.ts` | OverdueInvoiceRule › passes when the oldest overdue invoice is exactly at the policy maximum | Unit | Test passes | Passed |
| UT-043 | `src/credit/domain/rules/credit-rules.spec.ts` | OverdueInvoiceRule › fails when an invoice is overdue by more than the policy maximum | Unit | Test passes | Passed |
| UT-044 | `src/credit/domain/rules/credit-rules.spec.ts` | CreditLimitRule › passes when the order total is below the available credit | Unit | Test passes | Passed |
| UT-045 | `src/credit/domain/rules/credit-rules.spec.ts` | CreditLimitRule › passes when the order total is exactly the available credit | Unit | Test passes | Passed |
| UT-046 | `src/credit/domain/rules/credit-rules.spec.ts` | CreditLimitRule › fails when the order total exceeds the available credit by one kuruş | Unit | Test passes | Passed |
| UT-047 | `src/credit/domain/rules/credit-rules.spec.ts` | CreditLimitRule › fails when the exposure is already above the limit | Unit | Test passes | Passed |
| UT-048 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from PENDING_APPROVAL › approve moves the order to APPROVED | Unit | Test passes | Passed |
| UT-049 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from PENDING_APPROVAL › reject moves the order to REJECTED | Unit | Test passes | Passed |
| UT-050 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from PENDING_APPROVAL › cancel moves the order to CANCELLED | Unit | Test passes | Passed |
| UT-051 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from PENDING_APPROVAL › deliver is an illegal transition | Unit | Test passes | Passed |
| UT-052 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from APPROVED › approve is an illegal transition | Unit | Test passes | Passed |
| UT-053 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from APPROVED › reject is an illegal transition | Unit | Test passes | Passed |
| UT-054 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from APPROVED › cancel is an illegal transition | Unit | Test passes | Passed |
| UT-055 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from APPROVED › deliver moves the order to DELIVERED | Unit | Test passes | Passed |
| UT-056 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from DELIVERED › approve is an illegal transition | Unit | Test passes | Passed |
| UT-057 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from DELIVERED › reject is an illegal transition | Unit | Test passes | Passed |
| UT-058 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from DELIVERED › cancel is an illegal transition | Unit | Test passes | Passed |
| UT-059 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from DELIVERED › deliver is an illegal transition | Unit | Test passes | Passed |
| UT-060 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from REJECTED › approve is an illegal transition | Unit | Test passes | Passed |
| UT-061 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from REJECTED › reject is an illegal transition | Unit | Test passes | Passed |
| UT-062 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from REJECTED › cancel is an illegal transition | Unit | Test passes | Passed |
| UT-063 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from REJECTED › deliver is an illegal transition | Unit | Test passes | Passed |
| UT-064 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from CANCELLED › approve is an illegal transition | Unit | Test passes | Passed |
| UT-065 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from CANCELLED › reject is an illegal transition | Unit | Test passes | Passed |
| UT-066 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from CANCELLED › cancel is an illegal transition | Unit | Test passes | Passed |
| UT-067 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › from CANCELLED › deliver is an illegal transition | Unit | Test passes | Passed |
| UT-068 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › rebuilds a state object with the same status from the database value | Unit | Test passes | Passed |
| UT-069 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › marks DELIVERED, REJECTED and CANCELLED as final states | Unit | Test passes | Passed |
| UT-070 | `src/orders/domain/order-state.spec.ts` | Order states (State pattern) › returns a meaningful 409 error when delivering a rejected order | Unit | Test passes | Passed |
| UT-071 | `src/orders/domain/order.spec.ts` | Order › placing an order › starts as PENDING_APPROVAL with line totals and the order total in kuruş | Unit | Test passes | Passed |
| UT-072 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects an empty order | Unit | Test passes | Passed |
| UT-073 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects an inactive product | Unit | Test passes | Passed |
| UT-074 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects quantity 0 | Unit | Test passes | Passed |
| UT-075 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects quantity -1 | Unit | Test passes | Passed |
| UT-076 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects quantity 1.5 | Unit | Test passes | Passed |
| UT-077 | `src/orders/domain/order.spec.ts` | Order › placing an order › rejects the same product twice | Unit | Test passes | Passed |
| UT-078 | `src/orders/domain/order.spec.ts` | Order › transitions › stores the decision and snapshot when approved | Unit | Test passes | Passed |
| UT-079 | `src/orders/domain/order.spec.ts` | Order › transitions › stores the reason when rejected | Unit | Test passes | Passed |
| UT-080 | `src/orders/domain/order.spec.ts` | Order › transitions › requires a rejection reason | Unit | Test passes | Passed |
| UT-081 | `src/orders/domain/order.spec.ts` | Order › transitions › can be cancelled while pending | Unit | Test passes | Passed |
| UT-082 | `src/orders/domain/order.spec.ts` | Order › transitions › cannot be cancelled after approval | Unit | Test passes | Passed |
| UT-083 | `src/orders/domain/order.spec.ts` | Order › transitions › cannot be approved twice | Unit | Test passes | Passed |
| UT-084 | `src/orders/domain/order.spec.ts` | Order › transitions › cannot deliver a rejected order and keeps its status | Unit | Test passes | Passed |
| UT-085 | `src/orders/domain/order.spec.ts` | Order › transitions › can be delivered after approval | Unit | Test passes | Passed |
| UT-086 | `src/orders/domain/order.spec.ts` | Order › restoring from the database › rebuilds status, lines and decision | Unit | Test passes | Passed |
| UT-087 | `src/orders/order.service.spec.ts` | OrderService › placing an order › creates a pending order for the user's workshop with current prices | Unit | Test passes | Passed |
| UT-088 | `src/orders/order.service.spec.ts` | OrderService › placing an order › returns 404 for an unknown product | Unit | Test passes | Passed |
| UT-089 | `src/orders/order.service.spec.ts` | OrderService › placing an order › refuses an inactive product | Unit | Test passes | Passed |
| UT-090 | `src/orders/order.service.spec.ts` | OrderService › placing an order › does not let a supplier user place an order | Unit | Test passes | Passed |
| UT-091 | `src/orders/order.service.spec.ts` | OrderService › approval › approves when the credit check passes, stores the snapshot and publishes OrderApproved | Unit | Test passes | Passed |
| UT-092 | `src/orders/order.service.spec.ts` | OrderService › approval › rejects automatically with the failed rule as the reason | Unit | Test passes | Passed |
| UT-093 | `src/orders/order.service.spec.ts` | OrderService › approval › counts other approved orders of the workshop in the exposure | Unit | Test passes | Passed |
| UT-094 | `src/orders/order.service.spec.ts` | OrderService › approval › refuses to approve an order that is already rejected (409) | Unit | Test passes | Passed |
| UT-095 | `src/orders/order.service.spec.ts` | OrderService › approval › returns 404 for an unknown order | Unit | Test passes | Passed |
| UT-096 | `src/orders/order.service.spec.ts` | OrderService › manual rejection › rejects with the supplier's reason even if the credit check would pass | Unit | Test passes | Passed |
| UT-097 | `src/orders/order.service.spec.ts` | OrderService › cancellation › lets the workshop cancel its pending order | Unit | Test passes | Passed |
| UT-098 | `src/orders/order.service.spec.ts` | OrderService › cancellation › refuses to cancel an approved order | Unit | Test passes | Passed |
| UT-099 | `src/orders/order.service.spec.ts` | OrderService › cancellation › refuses to cancel another workshop's order (403) | Unit | Test passes | Passed |
| UT-100 | `src/orders/order.service.spec.ts` | OrderService › reading orders › gives a workshop only its own orders, even if it asks for another workshop | Unit | Test passes | Passed |
| UT-101 | `src/orders/order.service.spec.ts` | OrderService › reading orders › lets the supplier filter by status | Unit | Test passes | Passed |
| UT-102 | `src/orders/order.service.spec.ts` | OrderService › reading orders › returns 403 when a workshop opens another workshop's order | Unit | Test passes | Passed |
| UT-103 | `src/shared/domain/money.spec.ts` | Money › creation › creates money from an integer number of kuruş | Unit | Test passes | Passed |
| UT-104 | `src/shared/domain/money.spec.ts` | Money › creation › creates money from lira and kuruş | Unit | Test passes | Passed |
| UT-105 | `src/shared/domain/money.spec.ts` | Money › creation › rejects a fractional kuruş value | Unit | Test passes | Passed |
| UT-106 | `src/shared/domain/money.spec.ts` | Money › creation › rejects NaN and Infinity | Unit | Test passes | Passed |
| UT-107 | `src/shared/domain/money.spec.ts` | Money › creation › rejects kuruş outside 0-99 in fromLira | Unit | Test passes | Passed |
| UT-108 | `src/shared/domain/money.spec.ts` | Money › arithmetic › adds and subtracts without floating point errors | Unit | Test passes | Passed |
| UT-109 | `src/shared/domain/money.spec.ts` | Money › arithmetic › multiplies by an integer quantity | Unit | Test passes | Passed |
| UT-110 | `src/shared/domain/money.spec.ts` | Money › arithmetic › rejects multiplying by a fractional quantity | Unit | Test passes | Passed |
| UT-111 | `src/shared/domain/money.spec.ts` | Money › arithmetic › negates and takes the absolute value | Unit | Test passes | Passed |
| UT-112 | `src/shared/domain/money.spec.ts` | Money › arithmetic › sums a list of amounts and returns zero for an empty list | Unit | Test passes | Passed |
| UT-113 | `src/shared/domain/money.spec.ts` | Money › arithmetic › returns the smaller of two amounts | Unit | Test passes | Passed |
| UT-114 | `src/shared/domain/money.spec.ts` | Money › immutability › does not change the original object when doing arithmetic | Unit | Test passes | Passed |
| UT-115 | `src/shared/domain/money.spec.ts` | Money › immutability › treats negative zero as zero | Unit | Test passes | Passed |
| UT-116 | `src/shared/domain/money.spec.ts` | Money › comparison › compares amounts | Unit | Test passes | Passed |
| UT-117 | `src/shared/domain/money.spec.ts` | Money › comparison › reports the sign | Unit | Test passes | Passed |
| UT-118 | `src/shared/domain/money.spec.ts` | Money › formatting › formats as lira with two decimals | Unit | Test passes | Passed |
| UT-119 | `src/shared/domain/money.spec.ts` | Money › formatting › serialises to JSON as integer kuruş | Unit | Test passes | Passed |
| UT-120 | `src/shared/events/domain-events.spec.ts` | Domain events › uses a unique name for every event | Unit | Test passes | Passed |
| UT-121 | `src/shared/events/domain-events.spec.ts` | Domain events › carries the actor, workshop and time of the event | Unit | Test passes | Passed |
| UT-122 | `src/shared/events/domain-events.spec.ts` | Domain events › creates every event type with its specific data | Unit | Test passes | Passed |
| UT-123 | `test/test-env.spec.ts` | Integration test database guard › accepts a DATABASE_URL that points to ajil_test | Unit | Test passes | Passed |
| UT-124 | `test/test-env.spec.ts` | Integration test database guard › refuses the development database so it is never reset by tests | Unit | Test passes | Passed |
| UT-125 | `test/test-env.spec.ts` | Integration test database guard › refuses an empty DATABASE_URL | Unit | Test passes | Passed |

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
| IT-019 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › allows inserting a new ledger entry | Integration | Test passes | Passed |
| IT-020 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › rejects UPDATE on a ledger entry at the database level | Integration | Test passes | Passed |
| IT-021 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › rejects DELETE on a ledger entry at the database level | Integration | Test passes | Passed |
| IT-022 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › rejects updates made through the Prisma client as well | Integration | Test passes | Passed |
| IT-023 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › keeps the entry unchanged after the rejected attempts | Integration | Test passes | Passed |
| IT-024 | `test/login-rate-limit.e2e-spec.ts` | Login rate limiting (integration) › returns 429 after 5 login attempts within a minute | Integration | Test passes | Passed |
| IT-025 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › creates a pending order with prices taken from the catalogue | Integration | Test passes | Passed |
| IT-026 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 400 for a negative quantity | Integration | Test passes | Passed |
| IT-027 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 400 for a missing quantity | Integration | Test passes | Passed |
| IT-028 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 400 for an empty order | Integration | Test passes | Passed |
| IT-029 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 400 for a missing lines field | Integration | Test passes | Passed |
| IT-030 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 422 for a discontinued product | Integration | Test passes | Passed |
| IT-031 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › returns 403 when supplier staff try to place an order | Integration | Test passes | Passed |
| IT-032 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › placing an order › shows the workshop its available credit before ordering | Integration | Test passes | Passed |
| IT-033 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › approves when the limit is sufficient and stores an explainable snapshot | Integration | Test passes | Passed |
| IT-034 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › rejects an order above the available credit with an explained reason | Integration | Test passes | Passed |
| IT-035 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › rejects a workshop that has a seriously overdue invoice | Integration | Test passes | Passed |
| IT-036 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › does not let two simultaneous approvals jointly exceed the limit | Integration | Test passes | Passed |
| IT-037 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › lets staff reject an order manually with a reason | Integration | Test passes | Passed |
| IT-038 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › returns 400 for a manual rejection without a reason | Integration | Test passes | Passed |
| IT-039 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › returns 409 when approving an order that was already rejected | Integration | Test passes | Passed |
| IT-040 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › returns 403 when a workshop tries to approve an order | Integration | Test passes | Passed |
| IT-041 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › approval with the credit check › shows staff a rule-by-rule credit check for a pending order without deciding | Integration | Test passes | Passed |
| IT-042 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › lets the workshop cancel its own pending order | Integration | Test passes | Passed |
| IT-043 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › returns 409 when cancelling an approved order | Integration | Test passes | Passed |
| IT-044 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › returns 403 when a workshop opens or cancels another workshop's order | Integration | Test passes | Passed |
| IT-045 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › lists only the workshop's own orders | Integration | Test passes | Passed |
| IT-046 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › lets the supplier list pending orders of all workshops | Integration | Test passes | Passed |
| IT-047 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › returns 401 for orders without a login | Integration | Test passes | Passed |
| IT-048 | `test/orders.e2e-spec.ts` | Orders and credit approval (integration) › cancellation and access control › returns 404 for an order that does not exist | Integration | Test passes | Passed |
| IT-049 | `test/security.e2e-spec.ts` | Security and validation (integration) › authentication › returns 401 for a protected endpoint without a cookie | Integration | Test passes | Passed |
| IT-050 | `test/security.e2e-spec.ts` | Security and validation (integration) › authentication › returns 401 for a forged or invalid token | Integration | Test passes | Passed |
| IT-051 | `test/security.e2e-spec.ts` | Security and validation (integration) › role-based authorization › allows a workshop user to call a workshop endpoint | Integration | Test passes | Passed |
| IT-052 | `test/security.e2e-spec.ts` | Security and validation (integration) › role-based authorization › returns 403 when a workshop user calls a supplier-only endpoint | Integration | Test passes | Passed |
| IT-053 | `test/security.e2e-spec.ts` | Security and validation (integration) › role-based authorization › allows supplier staff to call a supplier-only endpoint | Integration | Test passes | Passed |
| IT-054 | `test/security.e2e-spec.ts` | Security and validation (integration) › input validation › returns 400 when a required field is missing | Integration | Test passes | Passed |
| IT-055 | `test/security.e2e-spec.ts` | Security and validation (integration) › input validation › returns 400 for an invalid email format | Integration | Test passes | Passed |
| IT-056 | `test/security.e2e-spec.ts` | Security and validation (integration) › input validation › returns 400 when unknown fields are sent (forbidNonWhitelisted) | Integration | Test passes | Passed |

