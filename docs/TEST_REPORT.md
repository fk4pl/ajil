# Test Report

> Generated automatically by `npm run test:report` on 2026-12-15T21:05:06.164Z.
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
| Unit tests | `jest --coverage` | 35 | 35 | 0 | 0 |
| Integration tests | `jest --config ./test/jest-e2e.config.js --runInBand --coverage` | 19 | 19 | 0 | 0 |

## Coverage summary

| Suite | Statements | Branches | Functions | Lines |
|-------|------------|----------|-----------|-------|
| Unit tests | 37.6% | 39.5% | 50.7% | 41.2% |
| Integration tests | 75.0% | 57.1% | 43.2% | 70.6% |

## Test cases: unit tests

| ID | Test file | Description | Type | Expected result | Actual result |
|----|-----------|-------------|------|-----------------|---------------|
| UT-001 | `src/auth/auth.service.spec.ts` | AuthService › logs in with correct credentials and returns a token with the role and workshop | Unit | Test passes | Passed |
| UT-002 | `src/auth/auth.service.spec.ts` | AuthService › treats the email case-insensitively | Unit | Test passes | Passed |
| UT-003 | `src/auth/auth.service.spec.ts` | AuthService › rejects a wrong password | Unit | Test passes | Passed |
| UT-004 | `src/auth/auth.service.spec.ts` | AuthService › rejects an unknown email with the same error as a wrong password | Unit | Test passes | Passed |
| UT-005 | `src/auth/auth.service.spec.ts` | AuthService › returns the current user, or 401 if the user no longer exists | Unit | Test passes | Passed |
| UT-006 | `src/common/auth/workshop-access.spec.ts` | Workshop access › allows supplier admin and staff to access any workshop | Unit | Test passes | Passed |
| UT-007 | `src/common/auth/workshop-access.spec.ts` | Workshop access › allows a workshop user to access their own workshop | Unit | Test passes | Passed |
| UT-008 | `src/common/auth/workshop-access.spec.ts` | Workshop access › denies a workshop user access to another workshop's data | Unit | Test passes | Passed |
| UT-009 | `src/common/auth/workshop-access.spec.ts` | Workshop access › denies a workshop user without a workshop | Unit | Test passes | Passed |
| UT-010 | `src/common/guards/roles.guard.spec.ts` | RolesGuard › allows any logged-in user when the endpoint has no @Roles | Unit | Test passes | Passed |
| UT-011 | `src/common/guards/roles.guard.spec.ts` | RolesGuard › allows a user whose role is listed | Unit | Test passes | Passed |
| UT-012 | `src/common/guards/roles.guard.spec.ts` | RolesGuard › rejects a user whose role is not listed with 403 | Unit | Test passes | Passed |
| UT-013 | `src/shared/domain/money.spec.ts` | Money › creation › creates money from an integer number of kuruş | Unit | Test passes | Passed |
| UT-014 | `src/shared/domain/money.spec.ts` | Money › creation › creates money from lira and kuruş | Unit | Test passes | Passed |
| UT-015 | `src/shared/domain/money.spec.ts` | Money › creation › rejects a fractional kuruş value | Unit | Test passes | Passed |
| UT-016 | `src/shared/domain/money.spec.ts` | Money › creation › rejects NaN and Infinity | Unit | Test passes | Passed |
| UT-017 | `src/shared/domain/money.spec.ts` | Money › creation › rejects kuruş outside 0-99 in fromLira | Unit | Test passes | Passed |
| UT-018 | `src/shared/domain/money.spec.ts` | Money › arithmetic › adds and subtracts without floating point errors | Unit | Test passes | Passed |
| UT-019 | `src/shared/domain/money.spec.ts` | Money › arithmetic › multiplies by an integer quantity | Unit | Test passes | Passed |
| UT-020 | `src/shared/domain/money.spec.ts` | Money › arithmetic › rejects multiplying by a fractional quantity | Unit | Test passes | Passed |
| UT-021 | `src/shared/domain/money.spec.ts` | Money › arithmetic › negates and takes the absolute value | Unit | Test passes | Passed |
| UT-022 | `src/shared/domain/money.spec.ts` | Money › arithmetic › sums a list of amounts and returns zero for an empty list | Unit | Test passes | Passed |
| UT-023 | `src/shared/domain/money.spec.ts` | Money › arithmetic › returns the smaller of two amounts | Unit | Test passes | Passed |
| UT-024 | `src/shared/domain/money.spec.ts` | Money › immutability › does not change the original object when doing arithmetic | Unit | Test passes | Passed |
| UT-025 | `src/shared/domain/money.spec.ts` | Money › immutability › treats negative zero as zero | Unit | Test passes | Passed |
| UT-026 | `src/shared/domain/money.spec.ts` | Money › comparison › compares amounts | Unit | Test passes | Passed |
| UT-027 | `src/shared/domain/money.spec.ts` | Money › comparison › reports the sign | Unit | Test passes | Passed |
| UT-028 | `src/shared/domain/money.spec.ts` | Money › formatting › formats as lira with two decimals | Unit | Test passes | Passed |
| UT-029 | `src/shared/domain/money.spec.ts` | Money › formatting › serialises to JSON as integer kuruş | Unit | Test passes | Passed |
| UT-030 | `src/shared/events/domain-events.spec.ts` | Domain events › uses a unique name for every event | Unit | Test passes | Passed |
| UT-031 | `src/shared/events/domain-events.spec.ts` | Domain events › carries the actor, workshop and time of the event | Unit | Test passes | Passed |
| UT-032 | `src/shared/events/domain-events.spec.ts` | Domain events › creates every event type with its specific data | Unit | Test passes | Passed |
| UT-033 | `test/test-env.spec.ts` | Integration test database guard › accepts a DATABASE_URL that points to ajil_test | Unit | Test passes | Passed |
| UT-034 | `test/test-env.spec.ts` | Integration test database guard › refuses the development database so it is never reset by tests | Unit | Test passes | Passed |
| UT-035 | `test/test-env.spec.ts` | Integration test database guard › refuses an empty DATABASE_URL | Unit | Test passes | Passed |

## Test cases: integration tests

| ID | Test file | Description | Type | Expected result | Actual result |
|----|-----------|-------------|------|-----------------|---------------|
| IT-001 | `test/auth.e2e-spec.ts` | Authentication (integration) › logs in with valid credentials and sets an httpOnly cookie | Integration | Test passes | Passed |
| IT-002 | `test/auth.e2e-spec.ts` | Authentication (integration) › rejects a wrong password with 401 and the standard error format | Integration | Test passes | Passed |
| IT-003 | `test/auth.e2e-spec.ts` | Authentication (integration) › returns the current user from /auth/me when logged in | Integration | Test passes | Passed |
| IT-004 | `test/auth.e2e-spec.ts` | Authentication (integration) › returns 401 from /auth/me without a cookie | Integration | Test passes | Passed |
| IT-005 | `test/auth.e2e-spec.ts` | Authentication (integration) › clears the cookie on logout | Integration | Test passes | Passed |
| IT-006 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › allows inserting a new ledger entry | Integration | Test passes | Passed |
| IT-007 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › rejects UPDATE on a ledger entry at the database level | Integration | Test passes | Passed |
| IT-008 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › rejects DELETE on a ledger entry at the database level | Integration | Test passes | Passed |
| IT-009 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › rejects updates made through the Prisma client as well | Integration | Test passes | Passed |
| IT-010 | `test/ledger-append-only.e2e-spec.ts` | LedgerEntry append-only trigger (integration) › keeps the entry unchanged after the rejected attempts | Integration | Test passes | Passed |
| IT-011 | `test/login-rate-limit.e2e-spec.ts` | Login rate limiting (integration) › returns 429 after 5 login attempts within a minute | Integration | Test passes | Passed |
| IT-012 | `test/security.e2e-spec.ts` | Security and validation (integration) › authentication › returns 401 for a protected endpoint without a cookie | Integration | Test passes | Passed |
| IT-013 | `test/security.e2e-spec.ts` | Security and validation (integration) › authentication › returns 401 for a forged or invalid token | Integration | Test passes | Passed |
| IT-014 | `test/security.e2e-spec.ts` | Security and validation (integration) › role-based authorization › allows a workshop user to call a workshop endpoint | Integration | Test passes | Passed |
| IT-015 | `test/security.e2e-spec.ts` | Security and validation (integration) › role-based authorization › returns 403 when a workshop user calls a supplier-only endpoint | Integration | Test passes | Passed |
| IT-016 | `test/security.e2e-spec.ts` | Security and validation (integration) › role-based authorization › allows supplier staff to call a supplier-only endpoint | Integration | Test passes | Passed |
| IT-017 | `test/security.e2e-spec.ts` | Security and validation (integration) › input validation › returns 400 when a required field is missing | Integration | Test passes | Passed |
| IT-018 | `test/security.e2e-spec.ts` | Security and validation (integration) › input validation › returns 400 for an invalid email format | Integration | Test passes | Passed |
| IT-019 | `test/security.e2e-spec.ts` | Security and validation (integration) › input validation › returns 400 when unknown fields are sent (forbidNonWhitelisted) | Integration | Test passes | Passed |

