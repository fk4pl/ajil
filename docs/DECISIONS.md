# Decisions

For each significant decision: **what we did, why, and what the alternative was.**
New decisions are added at the end of the relevant section.

## Phase 0: Setup

### D-01: Monorepo with npm workspaces
- **What:** One repository with `apps/api` (backend) and `apps/web` (frontend), managed by npm workspaces.
- **Why:** One `npm install`, one `npm run dev`, and one place for documentation and Git history. npm workspaces come with Node.js, so no extra tool is needed.
- **Alternative:** Two separate repositories (harder to keep in sync), or Nx/Turborepo (more powerful, but an extra tool the team would have to explain).

### D-02: NestJS for the backend
- **What:** NestJS with TypeScript.
- **Why:** NestJS is class-based and has built-in dependency injection and modules, so OOP, SOLID (especially Dependency Inversion) and separation of concerns are visible in the code.
- **Alternative:** Express alone: simpler, but we would have to build DI and structure ourselves, and the design would be less visible.

### D-03: Prisma 6 (not 7 or 8)
- **What:** Prisma ORM version 6 with the classic `prisma-client-js` generator.
- **Why:** At setup time Prisma 8 was only a release candidate. Prisma 7 requires a separate driver adapter and a config file, and generates ESM code that is harder to use with Jest and NestJS's CommonJS build. Prisma 6 is stable, well documented and works with Jest out of the box.
- **Alternative:** Prisma 7 (newer, but more setup), TypeORM (decorator-based entities, but weaker type safety for queries).

### D-04: Money as integer kuruş in a `Money` value object
- **What:** All amounts are `Int` in the database (kuruş, 1 TRY = 100 kuruş) and are handled in code through the immutable `Money` class (`apps/api/src/shared/domain/money.ts`).
- **Why:** Floating-point numbers cannot represent most decimal fractions exactly (`0.1 + 0.2 !== 0.3`), which would make balances drift. Integers are exact. Putting the arithmetic in one class keeps the rules (whole kuruş only, sign handling) in one place.
- **Alternative:** `Decimal` columns with a decimal library: also exact, but slower, and every developer would have to remember to use the library. Floats: simple but wrong.

### D-05: Append-only ledger enforced by a database trigger
- **What:** A PostgreSQL trigger (migration `ledger_append_only`) raises an error on any `UPDATE` or `DELETE` on `LedgerEntry`. The repository interface also has no update or delete method. Corrections are made with `REVERSAL` entries.
- **Why:** The ledger is the source of truth for balances. Enforcing the rule in the database means even a bug, a script or a manual SQL command cannot silently change history.
- **Alternative:** Only enforce it in application code: easy to bypass by mistake.
- **Note:** `TRUNCATE` is not blocked, because the test database must be reset between test runs. Only the database owner can truncate; the application never does.

### D-06: Balances and invoice status are derived, not stored
- **What:** `balance = SUM(LedgerEntry.amount)`; invoice status (OPEN, PARTIALLY_PAID, PAID, OVERDUE) is calculated from allocations, return credits and the due date.
- **Why:** A stored balance or status could get out of sync with the entries it summarises. A derived value is always correct.
- **Alternative:** A `balance` column updated on every change: faster to read, but a second source of truth.

### D-07: JWT in an httpOnly cookie, global guards
- **What:** On login the server sets a signed JWT in an `httpOnly`, `sameSite=lax` cookie. A global `JwtAuthGuard` protects every endpoint unless it is marked `@Public()`; a global `RolesGuard` checks `@Roles(...)`. We use `@nestjs/jwt` directly, without Passport.
- **Why:** JavaScript in the page cannot read an httpOnly cookie, which protects the token against XSS. `sameSite=lax` blocks cross-site POST requests (CSRF). Making the guard global means a new endpoint is protected by default, so forgetting a decorator fails safe. Without Passport there is less "magic" to explain.
- **Alternative:** Token in `localStorage` with an `Authorization` header (readable by any script on the page); Passport strategies (more indirection).

### D-08: "Own workshop only" checked in services
- **What:** `assertCanAccessWorkshop(user, workshopId)` (`apps/api/src/common/auth/workshop-access.ts`) is called after a record is loaded; it throws 403 if a workshop user tries to see another workshop's data.
- **Why:** The workshop of a record (an invoice, an order) is usually known only after it is loaded, so the check belongs next to the use case, not in a generic guard.
- **Alternative:** A guard that reads a `:workshopId` URL parameter: only works for URLs that contain the workshop id.

### D-09: Repository interfaces with injection tokens and an optional transaction client
- **What:** Each module defines repository interfaces and a `Symbol` token (e.g. `ORDER_REPOSITORY`); services inject the interface with `@Inject(TOKEN)`. Methods take an optional `tx` argument. `TransactionRunner` (`apps/api/src/shared/persistence/transaction-runner.ts`) lets a service start a transaction without importing Prisma.
- **Why:** Dependency Inversion: services do not depend on Prisma, so unit tests can use in-memory fakes. The optional `tx` lets several repository calls run in one transaction (needed for the credit check with `SELECT ... FOR UPDATE`).
- **Alternative:** Services call Prisma directly: less code, but business logic cannot be tested without a database.

### D-10: Seed dates relative to "now"
- **What:** The seed computes every date as "N days ago" from the moment it runs.
- **Why:** The demo needs an invoice that is due soon and one that is overdue *on the day of the demo*. Fixed dates would become wrong as time passes.
- **Alternative:** Fixed dates (would have to be edited before every demo).

### D-11: Integration tests refuse to run against a non-test database
- **What:** Before resetting the database, the integration test setup checks that `DATABASE_URL` contains `ajil_test` and stops with an error otherwise (`apps/api/test/test-env.ts`).
- **Why:** The setup runs `prisma migrate reset`, which deletes all data. A wrong `.env.test` must never wipe the development database.
- **Alternative:** Trust the configuration (one typo away from data loss).

### D-12: Test report generated from Jest JSON output
- **What:** `npm run test:report` runs the unit and integration tests with `--json --coverage` and writes `docs/TEST_REPORT.md` (`apps/api/scripts/test-report.ts`).
- **Why:** The report must reflect tests that really ran; generating it removes any chance of hand-written results.
- **Alternative:** Writing the report by hand (error-prone, and not allowed by our rules).

### D-13: Extra libraries added in Phase 0
| Library | Why |
|---------|-----|
| `concurrently` (root, dev) | Runs the API and the web dev server with a single `npm run dev`. |
| `dotenv` (api, dev) | Loads `apps/api/.env.test` in the integration test setup. |
| `cookie-parser` | Reads the auth cookie in NestJS (Express). |
| `helmet` | Sets secure HTTP headers (required by our security rules). |
| `bcrypt` | Password hashing (required). |
| `@tailwindcss/vite` | Official Tailwind CSS v4 plugin for Vite. |

All other libraries are the ones listed in the technology section of the project guide.

### D-14: Jest runs with `--experimental-vm-modules`
- **What:** The API is compiled as CommonJS (`module: nodenext` in `apps/api/tsconfig.json`), and the test scripts start Jest with `node --experimental-vm-modules`.
- **Why:** NestJS 12 is published as ES modules. Node.js 22+ can `require()` ES modules, but Jest needs this flag to do the same. This is the setup of the official NestJS 12 starter project, so it stays close to the documentation.
- **Alternative:** Converting the whole API to native ESM (`"type": "module"`, `.js` extensions in every import): more changes and harder Jest configuration.

### D-15: Only Prisma may run install scripts
- **What:** The root `package.json` has an `allowScripts` list: the Prisma packages may run their install scripts (they download the query engine); `bcrypt` and `@parcel/watcher` may not.
- **Why:** npm 11+ blocks dependency install scripts by default, because they are a common supply-chain attack vector. `bcrypt` ships prebuilt binaries and works without its script; Prisma needs its engine.
- **Alternative:** Allowing all install scripts (simpler, but less safe).

## Phase 1: Catalogue and orders

### D-16: Approval runs the credit check; a failed rule rejects the order automatically
- **What:** "Approve" runs every credit rule. If all pass, the order becomes `APPROVED`; if any fails, it becomes `REJECTED` with the first failed rule's message as the reason. Staff can also reject manually with their own reason. Both paths store the credit check snapshot.
- **Why:** The project rules say a failed rule must reject the order with a clear reason, and staff should not be able to override the credit check by approving anyway. Manual rejection covers non-credit reasons (e.g. out of stock).
- **Alternative:** Show the result and let staff decide: more flexible, but the credit rules would only be advice.

### D-17: All credit rules run, the rule list is injected
- **What:** `CreditApprovalService` evaluates every rule, not only until the first failure. The rules and their order come from the `CREDIT_RULES` provider in `credit.module.ts`.
- **Why:** The snapshot then explains every rule's result, and adding a rule does not change the service (Open/Closed).
- **Alternative:** Stop at the first failure (slightly less work, but an incomplete explanation).

### D-18: Row lock on `CreditAccount`, plus a status guard when saving
- **What:** The approval transaction first locks the workshop's `CreditAccount` row with a parameterized `SELECT ... FOR UPDATE`, then re-reads the order and calculates the exposure. `OrderRepository.save()` updates the order only if its status is still the one that was read (409 `CONCURRENT_UPDATE` otherwise).
- **Why:** Two approvals for the same workshop run one after the other, so the second one sees the first order as approved and they cannot jointly exceed the limit (tested in `test/orders.e2e-spec.ts`). The status guard also protects against a cancel and an approval of the same order at the same moment.
- **Alternative:** `SERIALIZABLE` isolation with retries: correct, but harder to explain and needs retry logic.

### D-19: The credit module does not depend on the orders module
- **What:** The total of approved, undelivered orders (part of the exposure) is calculated by `OrderRepository` and passed into `CreditApprovalService.check()` by `OrderService`.
- **Why:** `OrdersModule` already imports `CreditModule`; if credit also imported orders, the modules would depend on each other in a cycle.
- **Alternative:** A `forwardRef` circular import (works, but couples the modules both ways).

### D-20: Domain events are published after the transaction commits
- **What:** `OrderApprovedEvent` and `OrderRejectedEvent` are emitted after `TransactionRunner.run()` returns. The audit log is written inside the transaction.
- **Why:** Listeners (notifications in Phase 5) must not react to a decision that is later rolled back. The audit record must be saved together with the decision, or not at all.
- **Alternative:** Emitting inside the transaction (listeners could see uncommitted or rolled-back decisions).

### D-21: Phase 1 implemented the ledger balance and invoice queries
- **What:** `PrismaLedgerEntryRepository` and `PrismaInvoiceRepository` were written in Phase 1 for the existing Phase 0 interfaces, because the credit check needs the ledger balance and overdue invoices. The invoice open amount for the overdue rule is calculated in `credit/domain/overdue.ts`.
- **Why:** The credit check must use real data from the start; the classes are small and follow the Phase 0 interfaces, so the Phase 2 owner can extend them. Agreed in the team before the change.
- **Alternative:** A separate read-only query inside the credit module (no change to other modules, but duplicate data access).

### D-22: The cart is kept in the browser
- **What:** The cart is stored in `localStorage` under a key per user (`ajil_cart:<userId>`, `apps/web/src/pages/orders/cart.ts`) and sent to the server only when the order is placed. `AuthProvider` switches the cart when the logged-in user changes and empties it on logout. The server always takes the current catalogue price.
- **Why:** A cart is not a business record; nothing needs to be audited or shared until the order exists. No database table or API is needed. The per-user key and the logout clean-up stop two users of the same browser from seeing each other's cart.
- **Alternative:** A `Cart` table on the server (survives a browser change, but more code for little benefit).
