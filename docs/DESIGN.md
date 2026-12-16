# Design Document: Ajil

This document describes the architecture, the modules, the data model and where each design
pattern and OOP/SOLID principle is applied. Each module owner adds their section during their
phase. Decisions and their alternatives are explained in [DECISIONS.md](DECISIONS.md).

## 1. Architecture

Ajil is a monorepo with two applications:

| Part | Technology | Folder |
|------|------------|--------|
| Backend API | Node.js, TypeScript, NestJS, Prisma, PostgreSQL 16 | `apps/api` |
| Frontend | React, Vite, TypeScript, React Router, TanStack Query, Tailwind CSS | `apps/web` |

In development the Vite dev server forwards `/api` to the API (`apps/web/vite.config.ts`), so the
browser talks to a single origin and the httpOnly auth cookie works without cross-site settings.

### 1.1 Layers (backend)

```
HTTP request
   │
   ▼
Controller      HTTP only: DTO validation, guards, calling the service. No business logic.
   │
   ▼
Service         Orchestrates one use case and defines the transaction boundary.
   │
   ├──► Domain        Business rules (Money, Order states, credit rules, ...). No Prisma, no HTTP.
   │
   └──► Repository    Data access behind an interface. Only repositories use Prisma.
```

Cross-cutting parts (`apps/api/src`):

| Part | File(s) | Purpose |
|------|---------|---------|
| Validation | `app.setup.ts` | Global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) |
| Error format | `common/filters/http-exception.filter.ts` | Every error becomes `{ error: { code, message } }`; unknown errors are not leaked |
| Domain errors | `shared/domain/domain-error.ts` | Base class for business rule violations (default HTTP 422) |
| Authentication | `common/guards/jwt-auth.guard.ts` | Global guard; reads the JWT from the `ajil_token` httpOnly cookie |
| Authorization | `common/guards/roles.guard.ts`, `common/decorators/roles.decorator.ts` | Global guard; checks `@Roles(...)` |
| Own-workshop check | `common/auth/workshop-access.ts` | `assertCanAccessWorkshop(user, workshopId)` → 403 |
| Transactions | `shared/persistence/transaction-runner.ts`, `prisma/prisma-transaction-runner.ts` | Services start a transaction without importing Prisma |
| Domain events | `shared/events/domain-events.ts` | Event classes and names (Observer) |
| Audit log | `shared/audit/*` | `AuditLogRepository.record(...)` |
| Security headers, CORS | `main.ts` | `helmet`, CORS restricted to `WEB_ORIGIN` with credentials |
| Rate limiting | `auth/auth.controller.ts` | At most 5 login attempts per minute (`@nestjs/throttler`) |

### 1.2 Modules

| Module | Folder | Phase | Responsibility |
|--------|--------|-------|----------------|
| `auth` | `apps/api/src/auth` | 0 | Login, logout, current user, password hashing |
| `catalog` | `apps/api/src/catalog` | 1 | Products, search, product management |
| `orders` | `apps/api/src/orders` | 1 | Cart → order, order states, approval and rejection |
| `credit` | `apps/api/src/credit` | 1, 5 | Credit rules, credit accounts, policy versions, limit history |
| `invoicing` | `apps/api/src/invoicing` | 2 | Deliveries, automatic invoices, invoice status |
| `ledger` | `apps/api/src/ledger` | 2 | Ledger entries, `LedgerEntryFactory`, statement, balance |
| `payments` | `apps/api/src/payments` | 3 | Payment recording, FIFO allocation, advances |
| `returns` | `apps/api/src/returns` | 4 | Return requests, approval, receipt, return credit |
| `notifications` | `apps/api/src/notifications` | 5 | Daily reminder job, notifications |
| `reports` | `apps/api/src/reports` | 5 | Supplier dashboard |

Each module has a `<name>.module.ts`, a controller, and a `repositories/` folder with its
repository interfaces and injection tokens (created in Phase 0, extended by the owner).

### 1.3 Frontend structure

| Part | File(s) |
|------|---------|
| API client | `apps/web/src/api/client.ts` (fetch with `credentials: 'include'`, `ApiError`) |
| Money display | `apps/web/src/api/money.ts` (kuruş → formatted TRY) |
| Auth state | `apps/web/src/auth/AuthContext.tsx` (`/auth/me`, login, logout) |
| Navigation | `apps/web/src/navigation.ts` (sidebar items per role) |
| Routing | `apps/web/src/App.tsx`, `components/RequireRole.tsx` |
| Layout | `apps/web/src/components/Layout.tsx` |
| Screens | `apps/web/src/pages/<module>/*Page.tsx` |

Route protection in the frontend is only for user experience; the server checks every request.

## 2. Data model

The full schema is in `apps/api/prisma/schema.prisma`; the ER diagram is `docs/uml/er.puml`.

Key rules enforced by the schema:

- **Money:** every amount column is `Int` (kuruş).
- **Append-only ledger:** migration `ledger_append_only` installs a trigger that rejects
  `UPDATE` and `DELETE` on `LedgerEntry`. `reversesEntryId` is unique, so an entry can be
  reversed only once.
- **Derived values:** there is no balance column and no invoice status column.
- **History:** `CreditLimitChange` and versioned `CreditPolicy` rows are only ever added.
- **Who and when:** significant records have `createdById`/`createdAt` (or `decidedById`,
  `deliveredById`, `recordedById`, ...) and actions are written to `AuditLog`.
- **Explainable decisions:** `Order.creditCheckSnapshot` (JSON) and `Order.policyVersion`.
- **Notification de-duplication:** `Notification.dedupKey` is unique (e.g.
  `INVOICE_OVERDUE:<invoiceId>:<date>`), so the daily job cannot create duplicates.

## 3. Design patterns

| Pattern | Where | Status |
|---------|-------|--------|
| Repository | `apps/api/src/*/repositories/*.repository.ts` | Interfaces in Phase 0, implementations per phase |
| Observer | `apps/api/src/shared/events/domain-events.ts`, `apps/api/src/notifications/listeners/` | Events in Phase 0; notification listener in Phase 2; more listeners in Phases 3–5 |
| Strategy | `apps/api/src/credit/domain/` (credit rules); payment allocation | Credit rules done in Phase 1; allocation in Phase 3 |
| State | `apps/api/src/orders/domain/` (order lifecycle) | Done in Phase 1 |
| Factory | `apps/api/src/ledger/domain/ledger-entry-factory.ts` | Done in Phase 2 |

### 3.1 Repository

- **Where:** Each module's `repositories/` folder, e.g. `apps/api/src/orders/repositories/order.repository.ts`
  (interface + `ORDER_REPOSITORY` token) and `apps/api/src/auth/repositories/prisma-user.repository.ts`
  (Prisma implementation). Services inject the interface: `@Inject(USER_REPOSITORY) users: UserRepository`.
- **Why:** Business logic does not depend on how data is stored. Unit tests replace the database with
  in-memory fakes (see `apps/api/src/auth/auth.service.spec.ts`). Methods accept an optional
  transaction client, so a service can combine several calls in one transaction.
- **Alternative:** Calling Prisma from services: less code, but services become hard to unit-test and
  tied to one ORM.

### 3.2 Observer *(events Phase 0, listener Phase 2)*

- **Where:**
  - Subject / events: `apps/api/src/shared/events/domain-events.ts`. Each event is a class that
    extends the abstract `DomainEvent` (`actorId`, `workshopId`, `occurredAt`); event names are
    kept in the `DomainEvents` constant so publishers and listeners cannot drift apart. The
    `EventEmitter2` of `@nestjs/event-emitter` delivers them.
  - Publishers: `OrderService.decide()` publishes `OrderApprovedEvent` / `OrderRejectedEvent`, and
    `OrderService.deliver()` publishes the `InvoiceIssuedEvent` that
    `InvoicingService.issueForDelivery()` returns (`apps/api/src/orders/order.service.ts`).
    Payments (Phase 3) and returns (Phase 4) publish `PaymentRecordedEvent` and `ReturnReceivedEvent`.
  - Observer: `apps/api/src/notifications/listeners/domain-event-notification.listener.ts`
    (`DomainEventNotificationListener`). Its `@OnEvent(...)` methods turn `ORDER_APPROVED`,
    `ORDER_REJECTED` and `INVOICE_ISSUED` into a notification for every user of the workshop
    (`NotificationRepository.createForWorkshopUsers`).
  - Diagram: the `InvoiceIssued` step at the end of `docs/uml/sequence-delivery-invoice.puml`.
- **Rules we follow:**
  - Events are published **after** the transaction commits (D-20), so no listener ever reacts to a
    change that was rolled back. The audit log is *not* a listener: it is written inside the
    transaction, together with the change it describes.
  - A listener never breaks the business action: `DomainEventNotificationListener.notify()` catches
    and logs its own errors, because the order or invoice is already saved.
  - The delivery uses `emitAsync` and waits for the listeners, so the invoice notification exists when
    the HTTP response is sent; the approval keeps the fire-and-forget `emit` (D-27).
- **Why:** The service that approves an order or issues an invoice should not know who is told about it
  or how. The orders module has no dependency on the notifications module: adding the listener (or,
  later, an e-mail listener or the dashboard cache) does not change a single line of the publishers
  (Open/Closed). Each listener can be unit-tested by calling its method with an event object
  (`domain-event-notification.listener.spec.ts`).
- **Alternative:** `OrderService` calls a `NotificationService` directly after each action. Simpler to
  follow, but orders would depend on notifications, every new reaction would edit the order service, and
  a notification failure could fail the order use case.

### 3.3 Strategy: credit rules and payment allocation *(Phase 1, Phase 3)*

**Credit rules (Phase 1)**

- **Where:**
  - Interface: `apps/api/src/credit/domain/credit-rule.ts` (`CreditRule` with `name` and
    `evaluate(context): RuleResult`, plus `CreditCheckContext` and the `CREDIT_RULES` token).
  - Concrete strategies: `apps/api/src/credit/domain/rules/account-status.rule.ts`
    (workshop must be `ACTIVE`), `overdue-invoice.rule.ts` (no open invoice overdue by more than the
    policy's `maxOverdueDaysBeforeHold`), `credit-limit.rule.ts` (`orderTotal ≤ limit − exposure`).
  - Context (the class that uses the strategies): `apps/api/src/credit/credit-approval.service.ts`.
    It builds one `CreditCheckContext` (account, active policy, ledger balance, approved but undelivered
    orders, overdue invoices), runs **every** rule in order and returns a `CreditCheckResult`
    (`apps/api/src/credit/domain/credit-check-result.ts`).
  - Registration: `apps/api/src/credit/credit.module.ts` provides the ordered list under `CREDIT_RULES`.
- **Why:** Each rule is a small class that can be read and unit-tested on its own
  (`rules/credit-rules.spec.ts`). The service only knows the interface, so a new rule (for example a
  maximum single-order size) is a new class plus one line in the module: existing rules and the
  service do not change (Open/Closed). All rules run even after one fails, so the stored snapshot
  explains the decision completely; the rejection reason is the message of the first failed rule.
- **Alternative:** One `checkCredit()` method with a chain of `if` statements. Shorter at first, but
  every new rule edits the same method, rules cannot be tested separately, and the per-rule result
  needed for the snapshot is harder to produce.

**Payment allocation (Phase 3)**

[TO BE COMPLETED BY MODULE OWNER]

### 3.4 State: order lifecycle *(Phase 1)*

- **Where:**
  - Abstract state: `apps/api/src/orders/domain/order-state.ts` (`OrderState` with `approve()`,
    `reject()`, `cancel()`, `deliver()`; each default implementation throws
    `IllegalOrderTransitionError`, a `DomainError` mapped to HTTP 409).
  - Concrete states: `apps/api/src/orders/domain/states/` (`PendingApprovalState`, `ApprovedState`,
    `DeliveredState`, `RejectedState`, `CancelledState`). Each overrides only the transitions it allows
    and returns the next state object.
  - Context: `apps/api/src/orders/domain/order.ts`. The `Order` aggregate holds its current state;
    `approve`, `reject`, `cancel` and `markDelivered` first ask the state for the next state (which
    throws if the move is illegal) and only then record the decision data.
  - `orderStateFor(status)` in `states/order-state-factory.ts` rebuilds the state object from the
    status stored in the database.
  - Diagram: `docs/uml/state-order.puml`.
- **Why:** The allowed transitions live in one place per status instead of `if (status === ...)`
  checks scattered across services. An illegal move (e.g. delivering a rejected order, approving an
  order twice, cancelling an approved order) always fails with the same meaningful error, whichever
  endpoint triggers it. This is also an example of inheritance and polymorphism: the service calls
  `order.approve(...)` without knowing which concrete state class answers.
- **Alternative:** A transition table (`Record<status, allowedNextStatuses>`) checked in the service.
  Less code, but behaviour per state cannot grow (for example, extra checks on delivery), and it is
  easy to forget the check in a new use case.

### 3.5 Factory: `LedgerEntryFactory` *(Phase 2)*

- **Where:**
  - Factory: `apps/api/src/ledger/domain/ledger-entry-factory.ts`. One method per business event:
    `invoice()` (type `INVOICE`, **+amount**, reference `INVOICE`), `payment()` (`PAYMENT`,
    **−amount**, reference `PAYMENT`), `returnCredit()` (`RETURN_CREDIT`, **−amount**, reference
    `RETURN`) and `reversal(original)` (`REVERSAL`, the **opposite sign** of the original, reference
    `LEDGER_ENTRY`, `reversesEntryId` set).
  - Product: `LedgerEntryDraft` (`ledger/domain/ledger-entry-draft.ts`), an unsaved entry with its
    amount as `Money`. `LedgerEntryRepository.append(draft)` is the only way to save an entry, and it
    takes a draft, not raw database input.
  - Client: `InvoicingService.issueForDelivery()` (`apps/api/src/invoicing/invoicing.service.ts`) calls
    `ledgerEntries.invoice(...)`; payments and returns (Phases 3–4) will call `payment()` and
    `returnCredit()`. `LedgerModule` provides and exports the factory.
- **How it prevents mistakes:** callers always pass a **positive** amount and choose the method that
  names what happened; they never write a sign. The factory rejects zero and negative amounts
  (`INVALID_LEDGER_AMOUNT`), so a caller cannot flip the sign by accident. A reversal always adds up to
  zero with the original entry, which keeps the ledger append-only: a mistake is corrected with a new
  entry, never by editing the old one. `ledger-entry-factory.spec.ts` checks each sign and reference.
- **Why:** The balance is `SUM(amount)` (rule 3), so one wrong sign silently breaks every balance, credit
  check and statement. Putting the sign rule in one small class means it is written, reviewed and tested
  in exactly one place, and three modules (invoicing, payments, returns) share it.
- **Alternative:** Each service builds its `LedgerEntry` row itself (`{ type: 'PAYMENT', amount:
  -payment.amount, ... }`). Less code at first, but the sign convention would be repeated in three
  modules owned by different people, and a mistake would only show up as a wrong balance. A subclass per
  entry type was also possible, but the entries differ only in data, not in behaviour, so one factory
  with four methods is simpler.

## 4. OOP and SOLID in the code

| Principle | Where | How |
|-----------|-------|-----|
| Encapsulation | `apps/api/src/shared/domain/money.ts`, `apps/api/src/orders/domain/order.ts`, `apps/api/src/invoicing/domain/invoice.ts` | `Money`: private constructor and field, immutable, arithmetic inside the class. `Order`: private state, changed only through `approve`/`reject`/`cancel`/`markDelivered`. `Invoice`: open amount and status are calculated inside the class and cannot be set from outside |
| Single Responsibility | `auth/auth.service.ts`, `auth/password/bcrypt-password-hasher.ts`, `catalog/catalog.service.ts`, `orders/order.service.ts`, `credit/credit-approval.service.ts`, `invoicing/invoicing.service.ts`, `ledger/ledger.service.ts`, `ledger/domain/ledger-entry-factory.ts` | Login, hashing, catalogue, order use cases, the credit check, invoicing, the statement and building ledger entries are separate classes; each credit rule checks one thing |
| Open/Closed | `shared/events/domain-events.ts`, `notifications/listeners/domain-event-notification.listener.ts`, `credit/credit.module.ts` | The notification listener was added without changing `OrderService`; a new credit rule is a new `CreditRule` class added to the `CREDIT_RULES` list |
| Liskov Substitution | `PrismaUserRepository` / fake in `auth.service.spec.ts`; fakes in `orders/order.service.spec.ts` | Any repository implementation can replace another; any `CreditRule` can stand in the rule list (`credit-approval.service.spec.ts` uses a custom rule) |
| Interface Segregation | `*/repositories/*.repository.ts`, `auth/password/password-hasher.ts`, `credit/domain/credit-rule.ts` | Small interfaces, one per aggregate or concern; `CreditRule` has a single method |
| Dependency Inversion | `auth/auth.module.ts`, `orders/orders.module.ts`, `credit/credit.module.ts`, `invoicing/invoicing.module.ts` | Services depend on tokens (`USER_REPOSITORY`, `ORDER_REPOSITORY`, `CREDIT_RULES`, `INVOICE_REPOSITORY`, `DELIVERY_REPOSITORY`, `LEDGER_ENTRY_REPOSITORY`, `TRANSACTION_RUNNER`, ...); concrete classes are bound in the module. Invoicing defines the `DeliveredOrder` input it needs instead of importing the orders module |
| Inheritance and polymorphism | `shared/events/domain-events.ts`, `shared/domain/domain-error.ts`, `orders/domain/order-state.ts` | Events extend the abstract `DomainEvent`; business errors extend `DomainError`; the five order states extend the abstract `OrderState` |

## 5. Module sections

Each module owner adds a section here: use cases, endpoints, domain classes, patterns, and the
sequence diagram of the main use case.

### 5.1 Auth (Phase 0)

| Endpoint | Access | Description |
|----------|--------|-------------|
| `POST /api/auth/login` | Public, rate-limited | Checks email and password, sets the `ajil_token` cookie |
| `POST /api/auth/logout` | Public | Clears the cookie |
| `GET /api/auth/me` | Logged in | Returns the current user |

The JWT contains the user id, role and workshop id. `JwtAuthGuard` verifies it on every request and
puts the user on `request.user`; controllers read it with `@CurrentUser()`.

### 5.2 Catalogue, orders and credit check (Phase 1)

**Use cases:** browse and search the catalogue; manage products (supplier); keep a cart and place an
order on credit with an available-credit preview; cancel a pending order (workshop); approve with
an automatic credit check, or reject manually with a reason (supplier).

| Endpoint | Access | Description |
|----------|--------|-------------|
| `GET /api/catalog/products?text&brand` | Logged in | Search; workshops see only active products |
| `GET /api/catalog/products/:id` | Logged in | One product (404 for inactive products when asked by a workshop) |
| `POST /api/catalog/products` | Supplier | Create a product (`unitPrice` in kuruş, SKU unique → 409) |
| `PATCH /api/catalog/products/:id` | Supplier | Change name, brand, compatibility, price, active |
| `GET /api/orders/credit-preview` | Workshop | Own limit, ledger balance, approved-not-delivered, exposure, available |
| `POST /api/orders` | Workshop | Place an order (`{ lines: [{ productId, quantity }] }`); prices come from the catalogue |
| `GET /api/orders?status&workshopId` | Logged in | Workshop: own orders only; supplier: all, filterable |
| `GET /api/orders/:id` | Logged in | One order; 403 for another workshop's order |
| `GET /api/orders/:id/credit-check` | Supplier | Dry-run of the credit rules (no lock, nothing saved) for the pending-orders screen |
| `POST /api/orders/:id/approve` | Supplier | Credit-checked approval; a failed rule rejects the order with its reason |
| `POST /api/orders/:id/reject` | Supplier | Manual rejection with `{ reason }` |
| `POST /api/orders/:id/cancel` | Workshop | Cancel own pending order |

**Domain classes:** `Order` and the order states (`orders/domain/`), the credit rules,
`CreditCheckResult` and the overdue calculation (`credit/domain/`). Order lines store the unit price
at order time, so later price changes do not affect existing orders.

**Credit check (approval transaction):** `OrderService.decide()` runs inside one transaction:
lock the workshop's `CreditAccount` row (`SELECT ... FOR UPDATE` in
`credit/repositories/prisma-credit-account.repository.ts`), re-read the order, compute
`exposure = ledger balance + approved orders not yet delivered`, run the rules, change the state,
save the order with `creditCheckSnapshot` (limit, exposure, available, order total, overdue days,
rule results), `policyVersion`, `decidedById`, `decidedAt`, and write the audit log. `save()` only
updates the row if its status is still the one that was read, as a second guard against concurrent
changes. `OrderApprovedEvent` / `OrderRejectedEvent` are published after the commit. The sequence
diagram is `docs/uml/sequence-order-approval.puml`.

**Data from Phase 2 modules:** the credit check needs the ledger balance and the open invoices. Phase
1 added `PrismaLedgerEntryRepository` (`ledger/repositories/`) and `PrismaInvoiceRepository`
(`invoicing/repositories/`) for the existing interfaces, and the ledger and invoicing modules export
them. The invoice open amount used by `OverdueInvoiceRule` is calculated by the `Invoice` domain
class of Phase 2 (`credit/domain/overdue.ts` calls `Invoice.overdueDays()`).

**Screens** (`apps/web/src/pages/`): `catalog/CatalogPage.tsx` (search, brand filter, add to cart),
`orders/CartPage.tsx` (cart in `localStorage`, credit preview, place order),
`orders/MyOrdersPage.tsx` (status, lines, rejection reason, cancel), `orders/PendingOrdersPage.tsx`
(status filter, rule-by-rule credit check, approve, reject with reason), `catalog/ProductsPage.tsx`
(create, edit, activate/deactivate).

### 5.3 Delivery, invoicing and ledger (Phase 2)

**Use cases:** record the delivery of an approved order, which automatically issues the invoice and
adds its ledger entry (supplier); list invoices with their derived status (both roles); view the account
statement with a running balance (workshop, or supplier for any workshop).

| Endpoint | Access | Description |
|----------|--------|-------------|
| `POST /api/orders/:id/deliver` | Supplier | `{ deliveredAt?, note? }`. Order → `DELIVERED`, creates `Delivery`, `Invoice` and the `INVOICE` ledger entry. 409 unless the order is `APPROVED`; 422 for a delivery date in the future or before the approval |
| `GET /api/invoices?status&workshopId` | Logged in | Workshop: own invoices only; supplier: all, filterable. `status` is the derived status |
| `GET /api/invoices/:id` | Logged in | One invoice with lines, paid, returned and open amount; 403 for another workshop's invoice |
| `GET /api/ledger/statement?workshopId` | Logged in | Workshop: own statement (403 for another workshop); supplier: `workshopId` required (400 otherwise) |

**Why the delivery endpoint is in the orders module:** delivering is a transition of the order (State
pattern), like approve and reject. `OrderService.deliver()` owns the transaction and calls
`InvoicingService.issueForDelivery()` for the invoicing part. If invoicing imported the orders module
instead, the modules would form a cycle (orders → credit → invoicing → orders), see D-23.

**Delivery transaction** (`OrderService.deliver()`, sequence diagram
`docs/uml/sequence-delivery-invoice.puml`):

1. Lock the workshop's `CreditAccount` row (same lock as the approval) and read `paymentTermDays`.
2. Re-read the order and call `order.markDelivered(deliveredAt)`: `ApprovedState.deliver()` is the only
   state that allows it; every other state throws `IllegalOrderTransitionError` (409).
3. Save the order (with the status guard from Phase 1).
4. `InvoicingService.issueForDelivery()`: save the `Delivery`; take the next number
   (`nextInvoiceNumber`, `INV-00001` …); `dueDate = Invoice.dueDateFor(deliveredAt, paymentTermDays)`;
   save the invoice with lines copied from the order (prices at order time); build the entry with
   `LedgerEntryFactory.invoice()` (+amount) and append it; write the `INVOICE_ISSUED` audit record.
5. Write the `ORDER_DELIVERED` audit record; commit.
6. After the commit, publish `InvoiceIssuedEvent`; the notification listener tells the workshop.

The credit exposure does not change on delivery: the amount leaves "approved, not delivered" and enters
the ledger balance in the same transaction.

**Domain classes:**

- `invoicing/domain/invoice.ts`: `Invoice` read model. `openAmount = amount − payment allocations −
  credits of RECEIVED returns`, never below zero (an excess return is workshop credit in the ledger).
  `status(now)`: `PAID` if nothing is open, otherwise `OVERDUE` after the due date, otherwise
  `PARTIALLY_PAID` if something was settled, otherwise `OPEN`. Nothing is stored (rule: derived status).
  `dueDateFor()` fixes the due date once, at issue time, so later term or policy changes are not
  retroactive.
- `invoicing/domain/invoice-number.ts`: sequential, zero-padded invoice numbers.
- `ledger/domain/ledger-entry-factory.ts`: the Factory pattern (section 3.5).
- `ledger/domain/statement.ts`: `Statement` orders the entries by date and computes the running
  balance, total debit, total credit and closing balance (= `SUM(amount)`, the same value the credit
  check uses).

**Repositories:** `InvoiceRepository` (extended: `findMany`, `findLatestNumber`, `create`),
`DeliveryRepository` (new), `LedgerEntryRepository.append(draft)`, and `NotificationRepository`
(`createForWorkshopUsers` for the listener; Phase 5 builds the notification screens on it).

**Screens** (`apps/web/src/pages/`): `invoicing/DeliveriesPage.tsx` (supplier: approved orders with
"Record delivery", optional date and note; all invoices with status), `invoicing/MyInvoicesPage.tsx`
(workshop: status filter, open total, lines, paid and returned amounts), `ledger/StatementPage.tsx`
(workshop: date, description, debit, credit, running balance, totals, current balance).
