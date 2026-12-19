# Requirements Checklist

This list maps each instructor requirement to where it is met in the repository (Phase 6,
branch `feature/quality`). Status values:

- **Met**: done and checkable in the repository.
- **Partly met**: done in the repository, but part of it depends on the team.
- **Open**: still to be done by the team (never filled in with made-up data).

Test numbers are from `docs/TEST_REPORT.md`, generated on 2026-12-19 by `npm run test:report`:
312 unit, 158 integration and 20 web unit tests, all passing.

## 1. Complete, working end-to-end system

**Status: Met.** It is a working system with a frontend, backend, database and integration, not a
static prototype.

- **Frontend:** React, Vite, TypeScript, React Router, TanStack Query and Tailwind in
  `apps/web/src`. There are 7 workshop screens and 8 supplier screens (`apps/web/src/App.tsx`,
  `apps/web/src/pages/*`).
- **Backend:** NestJS REST API in `apps/api/src`, with 10 business modules wired in
  `app.module.ts`.
- **Database:** PostgreSQL 16 through Prisma.
  - Schema: `apps/api/prisma/schema.prisma`.
  - Migrations: `apps/api/prisma/migrations/`.
  - Demo data: `apps/api/prisma/seed.ts`.
- **Integration:**
  - The web app calls the API through `apps/web/src/api/client.ts`.
  - The Vite dev server forwards `/api` to the API.
  - 158 integration tests call the real HTTP API against a real database (`apps/api/test/`).
- **Running it:** README, "Installation" and "Running". `npm run build` builds both apps.

## 2. Object-oriented language, OOP, SOLID, modularity, separation of concerns

**Status: Met.**

- **Language:** TypeScript with NestJS (classes, dependency injection, modules).
- **Layers** (DESIGN §1.1): controller (HTTP only), then service (use case and transaction), then
  domain (business rules, no Prisma or HTTP), then repository (data access).
- **Modularity:** one NestJS module per business area: `auth`, `catalog`, `orders`, `credit`,
  `invoicing`, `ledger`, `payments`, `returns`, `notifications`, `reports` (DESIGN §1.2).
- **Encapsulation:**
  - `shared/domain/money.ts`: an immutable value object with a private constructor.
  - `orders/domain/order.ts`, `returns/domain/product-return.ts`: state changes only through
    methods.
- **Single Responsibility:** one service per group of use cases; each credit rule is its own class
  (DESIGN §4).
- **Open/Closed:** a new credit rule or allocation strategy is a new class
  (`credit/credit.module.ts`, `payments/payments.module.ts`).
- **Liskov and Interface Segregation:** small interfaces (`CreditRule`,
  `PaymentAllocationStrategy`, `*Repository`, `WorkshopLookup`). Fake repositories replace the
  Prisma ones in unit tests.
- **Dependency Inversion:** services depend on injection tokens (`ORDER_REPOSITORY`,
  `CREDIT_RULES`, `TRANSACTION_RUNNER`, …), bound in each module.
- **Inheritance and polymorphism:** `OrderState` with 5 subclasses, `ReturnState` with 4,
  `DomainEvent` with 6 events, and `DomainError` with its subclasses.
- **Where to read more:** `docs/DESIGN.md` §4 (table with file paths) and `docs/DECISIONS.md`.

## 3. At least 2–3 design patterns, implemented, with where and why

**Status: Met (5 patterns).** Each pattern class starts with a `// Pattern: …, see docs/DESIGN.md`
comment. DESIGN §3 explains where each one is used, why, and what the alternative was.

- **Strategy:**
  - Credit rules: `credit/domain/credit-rule.ts`, `credit/domain/rules/*.rule.ts`, run by
    `credit/credit-approval.service.ts`.
  - Payment allocation: `payments/domain/payment-allocation-strategy.ts` and
    `fifo-allocation.strategy.ts`.
  - Tests: `credit-rules.spec.ts`, `fifo-allocation.strategy.spec.ts`.
- **State:**
  - Order lifecycle: `orders/domain/order-state.ts`, `orders/domain/states/*`.
  - Return lifecycle: `returns/domain/return-state.ts`, `returns/domain/states/*`.
  - Tests: `order-state.spec.ts`, `return-state.spec.ts`. Illegal transitions return 409.
- **Observer:**
  - Events: `shared/events/domain-events.ts`, published with `@nestjs/event-emitter`.
  - Listener: `notifications/listeners/domain-event-notification.listener.ts`.
  - Test: `domain-event-notification.listener.spec.ts`.
- **Repository:** interfaces in `*/repositories/*.repository.ts`, Prisma implementations
  `prisma-*.repository.ts`, in-memory fakes in the unit tests.
- **Factory:** `ledger/domain/ledger-entry-factory.ts`, which sets the correct sign and reference
  for every ledger entry. Test: `ledger-entry-factory.spec.ts`.

## 4. UML: use-case, class and sequence diagrams (at minimum)

**Status: Met.** PlantUML sources and generated PNGs are in `docs/uml/`. All diagrams were checked
against the code and regenerated in Phase 6.

- **Use-case:** `use-case.puml`.
- **Class** (domain and pattern classes): `class.puml`.
- **Sequence:**
  - `sequence-order-approval.puml`
  - `sequence-delivery-invoice.puml`
  - `sequence-payment.puml`
  - `sequence-return.puml`
  - `sequence-reminder-job.puml`
- **Additional:** `state-order.puml`, `state-return.puml` and the ER diagram `er.puml`.

## 5. Unit and integration tests, normal and error scenarios

**Status: Met.**

- **Unit tests:** 312 tests in `apps/api/src/**/*.spec.ts`. Domain classes and services use
  in-memory fakes.
- **Integration tests:** 158 tests in `apps/api/test/*.e2e-spec.ts`, using Supertest against the
  separate `ajil_test` database.
- **Web unit tests:** 20 tests in `apps/web/src/**/*.test.ts`.
- **Report:** `docs/TEST_REPORT.md` is generated from real output by `npm run test:report`. Its
  coverage summary gives 93.1% of statements for the integration run and 73.5% for the unit run.
- **CLAUDE.md minimum scenarios:** each one has a test.
  - Approval within the limit, and an explained rejection above it (`orders.e2e-spec.ts`).
  - Two simultaneous approvals cannot jointly exceed the limit (`orders.e2e-spec.ts`).
  - A workshop with a seriously overdue invoice is rejected (`orders.e2e-spec.ts`).
  - An illegal transition, such as delivering a rejected order, returns 409
    (`invoicing.e2e-spec.ts`).
  - Payments (`payments.e2e-spec.ts`):
    - invoice status and balance after a partial payment
    - FIFO allocation
    - an overpayment becomes an advance
  - Returns (`returns.e2e-spec.ts`):
    - a partial return
    - a return above the invoiced quantity is rejected
    - a return on a paid invoice
  - UPDATE or DELETE on `LedgerEntry` fails in the database (`ledger-append-only.e2e-spec.ts`).
  - A limit change does not affect existing invoices (`credit.e2e-spec.ts`).
  - Invalid input returns 400 (`payments`, `orders`, `credit`, `security` specs).
  - 401 without a login and 403 for another workshop's data (every integration spec).

## 6. Basic security and data validation

**Status: Met.** The Phase 6 review and its fixes are recorded in DECISIONS D-50 to D-53.

- **Authentication:**
  - bcrypt password hashes.
  - JWT in an httpOnly, `SameSite=Lax` cookie (`Secure` in production).
  - Login is limited to 5 attempts per minute.
  - Unknown email and wrong password give the same answer and take the same time.
  - Files: `auth/*`, `common/guards/jwt-auth.guard.ts`.
- **Authorization:**
  - Global role guard (`common/guards/roles.guard.ts`).
  - Own-workshop check (`common/auth/workshop-access.ts`) in every service that reads workshop
    data.
- **Validation:**
  - DTO classes with class-validator and a global `ValidationPipe` (`whitelist`,
    `forbidNonWhitelisted`), set up in `app.setup.ts`.
  - `ParseUUIDPipe` on every id.
  - Too-large order totals are refused in the domain.
- **Errors:** `common/filters/http-exception.filter.ts` always answers
  `{ error: { code, message } }` and never shows internal details.
- **Configuration:**
  - Secrets are in `.env`; only `.env.example` is committed.
  - Settings are checked at start-up (`common/config/env.validation.ts`).
  - `helmet`, and CORS limited to the web origin.
- **Database:** Prisma's parameterized queries. Raw SQL is used only for the row lock (a tagged
  template, so it is parameterized) and for the trigger migration.
- **Dependencies:** `npm audit --omit=dev` reports 0 vulnerabilities. Dev-only findings are
  explained in D-51.
- **Tests:** `security.e2e-spec.ts`, `jwt-auth.guard.spec.ts`, `http-exception.filter.spec.ts`,
  `env.validation.spec.ts`.

## 7. Git used throughout, with each member's contributions visible

**Status: Partly met.**

- Development happened on feature branches merged through pull requests, from PR #1
  (`feature/setup`) to PR #6 (`feature/reminders`). Phase 6 is on `feature/quality`.
- Commit messages follow Conventional Commits.
- **Open:** every commit so far comes from one account (`fk4pl`). If other members contributed,
  their work must appear under their own Git identity or be described in `docs/CONTRIBUTIONS.md`
  by the team. Their rows are `[TO BE COMPLETED BY TEAM]`.

## 8. Deliverables

| Deliverable | Where | Status |
|-------------|-------|--------|
| SRS | `docs/SRS.md`: purpose, scope, FR-01…FR-33, NFR-01…NFR-17, use cases | Met |
| Stakeholder findings | `docs/SRS.md` §3.2 | **Open**: `[TO BE COMPLETED BY TEAM]` with real interviews |
| Design document | `docs/DESIGN.md`, `docs/DECISIONS.md`, `docs/uml/` | Met |
| Source code | `apps/api`, `apps/web`; `npm run lint` and `npm run format:check` are clean | Met |
| Test report | `docs/TEST_REPORT.md` (generated) | Met |
| README and user guide | `README.md`: installation, configuration, running, demo users, guide screen by screen | Partly met: screenshots are `[SCREENSHOT: …]` placeholders |
| Industry visit summary | `docs/INDUSTRY_VISIT.md` | **Open**: template, `[TO BE COMPLETED BY TEAM]` |
| Demo script | `docs/DEMO_SCRIPT.md` | Met |
| Team contributions | `docs/CONTRIBUTIONS.md` | Partly met (see 7) |

## Known gaps outside the instructor requirements

- **User management:** CLAUDE.md gives the admin role "user management", but there is no
  endpoint or screen for it. Users are created by the seed. It was removed from the use-case
  diagram so the diagram matches the code.
