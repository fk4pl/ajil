# Software Design Document (SDD): Ajil

How the Ajil supplier trade credit platform is built: architecture, modules, data model, design
patterns, OOP and SOLID, with the UML diagrams. The reasons behind each decision are in
[DECISIONS.md](DECISIONS.md).

## Contents

- [1. Introduction](#1-introduction)
  - [1.1 Purpose](#11-purpose)
  - [1.2 Scope](#12-scope)
  - [1.3 Definitions](#13-definitions)
  - [1.4 References](#14-references)
- [2. Architecture](#2-architecture)
  - [2.1 Layers (backend)](#21-layers-backend)
  - [2.2 Modules](#22-modules)
  - [2.3 Frontend structure](#23-frontend-structure)
- [3. Data model](#3-data-model)
- [4. Design patterns](#4-design-patterns)
  - [4.1 Repository](#41-repository)
  - [4.2 Observer](#42-observer)
  - [4.3 Strategy: credit rules and payment allocation](#43-strategy-credit-rules-and-payment-allocation)
  - [4.4 State: order lifecycle](#44-state-order-lifecycle)
  - [4.5 Factory: LedgerEntryFactory](#45-factory-ledgerentryfactory)
- [5. OOP and SOLID in the code](#5-oop-and-solid-in-the-code)
- [6. Module sections](#6-module-sections)
  - [6.1 Auth](#61-auth)
  - [6.2 Catalogue, orders and credit check](#62-catalogue-orders-and-credit-check)
  - [6.3 Delivery, invoicing and ledger](#63-delivery-invoicing-and-ledger)
  - [6.4 Payments](#64-payments)
  - [6.5 Returns](#65-returns)
  - [6.6 Reminders, notifications and dashboard](#66-reminders-notifications-and-dashboard)
  - [6.7 User management](#67-user-management)
  - [6.8 Quality and security](#68-quality-and-security)

## 1. Introduction

### 1.1 Purpose

This document explains how Ajil is built and where each part is in the code. It turns the
requirements of the [SRS](SRS.md) into a design, so every team member can explain the code. It is
for the instructor, the team and anyone who maintains the code later.

### 1.2 Scope

Ajil is a digital credit ledger between one spare-parts supplier and the repair workshops that buy
from it on account. Workshops order on credit and follow their invoices and statement. The supplier
approves orders after a credit check and records deliveries, payments and returns. A daily job
reminds workshops of invoices that are due soon or overdue.

The document covers the API (`apps/api`), the web app (`apps/web`) and the PostgreSQL database.
Ajil does not lend money and has no real payment or shipping integration; payments and deliveries
are entered by hand (see the SRS).

![Use-case diagram: workshop, supplier staff, supplier admin and the scheduler](uml/use-case.png)

*Figure: use cases by actor (source: [`uml/use-case.puml`](uml/use-case.puml)); the use cases are
described in the SRS.*

### 1.3 Definitions

| Term | Meaning |
|------|---------|
| Kuruş | One hundredth of a Turkish lira. Every amount is stored and calculated as an integer number of kuruş (`Money`) |
| Ledger | The append-only list of `LedgerEntry` rows of a workshop; debits (invoices) are positive, credits (payments, return credits) negative; a reversal has the opposite sign of the entry it reverses |
| Balance | `SUM(LedgerEntry.amount)` of a workshop; never stored |
| Exposure | Ledger balance + approved orders not yet delivered |
| Available credit | Credit limit − exposure |
| Advance | The part of a payment not allocated to any invoice; workshop credit used for later invoices |
| Open amount | Invoice amount − payment allocations − return credit allocations |
| D-nn | A decision in [DECISIONS.md](DECISIONS.md) |

### 1.4 References

- [SRS.md](SRS.md): requirements (FR, NFR), stakeholders and use-case descriptions
- [DECISIONS.md](DECISIONS.md): each significant decision with its reason and alternative
- [TEST_REPORT.md](TEST_REPORT.md): test strategy and results
- [uml/](uml/): PlantUML sources (`*.puml`) and the generated diagrams (`*.png`) shown here
- [README.md](../README.md): installation, running and the user guide

## 2. Architecture

Ajil is a monorepo with two applications:

| Part | Technology | Folder |
|------|------------|--------|
| Backend API | Node.js, TypeScript, NestJS, Prisma, PostgreSQL 16 | `apps/api` |
| Frontend | React, Vite, TypeScript, React Router, TanStack Query, Tailwind CSS | `apps/web` |

In development, Vite forwards `/api` to the API (`apps/web/vite.config.ts`). The browser sees a
single origin, so the httpOnly auth cookie works without cross-site settings.

### 2.1 Layers (backend)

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
| Business calendar | `shared/domain/business-calendar.ts` | "Today" and day counts in Europe/Istanbul (reminders, dashboard) |
| Security headers, cookies | `app.setup.ts` | `helmet` and `cookie-parser`, shared with the integration tests |
| CORS | `main.ts` | CORS restricted to `WEB_ORIGIN` with credentials |
| Configuration check | `common/config/env.validation.ts` | Start-up fails without `DATABASE_URL` / `JWT_SECRET`, or with a weak secret in production (D-53) |
| Rate limiting | `auth/auth.controller.ts` | At most 5 login attempts per minute (`@nestjs/throttler`) |

### 2.2 Modules

| Module | Folder | Responsibility |
|--------|--------|----------------|
| `auth` | `apps/api/src/auth` | Login, logout, current user, password hashing |
| `catalog` | `apps/api/src/catalog` | Products, search, product management |
| `orders` | `apps/api/src/orders` | Cart → order, order states, approval and rejection |
| `credit` | `apps/api/src/credit` | Credit rules, credit accounts, policy versions, limit history |
| `invoicing` | `apps/api/src/invoicing` | Deliveries, automatic invoices, invoice status |
| `ledger` | `apps/api/src/ledger` | Ledger entries, `LedgerEntryFactory`, statement, balance |
| `payments` | `apps/api/src/payments` | Payment recording, FIFO allocation, advances |
| `returns` | `apps/api/src/returns` | Return requests, approval, receipt, return credit |
| `notifications` | `apps/api/src/notifications` | Event notifications (Observer), daily reminder job, reading notifications |
| `reports` | `apps/api/src/reports` | Supplier dashboard, credit account overview (read-only) |
| `users` | `apps/api/src/users` | User management: staff users, new workshops with their credit account and first user (admin only) |

Each module has a `<name>.module.ts`, a controller and a `repositories/` folder with one interface
and injection token per aggregate.

![Class diagram overview: the main class of each module, its pattern and the module dependencies](uml/class.png)

*Figure: overview class diagram, the main class of each module and the dependencies between modules (source: [`uml/class.puml`](uml/class.puml)).*

### 2.3 Frontend structure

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

## 3. Data model

The full schema is in `apps/api/prisma/schema.prisma`.

![Entity-relationship diagram of the database](uml/er.png)

*Figure: entity-relationship diagram (source: [`uml/er.puml`](uml/er.puml)).*

Key rules in the schema:

- **Money:** every amount column is `Int` (kuruş).
- **Append-only ledger:** a database trigger blocks `UPDATE` and `DELETE` on `LedgerEntry`. An
  entry can be reversed only once.
- **Derived values:** there is no balance column and no invoice status column.
- **History:** limit changes, policy versions and allocations are only added, never changed.
- **Who and when:** important records store who created them and when; actions go to `AuditLog`.
- **Explainable decisions:** each order stores a snapshot of its credit check and the policy version.
- **No duplicate reminders:** a unique key on `Notification` stops the daily job from creating the
  same reminder twice.

## 4. Design patterns

| Pattern | Where | In short |
|---------|-------|----------|
| Repository | `apps/api/src/*/repositories/*.repository.ts` | An interface and injection token per aggregate; Prisma implementations next to it |
| Observer | `apps/api/src/shared/events/domain-events.ts`, `apps/api/src/notifications/listeners/` | Services publish domain events; the notification listener subscribes |
| Strategy | `apps/api/src/credit/domain/` (credit rules); `apps/api/src/payments/domain/` (payment allocation) | Three credit rules; FIFO allocation for payments, advances and return credit |
| State | `apps/api/src/orders/domain/` (order lifecycle); `apps/api/src/returns/domain/` (return lifecycle) | One class per status; illegal transitions throw 409 |
| Factory | `apps/api/src/ledger/domain/ledger-entry-factory.ts` | Every ledger entry type with the right sign and reference |

**Class diagrams** (`docs/uml/`, one per module or pattern so each fits on a page):

| Diagram | Shows |
|---------|-------|
| `class.puml` | Overview: the main class of each module, the pattern it uses and the dependencies between modules |
| `class-shared.puml` | `Money`, `DomainError`, business calendar, `TransactionRunner`, audit log, auth and user management |
| `class-credit.puml` | Strategy: `CreditRule` and the three rules, `CreditApprovalService`; policy versions, terms and workshop status |
| `class-orders.puml` | State: `Order`, `OrderState` and its five subclasses, `OrderService` |
| `class-ledger-invoicing.puml` | Factory: `LedgerEntryFactory` and `LedgerEntryDraft`; `Invoice` read model, invoicing and statement |
| `class-payments.puml` | Strategy: `PaymentAllocationStrategy`, `FifoAllocationStrategy`, `PaymentService` |
| `class-returns.puml` | State: `ProductReturn`, `ReturnState` and its subclasses; return credit |
| `class-observer.puml` | Observer: the domain events and `DomainEventNotificationListener` |
| `class-reminders-reports.puml` | Reminder job and service, dashboard calculations |

Classes from other modules appear in a grey "other modules" box with their name only. Each diagram
is shown in the section it belongs to.

### 4.1 Repository

**What:** Each module reads and writes data through repository interfaces. Only the Prisma
implementations use Prisma.

**Where:** each module's `repositories/` folder, e.g. `orders/repositories/order.repository.ts`
(interface) and `auth/repositories/prisma-user.repository.ts` (Prisma implementation).

**Why:** Business logic does not depend on how data is stored, and unit tests use in-memory fakes
instead of a database. Repository methods can join a transaction, so a service can group several
calls.

**Alternative:** Services call Prisma directly. Less code, but the services are hard to unit-test and
tied to one ORM.

### 4.2 Observer

**What:** When something important happens (an order is approved or rejected, an invoice is issued,
a payment or return is recorded), the service publishes an event. A notification listener catches
these events and notifies the workshop's users.

**Where:** event classes in `shared/events/domain-events.ts`; the listener is
`DomainEventNotificationListener` in `notifications/`.

**Why:** The order and payment services don't need to know who gets notified or how. A new reaction
(e.g. e-mail) can be added without changing them (Open/Closed).

**Not used for:** applying advances and return credit. These change balances, so they run inside the
same database transaction instead (see D-31).

**Alternative:** `OrderService` could call `NotificationService` directly, but then orders would
depend on notifications and a failed notification could fail the order.

![Class diagram of the Observer pattern: domain events and the notification listener](uml/class-observer.png)

*Figure: Observer, the domain events and `DomainEventNotificationListener` (source: [`uml/class-observer.puml`](uml/class-observer.puml)).*

### 4.3 Strategy: credit rules and payment allocation

**Credit rules**

**What:** Each credit rule is a small class with the same `CreditRule` interface.
`CreditApprovalService` runs all rules in order, and the order is rejected if any rule fails.

**Where:** the interface in `credit/domain/credit-rule.ts`; `AccountStatusRule`,
`OverdueInvoiceRule` and `CreditLimitRule` in `credit/domain/rules/`.

**Why:** Each rule can be read and tested on its own. A new rule is a new class added to the list in
`credit.module.ts`; the existing code does not change (Open/Closed). All rules run even after one
fails, so the stored snapshot explains the whole decision.

**Alternative:** One method with a chain of `if` statements. Shorter at first, but every new rule
edits the same method and the rules cannot be tested separately.

![Class diagram of the credit rules (Strategy) and credit accounts](uml/class-credit.png)

*Figure: Strategy for credit rules, `CreditRule`, the three rules and `CreditApprovalService` (source: [`uml/class-credit.puml`](uml/class-credit.puml)).*

**Payment allocation**

**What:** A `PaymentAllocationStrategy` spreads a payment over the open invoices. The current
strategy is `FifoAllocationStrategy`: the oldest due date is paid first, and what is left becomes an
advance.

**Where:** `payments/domain/`. `PaymentService` uses it for payments and advances;
`ReturnCreditService` uses it for return credit.

**Why:** How payments are spread is a business policy that may change. A new rule is a new class and
one changed line in `payments.module.ts` (Open/Closed). The strategy is pure calculation, so it is
tested without a database, and payments, advances and return credit always follow the same rule.

**Alternative:** A loop inside the payment service. Shorter, but the rule would be mixed with database
code and could only be tested through the service.

![Class diagram of payment allocation (Strategy)](uml/class-payments.png)

*Figure: Strategy for payment allocation, `PaymentAllocationStrategy`, `FifoAllocationStrategy` and `PaymentService` (source: [`uml/class-payments.puml`](uml/class-payments.puml)).*

### 4.4 State: order lifecycle

**What:** Each order status is a class that extends the abstract `OrderState`. A state allows only
its own transitions; an illegal one (e.g. delivering a rejected order) returns a clear error (409).

**Where:** `orders/domain/order-state.ts`, the five states in `orders/domain/states/`, and the `Order`
class (`orders/domain/order.ts`), which holds its current state.

**Why:** The allowed transitions are in one place per status, not in `if` checks spread over the
services, so every endpoint gives the same error for an illegal move. It also shows inheritance and
polymorphism: the service asks the order to change without knowing which state class answers.

**Alternative:** A table of allowed next statuses, checked in the service. Less code, but a state
cannot have its own behaviour and a new use case can forget the check.

![State diagram of the order lifecycle](uml/state-order.png)

*Figure: order lifecycle states and transitions (source: [`uml/state-order.puml`](uml/state-order.puml)).*

![Class diagram of the order State pattern](uml/class-orders.png)

*Figure: State pattern for orders, `Order`, `OrderState` and its five subclasses (source: [`uml/class-orders.puml`](uml/class-orders.puml)).*

**Return lifecycle.** Returns use the same pattern: `ReturnState` (`returns/domain/return-state.ts`),
its four states in `returns/domain/states/` and the `ProductReturn` class. The most important illegal
move is receiving a return that was not approved: it would credit the workshop for parts the supplier
never agreed to take back.

![State diagram of the return lifecycle](uml/state-return.png)

*Figure: return lifecycle states and transitions (source: [`uml/state-return.puml`](uml/state-return.puml)).*

![Class diagram of the return State pattern and return credit](uml/class-returns.png)

*Figure: State pattern for returns, `ProductReturn`, `ReturnState` and its subclasses, return credit (source: [`uml/class-returns.puml`](uml/class-returns.puml)).*

### 4.5 Factory: `LedgerEntryFactory`

**What:** `LedgerEntryFactory` creates every ledger entry with the right sign. Invoices are positive,
payments and return credits are negative, and a reversal has the opposite sign of the entry it
reverses. Callers always pass a positive amount.

**Where:** `ledger/domain/ledger-entry-factory.ts`. The invoicing, payment and return services use
it, and the ledger repository saves only entries built by the factory.

**Why:** The balance is the sum of all entries, so one wrong sign breaks every balance and credit
check. With the factory, the sign rule is written and tested in one place. Mistakes are corrected
with a reversal entry, so the ledger stays append-only.

**Alternative:** Each service builds its ledger rows itself. Less code at first, but the sign rule
would be repeated in three modules. A subclass per entry type was also possible, but the entries
differ only in data, so one factory is simpler.

![Class diagram of the ledger entry factory, invoices and the statement](uml/class-ledger-invoicing.png)

*Figure: Factory, `LedgerEntryFactory` and `LedgerEntryDraft`, the `Invoice` read model and the statement (source: [`uml/class-ledger-invoicing.puml`](uml/class-ledger-invoicing.puml)).*

## 5. OOP and SOLID in the code

| Principle | Example | How |
|-----------|---------|-----|
| Encapsulation | `Money` (`shared/domain/money.ts`) | Immutable; the amount is private and all arithmetic happens inside the class |
| Single Responsibility | `CreditApprovalService` (`credit/credit-approval.service.ts`) | Only runs the credit check; orders, invoices and payments have their own services |
| Open/Closed | `CreditRule` (`credit/domain/credit-rule.ts`) | A new credit rule is a new class added to the list, without changing the existing code |
| Liskov Substitution | `PrismaUserRepository` (`auth/repositories/prisma-user.repository.ts`) | The in-memory fake in the unit tests replaces it without any change in the service |
| Interface Segregation | `WorkshopLookup` (`payments/repositories/workshop-lookup.repository.ts`) | Payments needs only two read methods, so it uses this small interface instead of a full workshop repository |
| Dependency Inversion | `OrderService` (`orders/order.service.ts`) | Depends on repository interfaces through injection tokens; the concrete classes are chosen in the module |
| Inheritance and polymorphism | `OrderState` (`orders/domain/order-state.ts`) | The five order states extend this abstract class, and the order uses them without knowing which one it has |

The shared classes behind these principles:

![Class diagram of the shared domain classes](uml/class-shared.png)

*Figure: shared classes used by every module (source: [`uml/class-shared.puml`](uml/class-shared.puml)).*

## 6. Module sections

One section per business area: use cases, endpoints, main classes and the sequence diagram of the
main use case.

### 6.1 Auth

| Endpoint | Access | Description |
|----------|--------|-------------|
| `POST /api/auth/login` | Public, rate-limited | Checks email and password, sets the `ajil_token` cookie |
| `POST /api/auth/logout` | Public | Clears the cookie |
| `GET /api/auth/me` | Logged in | Returns the current user |

The JWT holds the user id, role and workshop id. A global guard checks it on every request.

### 6.2 Catalogue, orders and credit check

**Use cases:** browse the catalogue; manage products (supplier); place an order on credit with a
credit preview, or cancel a pending order (workshop); approve with a credit check, or reject with a
reason (supplier).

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

**Main classes:** `Order` and its states (`orders/domain/`), the credit rules (`credit/domain/`).
Order lines keep the price at order time, so later price changes do not affect old orders.

**Credit check:** Approval runs in one transaction. It locks the workshop's credit account row,
calculates the exposure, runs the rules and saves the order with a snapshot of the decision. Because
of the lock, two approvals at the same time cannot together exceed the limit.

![Sequence diagram of the credit-checked order approval](uml/sequence-order-approval.png)

*Figure: order approval with the credit check in one transaction (source: [`uml/sequence-order-approval.puml`](uml/sequence-order-approval.puml)).*

**Data from other modules:** the credit check reads the ledger balance and the open invoices through
the repositories of the ledger and invoicing modules. The `Invoice` class calculates how overdue an
invoice is.

**Screens** (`apps/web/src/pages/`): `catalog/CatalogPage.tsx`, `orders/CartPage.tsx`,
`orders/MyOrdersPage.tsx`, `orders/PendingOrdersPage.tsx` (rule-by-rule credit check),
`catalog/ProductsPage.tsx`.

### 6.3 Delivery, invoicing and ledger

**Use cases:** record a delivery, which issues the invoice and its ledger entry (supplier); list
invoices with their status (both roles); view the account statement with a running balance.

| Endpoint | Access | Description |
|----------|--------|-------------|
| `POST /api/orders/:id/deliver` | Supplier | `{ deliveredAt?, note? }`. Order → `DELIVERED`, creates `Delivery`, `Invoice` and the `INVOICE` ledger entry. 409 unless the order is `APPROVED`; 422 for a delivery date in the future or before the approval |
| `GET /api/invoices?status&workshopId` | Logged in | Workshop: own invoices only; supplier: all, filterable. `status` is the derived status |
| `GET /api/invoices/:id` | Logged in | One invoice with lines, paid, returned and open amount; 403 for another workshop's invoice |
| `GET /api/ledger/statement?workshopId` | Logged in | Workshop: own statement (403 for another workshop); supplier: `workshopId` required (400 otherwise) |

**Why delivery is in the orders module:** delivering is an order transition, like approve and
reject. The orders service runs the transaction and asks invoicing to issue the invoice. The other
way round would create a cycle between the modules.

**Delivery transaction** (`OrderService`):

1. Lock the workshop's credit account row.
2. Move the order to `DELIVERED`; only an approved order allows this (otherwise 409).
3. Save the delivery and the invoice. The due date is the delivery date plus the payment term.
4. Add the `INVOICE` ledger entry through `LedgerEntryFactory`, write the audit log and commit.
5. After the commit, publish the event; the workshop is notified.

The credit exposure does not change on delivery: the amount moves from "approved, not delivered" to
the ledger balance.

![Sequence diagram of a delivery that issues an invoice](uml/sequence-delivery-invoice.png)

*Figure: delivery, automatic invoice and ledger entry (source: [`uml/sequence-delivery-invoice.puml`](uml/sequence-delivery-invoice.puml)).*

**Main classes:**

- `invoicing/domain/invoice.ts`: `Invoice` calculates the open amount and the status (`PAID`,
  `PARTIALLY_PAID`, `OPEN`, `OVERDUE`); neither is stored. The due date is set once, so later term
  changes do not affect it.
- `invoicing/domain/invoice-number.ts`: sequential invoice numbers.
- `ledger/domain/ledger-entry-factory.ts`: the Factory pattern (section 4.5).
- `ledger/domain/statement.ts`: `Statement` sorts the entries and computes the running balance and
  the totals.

**Repositories:** `InvoiceRepository`, `DeliveryRepository`, `LedgerEntryRepository` and
`NotificationRepository`.

**Screens** (`apps/web/src/pages/`): `invoicing/DeliveriesPage.tsx` (supplier),
`invoicing/MyInvoicesPage.tsx` (workshop), `ledger/StatementPage.tsx`.

### 6.4 Payments

**Use cases:** record a payment and pay the oldest open invoices first (supplier); keep an
overpayment as an advance for the next invoice; list payments.

| Endpoint | Access | Description |
|----------|--------|-------------|
| `POST /api/payments` | Supplier | `{ workshopId, amount, method, reference?, receivedAt? }`; `amount` in kuruş (integer ≥ 1). Saves the payment and its allocations, adds the `PAYMENT` ledger entry (−amount). 400 for invalid input, 404 for an unknown workshop, 422 for a date in the future |
| `GET /api/payments?workshopId` | Logged in | Newest first, with allocations and `unallocatedAmount`. Workshop: own payments only (the filter is ignored) |
| `GET /api/payments/:id` | Logged in | One payment; 403 for another workshop's payment |
| `GET /api/payments/workshops` | Supplier | Workshop id and name for the payment form |

**Payment transaction** (`PaymentService`):

1. Refuse a future date (422) or an unknown workshop (404).
2. Lock the workshop's credit account row, so two payments cannot pay the same invoice twice.
3. Spread the amount over the open invoices with `FifoAllocationStrategy` (section 4.3).
4. Save the payment and its allocations, add the `PAYMENT` ledger entry, write the audit log and
   commit.
5. After the commit, publish the event; the workshop is notified.

![Sequence diagram of recording a payment with FIFO allocation](uml/sequence-payment.png)

*Figure: payment recording and FIFO allocation (source: [`uml/sequence-payment.puml`](uml/sequence-payment.puml)).*

**Advances:** the unallocated part of a payment is not stored; it is calculated from the allocations.
When a new invoice is issued, the delivery transaction uses the workshop's advances to pay it. No
ledger entry is added, because no money moves; only the invoice's open amount changes.

**Module dependencies:** `PaymentsModule` uses the ledger, invoicing and credit modules, and
`OrdersModule` uses payments for the delivery. There is no cycle.

**Main classes:** `PaymentAllocationStrategy` and `FifoAllocationStrategy`; amounts are `Money`.

**Repositories:** `PaymentRepository` and `WorkshopLookup` in `payments/repositories/`.

**Screens:** `pages/payments/PaymentsPage.tsx` (supplier). The amount typed in lira is turned into
kuruş as text (`apps/web/src/api/money.ts`), never with floating-point numbers.

### 6.5 Returns

**Use cases:** request a return from an own invoice (workshop); approve, reject and receive returns
(supplier); credit the workshop on receipt; use unused return credit for later invoices.

| Endpoint | Access | Description |
|----------|--------|-------------|
| `POST /api/returns` | Workshop | `{ invoiceId, reason, lines[{ invoiceLineId, quantity }] }`. 400 for invalid input, 403 for another workshop's invoice, 404 for an unknown invoice, 422 `RETURN_QUANTITY_EXCEEDED` |
| `GET /api/returns?status&workshopId` | Logged in | Newest first, with lines, allocations, `appliedCredit` and `unusedCredit`. Workshop: own returns only |
| `GET /api/returns/:id` | Logged in | One return; 403 for another workshop's return |
| `GET /api/returns/invoices/:invoiceId/returnable` | Logged in | Per invoice line: invoiced, already returned, returnable (for the request form) |
| `POST /api/returns/:id/approve` | Supplier | REQUESTED → APPROVED, else 409 |
| `POST /api/returns/:id/reject` | Supplier | `{ reason }`; REQUESTED → REJECTED, else 409 |
| `POST /api/returns/:id/receive` | Supplier | APPROVED → RECEIVED (else 409), `RETURN_CREDIT` ledger entry and credit allocations |

**Quantity rule:** returnable quantity = invoiced quantity − quantity in returns that are not
rejected. A pending request reserves its quantity, and the check runs under the credit account lock,
so two requests cannot together exceed the invoice. The credit uses the invoice price, not today's
price.

**Receipt transaction** (`ReturnService`):

1. Lock the workshop's credit account row.
2. Move the return to `RECEIVED`; only an approved return allows this (otherwise 409).
3. Add the `RETURN_CREDIT` ledger entry through `LedgerEntryFactory`.
4. `ReturnCreditService` gives the credit to the return's own invoice first, then to the other open
   invoices (FIFO).
5. Write the audit log and commit, then publish the event.

![Sequence diagram of receiving a return and allocating its credit](uml/sequence-return.png)

*Figure: return receipt and return credit (source: [`uml/sequence-return.puml`](uml/sequence-return.puml)).*

**Return credit on a paid invoice:** return credit is allocated like a payment. If the return's own
invoice is already paid, the credit pays the oldest other open invoice. What is left is unused credit
(calculated, not stored), and the next invoice uses it. No new ledger entry is written then, because
the `RETURN_CREDIT` entry already exists.

**Module dependencies:** `ReturnsModule` uses invoicing, credit, ledger and payments (only the
allocation strategy), and `OrdersModule` uses returns for the delivery. There is no cycle.

**Main classes:** `ProductReturn` and the `ReturnState` classes.

**Repositories:** `ReturnRepository` in `returns/repositories/`; unit tests use the fake in
`returns/testing/fake-returns.ts`.

**Screens:** `pages/returns/MyReturnsPage.tsx` (workshop), `pages/returns/ReturnsManagementPage.tsx`
(supplier).

### 6.6 Reminders, notifications and dashboard

**Use cases:** create due-soon and overdue reminders every morning or on demand (admin); read
notifications; see the dashboard and the credit usage of each workshop (supplier); manage policy
versions and credit limits (admin).

| Endpoint | Access | Description |
|----------|--------|-------------|
| `GET /api/notifications` | Logged in | The user's own notifications, newest first |
| `PATCH /api/notifications/:id/read` | Logged in | 204; 404 for an unknown id or another user's notification; 400 for a non-UUID |
| `POST /api/notifications/reminders/run` | Admin | Runs the reminder job now; returns `{ date, policyVersion, dueSoonReminderDays, dueSoonInvoices, overdueInvoices, notificationsCreated }` |
| `GET /api/reports/dashboard` | Supplier | Total receivables, advances, overdue amount and count, pending approvals, workshops near their limit |
| `GET /api/reports/credit-accounts` | Supplier | Per workshop: limit, ledger balance, approved not delivered, exposure, available, usage %, near-limit flag |
| `GET /api/credit/policies` | Supplier | Every version, newest first, the one in force marked `active` |
| `POST /api/credit/policies` | Admin | New version; 422 `POLICY_RETROACTIVE` (start in the past) or `POLICY_ORDER` (before the latest version); 400 for invalid values |
| `PATCH /api/credit/accounts/:workshopId/limit` | Admin | `{ newLimit (kuruş), reason }`; 422 `LIMIT_UNCHANGED`, 404 without a credit account |
| `GET /api/credit/accounts/:workshopId/limit-history` | Supplier | Limit changes, newest first, with who changed it |

**Reminder job** (`notifications/reminder.service.ts`):

1. A cron job runs every day at 08:00 Istanbul time. The admin's button runs the same code.
2. It reads the policy in force and all invoices.
3. For each invoice, the `Invoice` class gives the status: paid → no reminder; overdue → an overdue
   reminder; due within N days → a due-soon reminder.
4. One notification is created per workshop user; a unique key stops a repeat on the same day.
5. The run is written to the audit log. A failed run is logged and does not stop the server.

![Sequence diagram of the daily reminder job](uml/sequence-reminder-job.png)

*Figure: daily reminder job (source: [`uml/sequence-reminder-job.puml`](uml/sequence-reminder-job.puml)).*

**Dashboard** (`reports/reports.service.ts`): every figure comes from the ledger and the `Invoice`
class, so it matches the other screens. Total receivables add only positive balances; advances are
shown separately. A workshop is "near the limit" at 80% usage.

![Class diagram of the reminder job and the dashboard calculations](uml/class-reminders-reports.png)

*Figure: reminder job and service, dashboard calculations (source: [`uml/class-reminders-reports.puml`](uml/class-reminders-reports.puml)).*

**Policy versions and terms history** (`credit/credit-policy.service.ts`,
`credit/credit-limit.service.ts`): a policy change is a new version that starts now or later. A limit
or payment term change is saved with a history row. Neither changes existing invoices or their due
dates.

**Workshop status** (`credit/workshop-status.service.ts`): the admin sets `ACTIVE`, `ON_HOLD` or
`BLOCKED` with a reason. Only `AccountStatusRule` reads it.

**Module dependencies:** `NotificationsModule` uses invoicing and credit; `ReportsModule` uses
credit, ledger, orders and invoicing. No module imports them, so there is no cycle.

**Screens:** `pages/notifications/NotificationsPage.tsx`, `pages/reports/DashboardPage.tsx` (with the
admin's **Run reminder job now** button), `pages/credit/WorkshopsPage.tsx`,
`pages/credit/CreditPolicyPage.tsx` and `pages/ledger/StatementPage.tsx` (supplier view).

### 6.7 User management

| Endpoint | Access | Description |
|----------|--------|-------------|
| `GET /api/users` | Admin | Every user with role and workshop, never the password hash |
| `POST /api/users/staff` | Admin | Adds a `SUPPLIER_STAFF` user |
| `POST /api/users/workshops` | Admin | Opens a workshop with its credit account and first login user |

`UserManagementService` (`apps/api/src/users/`) opens a workshop in one transaction: the workshop,
its credit account, the first limit history row and the first user. A used tax number or email
returns 409. Writing users has its own `UserAdminRepository`, so the login's `UserRepository` stays
small (Interface Segregation). Screen: `pages/users/UsersPage.tsx`.

### 6.8 Quality and security

No new business module; this work checks and hardens what exists.

- **Lint and format:** one ESLint config (`eslint.config.mjs`) and Prettier (`.prettierrc.json`) for
  both apps.
- **Security fixes:** too large order totals are refused; login takes the same time for unknown
  emails; the environment is checked at start-up; vulnerable dev dependencies are overridden. The
  integration tests use the same middleware as the real server.
- **Tests:** more unit and integration tests for errors, guards, security headers and cookies, and
  web unit tests. `npm run test:report` also runs the web tests.
- **Documentation:** UML checked against the code, SRS, README user guide, `docs/DEMO_SCRIPT.md`
  and `docs/REQUIREMENTS_CHECKLIST.md`.
