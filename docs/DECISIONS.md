# Decisions

For each significant decision: **what we did, why, and what the alternative was.**
New decisions are added at the end of the relevant section.

## Setup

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

### D-13: Extra libraries added during setup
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

## Catalogue and orders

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
- **Why:** Listeners (notifications in the reminders feature) must not react to a decision that is later rolled back. The audit record must be saved together with the decision, or not at all.
- **Alternative:** Emitting inside the transaction (listeners could see uncommitted or rolled-back decisions).

### D-21: The orders feature implemented the ledger balance and invoice queries
- **What:** `PrismaLedgerEntryRepository` and `PrismaInvoiceRepository` were written in the orders feature for the existing setup interfaces, because the credit check needs the ledger balance and overdue invoices. The invoice open amount for the overdue rule is calculated in `credit/domain/overdue.ts`.
- **Why:** The credit check must use real data from the start; the classes are small and follow the shared repository interfaces, so the invoicing and ledger work can extend them.
- **Alternative:** A separate read-only query inside the credit module (no change to other modules, but duplicate data access).

### D-22: The cart is kept in the browser
- **What:** The cart is stored in `localStorage` under a key per user (`ajil_cart:<userId>`, `apps/web/src/pages/orders/cart.ts`) and sent to the server only when the order is placed. `AuthProvider` switches the cart when the logged-in user changes and empties it on logout. The server always takes the current catalogue price.
- **Why:** A cart is not a business record; nothing needs to be audited or shared until the order exists. No database table or API is needed. The per-user key and the logout clean-up stop two users of the same browser from seeing each other's cart.
- **Alternative:** A `Cart` table on the server (survives a browser change, but more code for little benefit).

## Delivery, invoicing and ledger

### D-23: Recording a delivery is an order endpoint that calls invoicing
- **What:** `POST /api/orders/:id/deliver` lives in the orders module. `OrderService.deliver()` runs the transaction, changes the order state and calls `InvoicingService.issueForDelivery()`, which creates the delivery, the invoice and the ledger entry. Invoicing defines its own input type (`DeliveredOrder`) and does not import anything from orders.
- **Why:** Delivering is an order transition, like approve and reject, so it uses the same State pattern and the same transaction style. The credit module already imports invoicing (for overdue invoices), so if invoicing imported orders the modules would form a cycle (orders → credit → invoicing → orders), which D-19 avoids. The delivery, the order status, the invoice and the ledger entry must be saved together, so an event published after commit could not be used for this step.
- **Alternative:** A `POST /api/deliveries` endpoint in invoicing that reads and updates orders through an interface implemented by the orders module (cleaner module boundary, but more code and harder to explain), or creating the invoice in an event listener (not atomic: the order could be DELIVERED without an invoice).

### D-24: Invoice numbers are "latest + 1" inside the transaction
- **What:** `nextInvoiceNumber()` reads the highest number (`INV-00007`) and adds one. The `number` column is unique; if two deliveries pick the same number at the same moment, the second one fails with `409 CONCURRENT_UPDATE` and the user retries.
- **Why:** Simple to read and explain, and the unique index makes duplicates impossible. Collisions need two deliveries in the same few milliseconds, which is rare for one supplier. Zero padding to five digits keeps text sorting correct up to 99,999 invoices.
- **Alternative:** A PostgreSQL sequence (no collisions, but more raw SQL, which we limit to row locks and the trigger) or a retry loop around the transaction (more code).

### D-25: The due date is fixed when the invoice is issued
- **What:** `dueDate = deliveredAt + paymentTermDays`, where the term is read from the workshop's `CreditAccount` while the account row is locked. The value is stored on the invoice and never recalculated. The delivery date may be entered afterwards, but not in the future and not before the approval.
- **Why:** Rule 6: term, limit and policy changes are not retroactive. An integration test changes the term and checks that the existing invoice keeps its due date while the next invoice uses the new term.
- **Alternative:** Calculating the due date when it is needed from the current term (always "up to date", but an old invoice could suddenly become overdue).

### D-26: The invoicing feature added the first notification listener
- **What:** `DomainEventNotificationListener` (notifications module) reacts to `OrderApproved`, `OrderRejected` and `InvoiceIssued`. The invoicing feature also implemented `PrismaNotificationRepository` for the setup interface and added `createForWorkshopUsers`. The notification screen, read status and the daily reminder job stay in the reminders feature. Agreed in the team before the change.
- **Why:** The Observer pattern needs a real observer to be demonstrable; the events of the orders and invoicing features already existed but nobody listened. The listener is small and the reminder notifications build on it.
- **Alternative:** An audit-log listener only (the audit log is already written inside the transaction, see D-20, so it would duplicate records), or waiting for the reminders feature (the pattern would only exist on paper until then).

### D-27: The delivery waits for its listeners; the approval does not
- **What:** `OrderService.deliver()` publishes `InvoiceIssuedEvent` with `await emitAsync(...)`; the approval still uses `emit(...)`. Listeners catch and log their own errors.
- **Why:** With `emitAsync` the workshop's notification exists when the response is sent, which makes the behaviour predictable and testable. Because the listener never throws, waiting cannot turn a saved delivery into an error. The approval was left unchanged to keep the orders code stable.
- **Alternative:** `emit` everywhere (the integration test would have to poll, as the approval notification test does) or a message queue (far too much for this project).

### D-28: Corrections are possible in the factory, but there is no reversal endpoint
- **What:** `LedgerEntryFactory.reversal()` creates a `REVERSAL` entry with the opposite sign and `reversesEntryId`, and is unit-tested. No API calls it: the delivered system has no use case for correcting a recorded invoice, payment or return (see also D-33).
- **Why:** A reversal only makes sense together with the business document it corrects (a bounced payment, a wrong return): the payment's allocations or the return's credit allocations would have to be undone in the same transaction. Reversing a single entry without changing the invoice or payment would make the invoice open amount and the balance disagree. A correction use case was left out of the project scope; the factory method shows how it would book the entry, and the append-only trigger guarantees that a correction can only ever be a new entry.
- **Alternative:** A generic admin "reverse entry" endpoint now (easy to add, but easy to misuse).

### D-29: An invoice's open amount never goes below zero
- **What:** `Invoice.openAmount` is clamped at zero. If a return is received after the invoice was fully paid, the invoice shows `PAID` with 0 open, and the excess appears as workshop credit in the ledger (the `RETURN_CREDIT` entry makes the balance negative).
- **Why:** The course requirements: "If the invoice is already paid, the excess becomes workshop credit." Credit belongs to the account, not to one invoice; FIFO allocation (payments feature) must never see a negative open amount.
- **Alternative:** Allowing negative open amounts (the same credit would be visible both on the invoice and in the balance).

## Payments

### D-30: A payment locks the same credit account row as approvals and deliveries
- **What:** `PaymentService.record()` starts with `CreditApprovalService.lockAccount(workshopId, tx)` (`SELECT ... FOR UPDATE` on the workshop's `CreditAccount`) before it reads the open invoices. The payments module imports the credit module for this one method.
- **Why:** FIFO reads each invoice's open amount and then writes allocations. Without a lock, two payments recorded at the same moment would both see the same invoice as open and pay it twice (the integration test sends two payments at once and checks that the invoice is paid exactly once and the other payment becomes credit). Using the same row as approval and delivery also orders a payment and a delivery of the same workshop, which matters for advances (D-31). The lock is per workshop, so payments of different workshops do not wait for each other.
- **Alternative:** A separate lock (a new table or an advisory lock: more raw SQL), `SERIALIZABLE` transactions with a retry loop (more code and harder to explain), or a unique/check constraint on allocations (PostgreSQL cannot check "sum of allocations ≤ invoice amount" with a simple constraint).

### D-31: Advances are applied in the delivery transaction, not by an Observer
- **What:** When a workshop has an advance (an earlier payment with an unallocated part) and a new invoice is issued, `OrderService.deliver()` calls `PaymentService.applyAdvances(workshopId, actorId, tx)` inside its own transaction, right after `InvoicingService.issueForDelivery()`. The orders module imports the payments module; payments does not import orders, so there is no cycle.
- **Why not an Observer:** Using the advance is part of keeping balances correct, not an optional side effect like a notification. An `InvoiceIssued` listener runs *after* the delivery has committed, in its own transaction, and by design (D-27) it catches and logs its errors. If it failed, the invoice would stay `OPEN` although the workshop had already paid in advance, the overdue rule could later hold the workshop for an invoice it does not owe, and nothing would retry. In the same transaction, the invoice and its allocations are saved together or not at all, and the account lock the delivery already holds (D-30) protects the allocation from a payment recorded at the same moment.
- **Why in orders, not in invoicing:** the delivery transaction is owned by `OrderService.deliver()` (D-23). Invoicing cannot call payments, because payments needs the invoice repository (invoicing → payments → invoicing would be a cycle).
- **Alternative:** An `InvoiceIssued` listener in the payments module (no change to orders, but not atomic, see above); applying advances only when the next payment arrives (simple, but the new invoice would look unpaid until then); or leaving the advance only in the ledger (the balance would be right but invoice statuses and the overdue rule would be wrong).

### D-32: The advance is derived, and allocations are only ever added
- **What:** There is no "advance" or "credit" column. A payment's unallocated part is `amount − SUM(its allocations)` (`payments/domain/payment-balance.ts`). Using an advance later appends new `PaymentAllocation` rows to the old payment; existing rows are never updated or deleted, and no ledger entry is written for it.
- **Why:** Same idea as the ledger (rules 2 and 3): stored totals can drift, derived ones cannot. The history stays visible (when each part of a payment was applied, also in the `ADVANCE_APPLIED` audit record). No money moves when an advance is used, so the ledger balance must not change; only invoice open amounts do.
- **Alternative:** A `creditBalance` column on the workshop or an `unallocated` column on the payment (faster to read, but it would have to be kept in sync with every allocation), or a "transfer" ledger entry pair for each use of an advance (adds rows that cancel out and make the statement harder to read).

### D-33: No payment correction endpoint yet; return credits are not allocated by payments
- **What:** A recorded payment cannot be changed or cancelled through the API. A wrong or bounced payment would need a `REVERSAL` ledger entry (`LedgerEntryFactory.reversal()`, D-28) together with removing its allocations, which is not built. Also, `applyAdvances()` only spends unallocated *payments*; credit created by a return on an already paid invoice (returns feature) stays as ledger credit.
- **Why:** Reversing a payment changes which invoices are paid; doing it right needs its own use case, permissions and tests, which is outside the payments feature. Keeping the scope small keeps the payments feature explainable. The returns feature decides how return credit is used.
- **Alternative:** Allow deleting a payment (breaks the append-only rule and the audit trail) or a generic reversal endpoint (the ledger and the allocations would disagree).
- **Update (returns feature):** the return credit part is resolved by D-35: return credit is now allocated to invoices like a payment, and unused return credit is applied on delivery. The payment correction part is still open.

### D-34: The payment date may be in the past but not in the future
- **What:** `receivedAt` is optional (default now). A date in the future returns `422 INVALID_PAYMENT_DATE`, the same way a future delivery date does. The ledger entry uses `receivedAt` as its date, so the statement shows the payment when the money arrived.
- **Why:** Staff often record a bank transfer a day or two after it arrived. A future date would let money appear in the statement before it exists. It is a business rule, not a format error, so it is a 422 from the service, not a 400 from the DTO.
- **Alternative:** Always "now" (simpler, but the statement would show the wrong day for late entries).

### D-35: Return credit is allocated to invoices like a payment, also on a paid invoice
- **What:** A new table `ReturnCreditAllocation` (returnId, invoiceId, amount) records which invoice a received return's credit went to. `Invoice.openAmount` is `amount − payment allocations − return credit allocations`. On receipt (`ReturnService.receive()`), in one transaction under the credit account lock, the credit goes first to the return's own invoice (up to what it still owes), then to the workshop's other open invoices, oldest due date first. What is left is unused credit (`return total − SUM(allocations)`, derived, never stored); `OrderService.deliver()` calls `ReturnCreditService.applyToOpenInvoices()` right after `PaymentService.applyAdvances()`, in the delivery transaction. Rows are only ever added. The migration backfills one allocation per already received return to its own invoice, so existing open amounts did not change.
- **Why:** Before, the open amount subtracted only the invoice's own returns and stopped at zero (the open point of D-33). A return on an already paid invoice therefore credited the ledger but no invoice: another invoice stayed `OPEN` or `OVERDUE`, and `OverdueInvoiceRule` could reject the workshop's orders for money it did not owe. Allocating the credit makes the invoices agree with the ledger, the same way payment advances do (D-31, D-32). It is done in the same transaction for the same reason as D-31: it changes balances, so it must not be an Observer that can fail after the commit. The integration test covers exactly this: a seriously overdue invoice blocks an order, a return on a paid invoice pays it in the receipt, the next order is approved with `OverdueInvoiceRule` passed, and the rest of the credit pays part of the next invoice on delivery while the ledger balance changes only by the new invoice.
- **Why own invoice first:** the parts came from that invoice, so the workshop and the supplier expect that invoice to go down first; only the excess is FIFO.
- **Alternative:** Let the open amount go negative and treat negative invoices as credit (no new table, but every sum and status would have to handle negative invoices, and the credit would never reach an overdue invoice); turn the excess into a fake "payment" row (mixes two different documents and confuses the payment list); a `creditBalance` column on the workshop (stored totals can drift, against rule 3).

### D-36: Return credit uses the payment allocation strategy
- **What:** `PaymentsModule` exports the `PAYMENT_ALLOCATION_STRATEGY` token; `ReturnCreditService` injects it. The open-invoice input is built by the shared `toOpenInvoices()` (`payments/domain/open-invoices.ts`), also used by `PaymentService`.
- **Why:** Spreading return credit over open invoices is the same problem as spreading a payment. One strategy means a policy change (e.g. "oldest overdue invoice first") is one line and applies to payments, advances and return credit together; they can never follow different rules.
- **Alternative:** A second `FifoAllocationStrategy` binding in `ReturnsModule` (no import of payments, but two places to change the policy), or a separate "return credit strategy" interface (same method signature, nothing gained).

### D-37: Returns use the State pattern; a pending request reserves its quantity
- **What:** A return's status changes only through `ProductReturn.approve/reject/receive`, each asking a `ReturnState` class (`ReturnRequestedState`, `ReturnApprovedState`, `ReturnRejectedState`, `ReturnReceivedState`), like orders (DESIGN 3.4). Illegal moves return 409 `ILLEGAL_RETURN_TRANSITION`. The returnable quantity counts every return that is not `REJECTED`, and the request is checked under the workshop's credit account lock. `save()` only updates the row if it still has the previous status (409 `CONCURRENT_UPDATE` otherwise).
- **Why:** Same benefits as the order states, and the team explains one pattern twice instead of two different techniques. Counting pending requests stops a workshop from requesting the same parts twice before the first request is decided; the lock makes the check safe when two requests arrive together (tested). The status check in `save()` stops two staff users from approving and rejecting the same request at once.
- **Alternative:** A transition table in the service (less code, but the order module already uses classes); counting only `RECEIVED` returns (simpler, but two pending requests could together exceed the invoiced quantity and the second would only fail, confusingly, at receipt).

### D-38: Return credit uses the invoice price, and no partial receipt
- **What:** A return line's amount is the invoice line's `unitPrice × quantity`, fixed when the request is made. A return is received as a whole; if only some parts arrive, staff reject the request and the workshop requests the parts that did arrive.
- **Why:** The workshop must get back what it was charged, not today's catalogue price. Receiving a whole return keeps the state machine and the credit calculation simple and explainable.
- **Alternative:** Current catalogue price (wrong after a price change); a received quantity per line (more realistic, but needs a partially received state and a second credit calculation).

## Reminders and dashboard

### D-39: Reminders and the dashboard use the Invoice domain class, not a separate SQL calculation
- **What:** The reminder job (`notifications/domain/invoice-reminder.ts`) and the dashboard's overdue amount (`reports/domain/receivables.ts`) load the invoices with their payment and return credit allocations (`InvoiceRepository.findMany`) and ask `Invoice.from(row)` for `status(now)` and `openAmount`. There is no SQL query that computes an open amount or a status.
- **Why:** The open amount must include payments, advances (D-31) and return credit (D-35). That rule already lives in one tested class; a second copy in SQL would sooner or later disagree with it, for example by sending a reminder for an invoice paid by an advance. The integration test checks exactly this case (an advance pays the invoice on delivery; the job then sends no reminder for it), and the dashboard test checks that the overdue amount equals the open amounts on the invoice screen.
- **Alternative:** A `SUM` query with `GROUP BY` over invoices and allocations (faster on very large data, but a second implementation of the rule). With one supplier and a few thousand invoices, loading them is fast enough; if it ever is not, the repository can filter to invoices that are not fully allocated before the domain class decides.

### D-40: "Today" and the cron time are in Europe/Istanbul
- **What:** `shared/domain/business-calendar.ts` gives `businessDate(at)` (the Istanbul calendar date) and `daysBetween()`. The reminder rule counts "due in N days" and builds the dedup key with Istanbul dates. The job is `@Cron('0 8 * * *', { timeZone: 'Europe/Istanbul' })`.
- **Why:** The supplier and the workshops work in Turkey. A server in UTC would think 01:30 in Istanbul is still "yesterday", so a reminder could be one day off and the dedup key would allow a second reminder on the same local day. With the time zone written in the code, the result does not depend on the server's settings. A unit test checks the case where the UTC date and the Istanbul date differ.
- **Alternative:** Use the server's local time (works only if every server is configured for Istanbul) or UTC dates (one day off for three hours every night). `Intl.DateTimeFormat` is built into Node, so no date library was added.

### D-41: Duplicate reminders are stopped by a unique key, not by checking first
- **What:** Each reminder has the key `TYPE:<invoiceId>:<Istanbul date>`. The repository stores it per user (`…:<userId>`, because a workshop can have several users) in the unique `Notification.dedupKey` column and inserts with `skipDuplicates`. The job reports how many notifications were really created (0 on a second run).
- **Why:** The scheduled job and the admin's button can run on the same day, even at the same time. A unique index makes "at most one per invoice, user and day" a database guarantee; "check, then insert" would let two simultaneous runs both pass the check.
- **Alternative:** Query for an existing notification first (race condition, see above) or a "last run date" table (would block the button after the morning run, which is exactly what the demo needs to work).

### D-42: The admin's "run now" button calls the same use case as the scheduler
- **What:** `POST /api/notifications/reminders/run` (admin only) and `ReminderJob.runDaily()` both call `ReminderService.run(actorId)`. The audit log records `REMINDER_JOB_RUN` (actor null) or `REMINDER_JOB_RUN_MANUALLY` (the admin). The cron is disabled when `NODE_ENV=test`; the integration tests start the job through the endpoint.
- **Why:** The demo shows exactly what the morning job does, and both paths are covered by the same tests. Thanks to D-41, pressing the button is always safe.
- **Alternative:** A separate "demo" code path (could behave differently from the real job).

### D-43: "Near the limit" means exposure at or above 80% of the limit
- **What:** `reports/domain/credit-usage.ts`: `NEAR_LIMIT_USAGE_PERCENT = 80`; a workshop is near its limit when `exposure × 100 ≥ limit × 80` and exposure is positive. Exposure uses the same formula as the credit check (ledger balance + approved, not delivered orders), so a workshop with an advance is never flagged.
- **Why:** The team chose 80% as a simple, explainable threshold. Comparing integers avoids rounding. The constant is in one place, so it is easy to change.
- **Alternative:** A fixed amount (e.g. "less than 5,000 TRY available"; unfair to small and large limits alike) or a setting in the credit policy (more flexible, but a schema change for a display-only value).

### D-44: The credit account overview lives in the reports module
- **What:** `GET /api/reports/credit-accounts` (limit, balance, exposure, available, usage per workshop) and the dashboard are served by `ReportsService`, which reads through the credit, ledger, orders and invoicing repositories and owns no table. Changing limits and policies stays in the credit module.
- **Why:** Exposure needs the orders module's `sumApprovedNotDelivered`, and the orders module already imports credit; credit importing orders would be a cycle. Reports is the read side that may depend on everything.
- **Alternative:** Pass the orders total into the credit module through a new interface (more code for the same result) or compute "approved, not delivered" in a credit repository query (a second copy of an orders rule).

### D-45: Policy changes are new versions that cannot start in the past; limit changes are history rows
- **What:** `POST /api/credit/policies` (admin) adds version n+1. `nextPolicyVersion()` (`credit/domain/policy-version.ts`) refuses a start date in the past (`POLICY_RETROACTIVE`) or before the latest version (`POLICY_ORDER`); no endpoint updates or deletes a policy. `PATCH /api/credit/accounts/:workshopId/limit` (admin, with a reason) locks the credit account row, updates the limit and appends a `CreditLimitChange` row in one transaction. Limit changes use a new small `CreditLimitRepository` instead of growing `CreditAccountRepository`.
- **Why:** Rule 6: changes are not retroactive. Every order snapshot names the policy version it used, so old versions must stay as they were. Invoices keep their stored due date, so neither change moves an existing due date (integration test). Taking the same row lock as an approval means an approval running at the same moment uses either the old or the new limit, never a mix. The separate repository keeps the credit check's interface small (Interface Segregation).
- **Alternative:** Edit the policy row in place (past decisions could no longer be explained) or allow a past start date (would change which rules "applied" to decisions already made).

### D-46: Money inputs accept the Turkish format the UI displays
- **What:** `parseLiraToKurus()` (`apps/web/src/api/money.ts`) is the one parser for every money input (credit limit, payment, product price). It accepts "10.000", "10.000,50", "10000" and "10000,50": a dot before exactly three digits groups thousands and a comma separates kuruş. A dot before one or two digits ("125.50") is still read as the decimal point. Anything else (e.g. the English "10,000.50" or three decimals) is refused.
- **Why:** The UI shows amounts as "₺10.000,00", so users type them the same way; "10.000" was being refused. Kuruş never have three digits, so a dot before three digits can only mean thousands and the rule has no ambiguous case. The product form had its own copy of the parser; it now uses the shared one.
- **Alternative:** Accept only plain digits with a comma (simpler, but users copy the displayed format) or a masked input library (an extra dependency for one function).

### D-47: Web unit tests use Node's built-in test runner
- **What:** `apps/web/src/**/*.test.ts` files run with `node --test` (`npm run test:web`, also part of `npm test`). Node strips the TypeScript types itself; the test files are excluded from the web `tsconfig.json`.
- **Why:** The web app had no tests and the only one needed now is for a pure function. Node 22+ ships a test runner, so no new library is needed. Since the quality review, `npm run test:report` runs them too: a small reporter (`apps/web/scripts/json-reporter.mjs`) writes their results in the `jest --json` shape, and their coverage comes from the runner's lcov output.
- **Alternative:** Vitest (the usual choice with Vite, worth adding if component tests are written later) or running web files through the API Jest setup (mixes the two apps' configurations).

### D-48: Notification amounts use `Money.format()`
- **What:** `Money.format()` returns the Turkish display text such as "₺9.430,00", built from the integer digits. Every notification message uses it (reminders, order, invoice, payment and return notifications), and so does the `CreditLimitRule` message, which becomes the rejection reason a workshop sees. Rejection reasons already stored on past orders keep their old text. A unit test checks that it matches `Intl.NumberFormat('tr-TR', { currency: 'TRY' })`, which the web UI uses.
- **Why:** Notification messages are stored text and shown as is, so the server must format them the same way as the rest of the UI. `toString()` ("9430.00") stays for logs and audit data.
- **Alternative:** Store the amount separately and format it in the browser (a schema change) or use `Intl` on the server (same output, but goes through a floating-point division).

### D-49: One ESLint and Prettier setup at the repository root
- **What:** `eslint.config.mjs` (flat config: `@eslint/js` and `typescript-eslint` recommended rules, `react-hooks` rules for `apps/web`, `eslint-config-prettier` last) and `.prettierrc.json` live at the root, with `npm run lint`, `lint:fix`, `format` and `format:check`. Prettier formats code and JSON; Markdown is ignored (`.prettierignore`), along with generated files and migrations.
- **Why:** One configuration for both apps, so every member's code looks the same and reviews show only real changes. `eslint-config-prettier` turns off the style rules that would fight Prettier. Markdown is left out because Prettier pads every table cell, so a one-word change to a document would show up as a rewrite of the whole table.
- **Alternative:** A separate config per app (the NestJS and Vite templates each come with one; the two would drift apart) or type-aware linting (`recommendedTypeChecked`, which finds more but is slower and stricter than this project needs).

### D-50: An order total that does not fit in a money column is refused in the domain
- **What:** `Money.MAX_STORABLE_KURUS` (2,147,483,647, the PostgreSQL `integer` limit) and `Money.isStorable()`. `Order.place()` refuses an order whose total is above it with `ORDER_TOO_LARGE` (422).
- **Why:** Found in the security review. Each DTO limits its own number (price, quantity, number of lines), but their product can exceed 32 bits (50 lines × 10,000 × ₺10,000,000). The database refused such an order, and the client got a 500 `INTERNAL_ERROR` instead of a clear message. The check sits in the domain because only there is the total known.
- **Alternative:** `BigInt` columns (would change every money column and every repository mapping for amounts a parts supplier never reaches) or a lower quantity limit in the DTO (still does not bound the product of price and quantity).

### D-51: Dependency audit: patched Prisma CLI dependencies, dev-only findings accepted
- **What:** `npm audit` (quality review) reported 4 high-severity issues in `effect` and `deepmerge-ts`, which the Prisma CLI (`@prisma/config`) pins to old versions. Root `package.json` `overrides` now pull the patched versions (`effect` ^3.22.6, `deepmerge-ts` ^8.0.2); `prisma validate`, `generate` and `migrate status` still work. `npm audit --omit=dev` reports 0 vulnerabilities. The remaining low and moderate findings are all in development tools (Jest's coverage instrumentation, `@nestjs/cli`, ESLint, through `minimatch`), and their only fix is a major-version change.
- **Why:** None of the remaining packages run in the deployed API or reach the browser bundle, and they only read the project's own files, so the risk is low. An override within the same major version is a small, reversible change; a forced major upgrade (`npm audit fix --force` would install Prisma 7 and move Jest and the Nest CLI) would mean migrating the ORM and test setup at the end of the project.
- **Alternative:** `npm audit fix --force` (breaking upgrades) or ignoring the audit (the high findings had a simple patch).

### D-52: Login checks a password even for an unknown email
- **What:** `AuthService.login()` verifies the password against the user's hash or, for an unknown email, against a dummy hash made once with the same `PasswordHasher`.
- **Why:** Found in the security review. The error message was already the same for both cases, but an unknown email skipped bcrypt and answered about 50–100 ms faster, so the timing still showed which emails have accounts. Now both paths do the same work.
- **Alternative:** Leave it (the login rate limit slows the probing but does not stop it) or add a fixed delay (harder to get right than doing the same work).

### D-53: The server checks its environment at start-up
- **What:** `validateEnv()` (`apps/api/src/common/config/env.validation.ts`) is passed to `ConfigModule.forRoot({ validate })`. It stops start-up if `DATABASE_URL` or `JWT_SECRET` is missing. With `NODE_ENV=production` it also refuses a `JWT_SECRET` shorter than 32 characters or equal to one of the example values.
- **Why:** Found in the security review. Anyone who knows the JWT secret can sign a token for any user and role, and the example secret is in the repository. A clear start-up error is better than a server that runs with a guessable secret. Development and tests keep working with short secrets.
- **Alternative:** A schema library such as Joi (an extra dependency for two variables) or only a note in the README (easy to miss).

### D-54: The login cookie lives exactly as long as the JWT
- **What:** `tokenLifetimeMs()` (`apps/api/src/common/auth/token-lifetime.ts`) converts `JWT_EXPIRES_IN` ("8h", "30m", "1d" or seconds) to milliseconds. The cookie's `maxAge` and the JWT's `expiresIn` both come from that one setting, and `validateEnv()` refuses a value it cannot read. `NODE_ENV` is documented in the README and `.env.example`.
- **Why:** Found in the independent review. The cookie was fixed at 8 hours while the token's lifetime came from the environment, so with `JWT_EXPIRES_IN="1h"` the browser kept sending an expired token for 7 hours and the user saw "session expired" errors instead of being logged out.
- **Alternative:** Use the `ms` package that `jsonwebtoken` uses internally (another direct dependency for a four-unit parser) or a session cookie without `maxAge` (would ignore the configured lifetime).

### D-55: Payment terms: the policy gives the default, the account keeps its own term
- **What:** `CreditPolicy.defaultPaymentTermDays` is the term a **new** credit account starts with (used when an admin creates a workshop, D-57). Each `CreditAccount.paymentTermDays` can then be changed by an admin together with the limit and a reason (`PATCH /api/credit/accounts/:workshopId/limit` with an optional `paymentTermDays`). `CreditLimitChange` keeps the old and new term next to the old and new limit (migration `credit_terms_history`), and the change is audited. Due dates are still `deliveredAt + account.paymentTermDays` at delivery and are stored on the invoice, so changing a term never moves an existing due date. The screen label is "Default payment term for new accounts".
- **Why:** Found in the independent review: the policy's term was stored and shown but nothing used it, and an account's term could only be changed in the database. Workshops negotiate their own terms, so the term belongs to the account; the policy only supplies the starting value. Keeping it in the same history as the limit means one place answers "who changed this workshop's credit terms, when and why".
- **Alternative:** Read the term from the policy at every delivery (one term for everyone, and a policy change would silently change every workshop's next due date) or a separate history table for terms (a second history screen for what is one decision about one account).

### D-56: Admins change a workshop's status with a reason; the reason lives in the audit log
- **What:** `PATCH /api/credit/accounts/:workshopId/status` (admin) with `{ status: ACTIVE | ON_HOLD | BLOCKED, reason }`. `WorkshopStatusService` locks the workshop's credit account row (the same lock as an order approval), refuses an unchanged status (`STATUS_UNCHANGED`, 422), sets the status through a one-method `WorkshopStatusRepository` and writes a `WORKSHOP_STATUS_CHANGED` audit record with the old status, the new status and the reason. The Workshops & credit screen has a status form for admins.
- **Why:** Found in the independent review: nothing could change a workshop's status, so `AccountStatusRule` could never fail in the running system. The status decides whether new orders pass the credit check, so it is changed under the same lock as approvals; orders already approved and existing invoices are left alone. The audit log already records who, when and the data of every significant action, so it is the history of status changes.
- **Alternative:** A separate status history table with its own screen, like the terms history (more to build and explain for a change that is rare), or putting workshops on hold automatically when an invoice passes `maxOverdueDaysBeforeHold` (`OverdueInvoiceRule` already refuses those orders, so an automatic hold would only duplicate it).

### D-57: User management: a new workshop is opened in one transaction
- **What:** A new `users` module for the supplier admin (`/api/users`):
  - `GET /` lists every user, without password hashes.
  - `POST /staff` adds a `SUPPLIER_STAFF` user.
  - `POST /workshops` opens a workshop. In one transaction it creates the `Workshop`, its `CreditAccount` with the first limit, the first row of the credit terms history (0 → limit) and the first `WORKSHOP` login user, and it writes `WORKSHOP_CREATED` and `USER_CREATED` audit records.

  The new account's payment term is the `defaultPaymentTermDays` of the credit policy in force (D-55). A taken email (`EMAIL_TAKEN`) or tax number (`TAX_NUMBER_TAKEN`) returns 409. The service checks for these first, and the repository turns a unique-index violation from a simultaneous request into the same 409. Emails are stored in lower case, as the login reads them, and passwords are hashed with the existing `PasswordHasher` (8–72 characters, because bcrypt reads only 72 bytes). The web app has an admin-only **Users** screen. Writing goes through a separate `UserAdminRepository`, so the login's `UserRepository` stays read-only.
- **Why:** The course requirements give user management to the admin role (SRS §2.2), and the independent review found it missing: users existed only in the seed. Opening a workshop in one transaction means a workshop can never exist without its credit account (the credit check would fail with 404) or without a login. Taking the term from the policy makes the policy's "default term for new accounts" mean something.
- **Alternative:** Separate endpoints for the workshop, the account and the user (three calls, and a half-created workshop if one fails), self-registration for workshops (the supplier must decide on credit first) or editing and deleting users (deleting would break the `createdById` history; left out of scope, like password resets).

### D-58: The account statement downloads as a CSV file built in the browser
- **What:** Both statement screens have a **Download CSV** button. `buildStatementCsv()` (`apps/web/src/pages/ledger/statementCsv.ts`) turns the statement the page has already loaded into CSV with the columns Date (DD.MM.YYYY, from the shared `formatDate`), Description, Debit, Credit and Balance, plus a total row. The file starts with a UTF-8 BOM, uses `;` between columns and writes amounts as `1250,50`. Descriptions are quoted when needed, and one starting with `=`, `+`, `-` or `@` gets a leading `'` so Excel does not run it as a formula. The web `tsconfig.json` allows `.ts` in import paths, so the module can be unit-tested with `node --test` while importing `formatDate`.
- **Why:** Without the BOM, Excel opens a UTF-8 file in the Windows code page and Turkish characters (ş, ğ, ı, İ) are garbled. Turkish Excel uses `,` as the decimal separator, so `;` keeps columns apart and amounts stay numbers. The browser already has every row and the server checks access when it sends them, so no new endpoint or library is needed.
- **Alternative:** A server endpoint that returns `text/csv` (a second copy of the statement logic and another endpoint to authorize), an `.xlsx` library (a new dependency for a five-column table) or comma-separated values (Turkish Excel would put every line in one column).

### D-59: Invoices are printed by the browser, with print CSS
- **What:** A new invoice detail page (`apps/web/src/pages/invoicing/InvoiceDetailPage.tsx`, routes `/invoices/:invoiceId` for workshops and `/supplier/invoices/:invoiceId` for supplier users) reads the existing `GET /api/invoices/:id` and has a **Print** button that calls `window.print()`. Tailwind's `print:` variant hides the sidebar, the header, the back link and the button (`print:hidden`) and removes borders and padding; `index.css` sets the page margin. The printed fields and amounts come from `invoicePrint.ts`, small functions that are unit-tested with `node --test`. Only the workshop name is printed, because the invoice response has no tax number or address and this change was limited to the web app.
- **Why:** The browser's print dialog can already print to paper or save as PDF, so the invoice needs only a clean layout and no new dependency. The server still checks on every request that a workshop can only open its own invoices.
- **Alternative:** A PDF library in the browser (a new dependency and a second layout to maintain), a server-side PDF endpoint (outside the web-only scope and more to secure), or a separate print-only page without the layout (a second route for the same data).

### D-60: The unread badge counts the existing notification list; unknown addresses show a 404 page
- **What:** The sidebar shows the number of unread notifications next to **Notifications** (workshop users only). `useUnreadNotificationCount()` (`apps/web/src/pages/notifications/useUnreadNotificationCount.ts`) reads `GET /api/notifications` under the same TanStack Query key as the Notifications page and counts the entries without `readAt` with `countUnread()` (`unread.ts`, also used by the page). Marking one read already invalidates that key, so the badge updates at once; it also refreshes every 60 seconds. Counts above 99 show as "99+". An address that matches no route now shows `NotFoundPage` inside the layout with a link to the role's home page, instead of a silent redirect; `/` still redirects home, and logged-out users go to the login page first, as for every other screen.
- **Why:** The list endpoint already returns only the user's own notifications, so counting in the browser needs no backend change and cannot get out of step with the page: both read the same cached data. A notification list is short, so the extra data is small. A 404 page tells the user the address was wrong; the old redirect made a mistyped link look like a broken button.
- **Alternative:** A `GET /api/notifications/unread-count` endpoint (smaller response, but a backend change and a second query to keep in step), pushing counts over WebSockets (a new dependency for a number that changes a few times a day), or keeping the redirect for unknown addresses.
