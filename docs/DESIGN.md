# Software Design Document (SDD): Ajil

Design of the Ajil supplier trade credit platform: architecture, modules, data model, design
patterns, OOP and SOLID, with the UML diagrams. Decisions and their alternatives are explained in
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

This Software Design Document (SDD) describes how Ajil is built: the architecture, the modules, the
data model, the design patterns and where the OOP and SOLID principles are applied. It turns the
requirements of the [SRS](SRS.md) into a design and points to the files that implement it, so that
every team member can explain the code to the instructor and a new developer can find their way.

It is written for the instructor who grades the design, the team members who build and present the
modules, and anyone who maintains the code later.

### 1.2 Scope

Ajil is a web application for the trade credit between one automotive spare-parts supplier and the
repair workshops that buy from it on account: a digital credit ledger. Workshops browse the
catalogue, order on credit and follow their invoices and account statement. The supplier approves
orders after a credit check and records deliveries (which issue invoices), payments and returns. A
daily job reminds workshops of invoices that are due soon or overdue.

This document covers the backend API (`apps/api`), the web application (`apps/web`) and the
PostgreSQL database. It does not cover lending or guaranteeing repayment, or real payment and
shipping integrations: Ajil only keeps the record, and payments and deliveries are entered by hand
(see the SRS for the full scope).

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

In development the Vite dev server forwards `/api` to the API (`apps/web/vite.config.ts`), so the
browser talks to a single origin and the httpOnly auth cookie works without cross-site settings.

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
| `notifications` | `apps/api/src/notifications` | 2, 5 | Event notifications (Observer), daily reminder job, reading notifications |
| `reports` | `apps/api/src/reports` | 5 | Supplier dashboard, credit account overview (read-only) |

Each module has a `<name>.module.ts`, a controller, and a `repositories/` folder with its
repository interfaces and injection tokens (one interface per aggregate, each with its injection token).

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

The full schema is in `apps/api/prisma/schema.prisma`; the ER diagram is `docs/uml/er.puml`.

![Entity-relationship diagram of the database](uml/er.png)

*Figure: entity-relationship diagram (source: [`uml/er.puml`](uml/er.puml)).*

Key rules enforced by the schema:

- **Money:** every amount column is `Int` (kuruş).
- **Append-only ledger:** migration `ledger_append_only` installs a trigger that rejects
  `UPDATE` and `DELETE` on `LedgerEntry`. `reversesEntryId` is unique, so an entry can be
  reversed only once.
- **Derived values:** there is no balance column and no invoice status column.
- **History:** `CreditLimitChange` and versioned `CreditPolicy` rows are only ever added; so are
  `PaymentAllocation` and `ReturnCreditAllocation` rows (an invoice's open amount is derived from them).
- **Who and when:** significant records have `createdById`/`createdAt` (or `decidedById`,
  `deliveredById`, `recordedById`, ...) and actions are written to `AuditLog`.
- **Explainable decisions:** `Order.creditCheckSnapshot` (JSON) and `Order.policyVersion`.
- **Notification de-duplication:** `Notification.dedupKey` is unique (e.g.
  `INVOICE_OVERDUE:<invoiceId>:<Istanbul date>:<userId>`), so the daily job cannot create duplicates.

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
is shown in the section it belongs to: the pattern diagrams below, `class-shared` in section 5 and
`class-reminders-reports` in section 6.6.

### 4.1 Repository

- **Where:** Each module's `repositories/` folder, e.g. `apps/api/src/orders/repositories/order.repository.ts`
  (interface + `ORDER_REPOSITORY` token) and `apps/api/src/auth/repositories/prisma-user.repository.ts`
  (Prisma implementation). Services inject the interface: `@Inject(USER_REPOSITORY) users: UserRepository`.
- **Why:** Business logic does not depend on how data is stored. Unit tests replace the database with
  in-memory fakes (see `apps/api/src/auth/auth.service.spec.ts`). Methods accept an optional
  transaction client, so a service can combine several calls in one transaction.
- **Alternative:** Calling Prisma from services: less code, but services become hard to unit-test and
  tied to one ORM.

### 4.2 Observer

- **Where:**
  - Subject / events: `apps/api/src/shared/events/domain-events.ts`. Each event is a class that
    extends the abstract `DomainEvent` (`actorId`, `workshopId`, `occurredAt`); event names are
    kept in the `DomainEvents` constant so publishers and listeners cannot drift apart. The
    `EventEmitter2` of `@nestjs/event-emitter` delivers them.
  - Publishers: `OrderService.decide()` publishes `OrderApprovedEvent` / `OrderRejectedEvent`, and
    `OrderService.deliver()` publishes the `InvoiceIssuedEvent` that
    `InvoicingService.issueForDelivery()` returns (`apps/api/src/orders/order.service.ts`).
    `PaymentService.record()` publishes `PaymentRecordedEvent` (
    `apps/api/src/payments/payment.service.ts`); `ReturnService.approve()/reject()` publish
    `ReturnDecidedEvent` and `ReturnService.receive()` publishes `ReturnReceivedEvent` (
    `apps/api/src/returns/return.service.ts`).
  - Observer: `apps/api/src/notifications/listeners/domain-event-notification.listener.ts`
    (`DomainEventNotificationListener`). Its `@OnEvent(...)` methods turn `ORDER_APPROVED`,
    `ORDER_REJECTED`, `INVOICE_ISSUED`, `PAYMENT_RECORDED`, `RETURN_DECIDED` and `RETURN_RECEIVED` into a
    notification for every user of the workshop
    (`NotificationRepository.createForWorkshopUsers`).
  - Diagram: the `InvoiceIssued` step at the end of `docs/uml/sequence-delivery-invoice.puml` and the
    `PaymentRecorded` step in `docs/uml/sequence-payment.puml`, and the `ReturnDecided` /
    `ReturnReceived` steps in `docs/uml/sequence-return.puml`.
- **What is deliberately *not* an observer:** applying a workshop's advance or unused return credit to
  a new invoice, and allocating the credit of a received return. They change invoice balances, so they
  must commit or roll back with the invoice or the return; they run inside the delivery or receipt
  transaction instead (D-31, D-35). Observers are only used for reactions that may fail without making the
  data wrong (notifications). The daily reminders are not observers either: nothing *happens* that
  could publish an event; they depend on the date, so a scheduled job starts them (section 6.6).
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

![Class diagram of the Observer pattern: domain events and the notification listener](uml/class-observer.png)

*Figure: Observer, the domain events and `DomainEventNotificationListener` (source: [`uml/class-observer.puml`](uml/class-observer.puml)).*

### 4.3 Strategy: credit rules and payment allocation

**Credit rules**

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

![Class diagram of the credit rules (Strategy) and credit accounts](uml/class-credit.png)

*Figure: Strategy for credit rules, `CreditRule`, the three rules and `CreditApprovalService` (source: [`uml/class-credit.puml`](uml/class-credit.puml)).*

**Payment allocation**

- **Where:**
  - Interface: `apps/api/src/payments/domain/payment-allocation-strategy.ts`
    (`PaymentAllocationStrategy` with `allocate(amount, openInvoices): AllocationPlan`, the
    `OpenInvoice` and `AllocationPlan` types and the `PAYMENT_ALLOCATION_STRATEGY` token).
  - Concrete strategy: `apps/api/src/payments/domain/fifo-allocation.strategy.ts`
    (`FifoAllocationStrategy`). It sorts the open invoices by due date (then issue date, then number, so
    the result is always the same), gives each one `min(remaining, openAmount)` and returns what is
    left as `remainder`. Paid invoices are skipped; a zero or negative amount is refused. It does not
    change its input and knows nothing about the database.
  - Context (the class that uses the strategy): `apps/api/src/payments/payment.service.ts`.
    `record()` calls it with the new payment; `applyAdvances()` calls it once per earlier payment that
    still has an unallocated part (oldest payment first), when a new invoice is issued.
  - Registration: `apps/api/src/payments/payments.module.ts`:
    `{ provide: PAYMENT_ALLOCATION_STRATEGY, useClass: FifoAllocationStrategy }`.
- **Why:** FIFO is the rule the supplier uses today, but how a payment is spread is a business policy
  that may change: for example, the workshop may name the invoice it pays, or the oldest *overdue*
  invoice may come first. With a strategy, such a rule is a new class and one changed line in the
  module; `PaymentService`, the repositories and the existing strategy do not change (Open/Closed). The
  rule is pure calculation with `Money`, so `fifo-allocation.strategy.spec.ts` tests every case
  (exact, partial, several invoices, overpayment, ties, paid invoices, invalid amount) without a
  database. The same strategy is reused for advances, so a payment and a later use of its advance can
  never follow different rules. Return credit reuses it too: `PaymentsModule` exports the
  `PAYMENT_ALLOCATION_STRATEGY` token and `ReturnCreditService` injects it, so changing the rule in one
  line changes it for payments, advances and return credit together (D-36).
- **Alternative:** A loop inside `PaymentService.record()`. Shorter, but the allocation rule would be
  mixed with transactions and repositories, could only be tested through the service, and changing the
  rule would mean editing the service (and the advance code next to it).

![Class diagram of payment allocation (Strategy)](uml/class-payments.png)

*Figure: Strategy for payment allocation, `PaymentAllocationStrategy`, `FifoAllocationStrategy` and `PaymentService` (source: [`uml/class-payments.puml`](uml/class-payments.puml)).*

### 4.4 State: order lifecycle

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

![State diagram of the order lifecycle](uml/state-order.png)

*Figure: order lifecycle states and transitions (source: [`uml/state-order.puml`](uml/state-order.puml)).*

![Class diagram of the order State pattern](uml/class-orders.png)

*Figure: State pattern for orders, `Order`, `OrderState` and its five subclasses (source: [`uml/class-orders.puml`](uml/class-orders.puml)).*

**Return lifecycle.** The same pattern, so both lifecycles are explained the same way:

- Abstract state `apps/api/src/returns/domain/return-state.ts` (`ReturnState` with `approve()`,
  `reject()`, `receive()`; default: throw `IllegalReturnTransitionError`, HTTP 409).
- Concrete states in `apps/api/src/returns/domain/states/`: `ReturnRequestedState` (approve → APPROVED,
  reject → REJECTED), `ReturnApprovedState` (receive → RECEIVED), `ReturnRejectedState` and
  `ReturnReceivedState` (final). `returnStateFor(status)` rebuilds the state from the database.
- Context: `apps/api/src/returns/domain/product-return.ts` (`ProductReturn`; named so because `Return`
  is the Prisma model). `approve`, `reject` and `receive` ask the state first, then record who and when.
- Diagram: `docs/uml/state-return.puml`. The most important illegal move is receiving a return that was
  not approved: it would credit the workshop for parts the supplier never agreed to take back.

![State diagram of the return lifecycle](uml/state-return.png)

*Figure: return lifecycle states and transitions (source: [`uml/state-return.puml`](uml/state-return.puml)).*

![Class diagram of the return State pattern and return credit](uml/class-returns.png)

*Figure: State pattern for returns, `ProductReturn`, `ReturnState` and its subclasses, return credit (source: [`uml/class-returns.puml`](uml/class-returns.puml)).*

### 4.5 Factory: `LedgerEntryFactory`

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
    `ledgerEntries.invoice(...)`; `PaymentService.record()` calls `payment()` and
    `ReturnService.receive()` calls `returnCredit()`. `LedgerModule` provides and exports the factory.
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

![Class diagram of the ledger entry factory, invoices and the statement](uml/class-ledger-invoicing.png)

*Figure: Factory, `LedgerEntryFactory` and `LedgerEntryDraft`, the `Invoice` read model and the statement (source: [`uml/class-ledger-invoicing.puml`](uml/class-ledger-invoicing.puml)).*

## 5. OOP and SOLID in the code

| Principle | Where | How |
|-----------|-------|-----|
| Encapsulation | `apps/api/src/shared/domain/money.ts`, `apps/api/src/orders/domain/order.ts`, `apps/api/src/returns/domain/product-return.ts`, `apps/api/src/invoicing/domain/invoice.ts` | `Money`: private constructor and field, immutable, arithmetic inside the class. `Order`: private state, changed only through `approve`/`reject`/`cancel`/`markDelivered`. `ProductReturn`: private state, changed only through `approve`/`reject`/`receive`; the line amounts are computed from the invoice price inside `request()`. `Invoice`: open amount and status are calculated inside the class and cannot be set from outside |
| Single Responsibility | `auth/auth.service.ts`, `auth/password/bcrypt-password-hasher.ts`, `catalog/catalog.service.ts`, `orders/order.service.ts`, `credit/credit-approval.service.ts`, `invoicing/invoicing.service.ts`, `ledger/ledger.service.ts`, `ledger/domain/ledger-entry-factory.ts`, `payments/payment.service.ts`, `payments/domain/fifo-allocation.strategy.ts`, `returns/return.service.ts`, `returns/return-credit.service.ts`, `notifications/reminder.service.ts`, `notifications/reminder.job.ts`, `notifications/notification.service.ts`, `credit/credit-policy.service.ts`, `credit/credit-limit.service.ts`, `reports/reports.service.ts` | Login, hashing, catalogue, order use cases, the credit check, invoicing, the statement, building ledger entries, payment use cases, the allocation rule, return use cases and where return credit goes are separate classes; each credit rule checks one thing. The reminder use case, *when* it runs (the cron job), reading notifications, policy versions, limit changes and the read-only figures are separate classes too |
| Open/Closed | `shared/events/domain-events.ts`, `notifications/listeners/domain-event-notification.listener.ts`, `credit/credit.module.ts`, `payments/payments.module.ts` | The notification listener was added without changing `OrderService`; a new credit rule is a new `CreditRule` class added to the `CREDIT_RULES` list; a new allocation rule is a new `PaymentAllocationStrategy` bound to `PAYMENT_ALLOCATION_STRATEGY` |
| Liskov Substitution | `PrismaUserRepository` / fake in `auth.service.spec.ts`; fakes in `orders/order.service.spec.ts` | Any repository implementation can replace another; any `CreditRule` can stand in the rule list (`credit-approval.service.spec.ts` uses a custom rule) |
| Interface Segregation | `*/repositories/*.repository.ts`, `auth/password/password-hasher.ts`, `credit/domain/credit-rule.ts`, `payments/domain/payment-allocation-strategy.ts`, `payments/repositories/workshop-lookup.repository.ts` | Small interfaces, one per aggregate or concern; `CreditRule` and `PaymentAllocationStrategy` have a single method; payments reads workshops through a two-method `WorkshopLookup` instead of a full workshop repository; limit changes have their own `CreditLimitRepository` (`credit/repositories/credit-limit.repository.ts`), so the credit check's `CreditAccountRepository` does not grow |
| Dependency Inversion | `auth/auth.module.ts`, `orders/orders.module.ts`, `credit/credit.module.ts`, `invoicing/invoicing.module.ts`, `payments/payments.module.ts`, `notifications/notifications.module.ts`, `reports/reports.module.ts` | Services depend on tokens (`USER_REPOSITORY`, `ORDER_REPOSITORY`, `CREDIT_RULES`, `INVOICE_REPOSITORY`, `DELIVERY_REPOSITORY`, `LEDGER_ENTRY_REPOSITORY`, `PAYMENT_REPOSITORY`, `PAYMENT_ALLOCATION_STRATEGY`, `TRANSACTION_RUNNER`, ...); concrete classes are bound in the module. Invoicing defines the `DeliveredOrder` input it needs instead of importing the orders module |
| Inheritance and polymorphism | `shared/events/domain-events.ts`, `shared/domain/domain-error.ts`, `orders/domain/order-state.ts`, `returns/domain/return-state.ts` | Events extend the abstract `DomainEvent`; business errors extend `DomainError`; the five order states extend the abstract `OrderState`; the four return states extend the abstract `ReturnState` |

The shared domain classes behind these principles (`Money`, `DomainError`, the business calendar,
`TransactionRunner`, the audit log, auth and user management):

![Class diagram of the shared domain classes](uml/class-shared.png)

*Figure: shared classes used by every module (source: [`uml/class-shared.puml`](uml/class-shared.puml)).*

## 6. Module sections

One section per business area: use cases, endpoints, domain classes, patterns, and the sequence
diagram of the main use case.

### 6.1 Auth

| Endpoint | Access | Description |
|----------|--------|-------------|
| `POST /api/auth/login` | Public, rate-limited | Checks email and password, sets the `ajil_token` cookie |
| `POST /api/auth/logout` | Public | Clears the cookie |
| `GET /api/auth/me` | Logged in | Returns the current user |

The JWT contains the user id, role and workshop id. `JwtAuthGuard` verifies it on every request and
puts the user on `request.user`; controllers read it with `@CurrentUser()`.

### 6.2 Catalogue, orders and credit check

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

![Sequence diagram of the credit-checked order approval](uml/sequence-order-approval.png)

*Figure: order approval with the credit check in one transaction (source: [`uml/sequence-order-approval.puml`](uml/sequence-order-approval.puml)).*

**Data from the ledger and invoicing modules:** the credit check needs the ledger balance and the
open invoices. `PrismaLedgerEntryRepository` (`ledger/repositories/`) and `PrismaInvoiceRepository`
(`invoicing/repositories/`) implement the shared interfaces, and the ledger and invoicing modules
export them. The invoice open amount used by `OverdueInvoiceRule` is calculated by the `Invoice`
domain class (`credit/domain/overdue.ts` calls `Invoice.overdueDays()`).

**Screens** (`apps/web/src/pages/`): `catalog/CatalogPage.tsx` (search, brand filter, add to cart),
`orders/CartPage.tsx` (cart in `localStorage`, credit preview, place order),
`orders/MyOrdersPage.tsx` (status, lines, rejection reason, cancel), `orders/PendingOrdersPage.tsx`
(status filter, rule-by-rule credit check, approve, reject with reason), `catalog/ProductsPage.tsx`
(create, edit, activate/deactivate).

### 6.3 Delivery, invoicing and ledger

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
3. Save the order (with the status guard of the approval).
4. `InvoicingService.issueForDelivery()`: save the `Delivery`; take the next number
   (`nextInvoiceNumber`, `INV-00001` …); `dueDate = Invoice.dueDateFor(deliveredAt, paymentTermDays)`;
   save the invoice with lines copied from the order (prices at order time); build the entry with
   `LedgerEntryFactory.invoice()` (+amount) and append it; write the `INVOICE_ISSUED` audit record.
5. Write the `ORDER_DELIVERED` audit record; commit.
6. After the commit, publish `InvoiceIssuedEvent`; the notification listener tells the workshop.

The credit exposure does not change on delivery: the amount leaves "approved, not delivered" and enters
the ledger balance in the same transaction.

![Sequence diagram of a delivery that issues an invoice](uml/sequence-delivery-invoice.png)

*Figure: delivery, automatic invoice and ledger entry (source: [`uml/sequence-delivery-invoice.puml`](uml/sequence-delivery-invoice.puml)).*

**Domain classes:**

- `invoicing/domain/invoice.ts`: `Invoice` read model. `openAmount = amount − payment allocations −
  return credit allocations` (allocations rather than "the invoice's own received returns", so credit from a return on another invoice counts too; D-35). Allocations
  never exceed the open amount; the clamp at zero is only a safety net.
  `status(now)`: `PAID` if nothing is open, otherwise `OVERDUE` after the due date, otherwise
  `PARTIALLY_PAID` if something was settled, otherwise `OPEN`. Nothing is stored (rule: derived status).
  `dueDateFor()` fixes the due date once, at issue time, so later term or policy changes are not
  retroactive.
- `invoicing/domain/invoice-number.ts`: sequential, zero-padded invoice numbers.
- `ledger/domain/ledger-entry-factory.ts`: the Factory pattern (section 4.5).
- `ledger/domain/statement.ts`: `Statement` orders the entries by date and computes the running
  balance, total debit, total credit and closing balance (= `SUM(amount)`, the same value the credit
  check uses).

**Repositories:** `InvoiceRepository` (extended: `findMany`, `findLatestNumber`, `create`),
`DeliveryRepository` (new), `LedgerEntryRepository.append(draft)`, and `NotificationRepository`
(`createForWorkshopUsers` for the listener; the notification screens build on it).

**Screens** (`apps/web/src/pages/`): `invoicing/DeliveriesPage.tsx` (supplier: approved orders with
"Record delivery", optional date and note; all invoices with status), `invoicing/MyInvoicesPage.tsx`
(workshop: status filter, open total, lines, paid and returned amounts), `ledger/StatementPage.tsx`
(workshop: date, description, debit, credit, running balance, totals, current balance).

### 6.4 Payments

**Use cases:** record a payment received from a workshop, which is allocated to its open invoices
oldest due date first (supplier); keep any overpayment as workshop credit (advance) and use it
automatically for the next invoice; list and read payments (supplier: all; workshop: own, API only).

| Endpoint | Access | Description |
|----------|--------|-------------|
| `POST /api/payments` | Supplier | `{ workshopId, amount, method, reference?, receivedAt? }`; `amount` in kuruş (integer ≥ 1). Saves the payment and its allocations, adds the `PAYMENT` ledger entry (−amount). 400 for invalid input, 404 for an unknown workshop, 422 for a date in the future |
| `GET /api/payments?workshopId` | Logged in | Newest first, with allocations and `unallocatedAmount`. Workshop: own payments only (the filter is ignored) |
| `GET /api/payments/:id` | Logged in | One payment; 403 for another workshop's payment |
| `GET /api/payments/workshops` | Supplier | Workshop id and name for the payment form |

**Payment transaction** (`PaymentService.record()`, sequence diagram `docs/uml/sequence-payment.puml`):

1. Refuse a future `receivedAt` (422) and an unknown workshop (404).
2. Lock the workshop's `CreditAccount` row with `CreditApprovalService.lockAccount()`: the same lock as
   approval and delivery, so two payments (or a payment and a delivery) of one workshop run one after the
   other and cannot allocate the same open amount twice (D-30).
3. Read the workshop's invoices; each open amount comes from the `Invoice` read model.
4. `FifoAllocationStrategy.allocate(amount, openInvoices)` → allocations and remainder (section 4.3).
5. Save the `Payment` with its `PaymentAllocation` rows; build the entry with
   `LedgerEntryFactory.payment()` (−amount) and append it; write the `PAYMENT_RECORDED` audit record
   (with the allocations and the unallocated amount); commit.
6. After the commit, publish `PaymentRecordedEvent`; the notification listener tells the workshop how
   much was recorded and how much was kept as credit.

![Sequence diagram of recording a payment with FIFO allocation](uml/sequence-payment.png)

*Figure: payment recording and FIFO allocation (source: [`uml/sequence-payment.puml`](uml/sequence-payment.puml)).*

**Advances:** the unallocated part of a payment is not stored; it is `amount − SUM(allocations)`
(`payments/domain/payment-balance.ts`). The ledger already holds the whole payment, so the balance shows
the credit (it goes below zero when nothing is owed). When an invoice is issued,
`OrderService.deliver()` calls `PaymentService.applyAdvances(workshopId, actorId, tx)` **in the delivery
transaction**, right after `InvoicingService.issueForDelivery()`. It runs the same strategy for each
payment with an unallocated part (oldest first), appends new `PaymentAllocation` rows and writes an
`ADVANCE_APPLIED` audit record. No ledger entry is added: no money moves, only the invoice's open amount
and status change. The invoice and the use of the advance are saved together or not at all (D-31).
Allocation rows are only ever added, never changed (D-32).

**Module dependencies:** `PaymentsModule` imports `LedgerModule` (factory, ledger repository),
`InvoicingModule` (invoice repository) and `CreditModule` (account lock), and exports `PaymentService`.
`OrdersModule` imports `PaymentsModule` for the delivery. There is no cycle, because none of the modules
payments imports depends on orders.

**Domain classes:** `PaymentAllocationStrategy` and `FifoAllocationStrategy` (Strategy pattern),
`unallocatedAmount()`; amounts are `Money` throughout.

**Repositories:** `PaymentRepository` (`create` with allocations, `addAllocations`, `findById`,
`findMany`, `findByWorkshop`) and `WorkshopLookup` (read-only id and name), with Prisma implementations
in `payments/repositories/`.

**Screens** (`apps/web/src/pages/payments/`): `PaymentsPage.tsx` (supplier: choose a workshop, see its
open invoices in the order they will be paid, record a payment with amount in TRY, method, reference and
optional date; the result shows each allocation and the credit kept; recent payments with their
allocations). The amount typed in lira is turned into kuruş as text (`parseLiraToKurus` in
`apps/web/src/api/money.ts`), never through floating-point arithmetic.

### 6.5 Returns

**Use cases:** request a return of parts from an own invoice (workshop); approve or reject a request,
record that the parts were received (supplier); credit the workshop on receipt; apply unused return credit
to later invoices; list and read returns (supplier: all; workshop: own).

| Endpoint | Access | Description |
|----------|--------|-------------|
| `POST /api/returns` | Workshop | `{ invoiceId, reason, lines[{ invoiceLineId, quantity }] }`. 400 for invalid input, 403 for another workshop's invoice, 404 for an unknown invoice, 422 `RETURN_QUANTITY_EXCEEDED` |
| `GET /api/returns?status&workshopId` | Logged in | Newest first, with lines, allocations, `appliedCredit` and `unusedCredit`. Workshop: own returns only |
| `GET /api/returns/:id` | Logged in | One return; 403 for another workshop's return |
| `GET /api/returns/invoices/:invoiceId/returnable` | Logged in | Per invoice line: invoiced, already returned, returnable (for the request form) |
| `POST /api/returns/:id/approve` | Supplier | REQUESTED → APPROVED, else 409 |
| `POST /api/returns/:id/reject` | Supplier | `{ reason }`; REQUESTED → REJECTED, else 409 |
| `POST /api/returns/:id/receive` | Supplier | APPROVED → RECEIVED (else 409), `RETURN_CREDIT` ledger entry and credit allocations |

**Quantity rule:** returnable quantity = invoiced quantity − quantity in returns that are not `REJECTED`
(`ReturnRepository.returnedQuantities`). A pending request reserves its quantity, so a workshop cannot
send two requests that together exceed the invoice; a rejected request frees it. The check runs inside a
transaction that holds the workshop's credit account lock, so two requests sent at the same moment are
checked one after the other (the integration test sends two at once; exactly one succeeds). The credit
of a line is `invoice unitPrice × quantity`: the price the workshop was charged, not today's catalogue
price.

**Receipt transaction** (`ReturnService.receive()`, sequence diagram `docs/uml/sequence-return.puml`):

1. Lock the workshop's `CreditAccount` row (the same lock as approval, delivery and payment) and read the
   return again under the lock.
2. `ProductReturn.receive()`: the State object refuses anything but `APPROVED` (409).
3. Save the new status (only if it is still `APPROVED`), build the entry with
   `LedgerEntryFactory.returnCredit()` (−total) and append it.
4. `ReturnCreditService.allocateReceived()`: `planReturnCredit()` gives the return's **own invoice**
   as much as it still owes, and passes the rest to the injected `PaymentAllocationStrategy` (FIFO) over
   the workshop's **other** open invoices. The plan is saved as `ReturnCreditAllocation` rows.
5. Write the `RETURN_RECEIVED` audit record (allocations and unused credit) and commit.
6. After the commit, publish `ReturnReceivedEvent`; the listener tells the workshop how much was credited
   and how much was kept as credit.

![Sequence diagram of receiving a return and allocating its credit](uml/sequence-return.png)

*Figure: return receipt and return credit (source: [`uml/sequence-return.puml`](uml/sequence-return.puml)).*

**Return credit on a paid invoice (resolves the open point of D-33):** at first, an invoice's open
amount subtracted only its own received returns and stopped at zero, so the credit of a return on an
already paid invoice reached no invoice: another invoice stayed `OPEN`/`OVERDUE` and `OverdueInvoiceRule`
could hold the workshop for money it did not owe. Now return credit is *allocated*, exactly like a
payment (D-35):

- On receipt, the excess over the own invoice pays the oldest other open invoice in the same
  transaction. If that invoice was seriously overdue, the next approval passes `OverdueInvoiceRule`.
- What is still left is **unused credit**, derived as `return total − SUM(its allocations)`
  (`returns/domain/return-credit.ts`, never stored). `OrderService.deliver()` calls
  `ReturnCreditService.applyToOpenInvoices()` in the delivery transaction, right after
  `PaymentService.applyAdvances()`, so the next invoice is paid from it at once (audit
  `RETURN_CREDIT_APPLIED`).
- No ledger entry is written when credit is applied: the `RETURN_CREDIT` entry was written once, at
  receipt. The ledger balance and the credit exposure do not change; only invoice open amounts and
  statuses do.

**Module dependencies:** `ReturnsModule` imports `InvoicingModule` (invoice repository), `CreditModule`
(account lock), `LedgerModule` (factory, ledger repository) and `PaymentsModule` (only the allocation
strategy token), and exports `ReturnCreditService`. `OrdersModule` imports `ReturnsModule` for the
delivery. No cycle: none of these modules imports orders or returns.

**Domain classes:** `ProductReturn` and the `ReturnState` classes (State pattern), `returnableQuantity()`,
`planReturnCredit()` and `unusedReturnCredit()`; amounts are `Money` throughout.

**Repositories:** `ReturnRepository` (`create`, `save` with the previous status as an optimistic check,
`addCreditAllocations`, `findById`, `findMany`, `findReceivedByWorkshop`, `returnedQuantities`) with its
Prisma implementation in `returns/repositories/`. Unit tests use the in-memory fake in
`returns/testing/fake-returns.ts`.

**Screens** (`apps/web/src/pages/returns/`): `MyReturnsPage.tsx` (workshop: choose an invoice, enter a
quantity per line up to its returnable quantity and a reason, see the credit the return would give; list
of own requests with status and where the credit went) and `ReturnsManagementPage.tsx` (supplier: filter
by status, approve, reject with a reason, record "parts received"; shows the credit applied per invoice
and any unused credit). The invoice detail labels the second deduction "Return credit".

### 6.6 Reminders, notifications and dashboard

**Use cases:** create due-soon and overdue reminders every morning (scheduler) or on demand (admin's
demo button); read own notifications and mark them as read (every user); see the dashboard and every
workshop's credit usage (supplier); add a credit policy version and change a credit limit (admin); read
the policy versions and the limit history (supplier).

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

**Reminder job** (`notifications/reminder.service.ts`, sequence diagram `docs/uml/sequence-reminder-job.puml`):

1. `ReminderJob.runDaily()` is `@Cron('0 8 * * *', { timeZone: 'Europe/Istanbul' })`, so it runs at 08:00
   Istanbul time whatever the server's time zone is (D-40). The admin's button calls the same
   `ReminderService.run(actorId)` (D-42).
2. Read the policy in force (`dueSoonReminderDays`) and every invoice with its payment and return credit
   allocations.
3. For each invoice, `reminderFor(invoice, now, days)` (`notifications/domain/invoice-reminder.ts`) asks the
   **`Invoice` domain class** for the status and the open amount (D-39). `PAID` → no reminder (this covers an
   invoice paid by an advance or closed by return credit); `OVERDUE` → `INVOICE_OVERDUE`; due within N
   Istanbul calendar days → `INVOICE_DUE_SOON` ("due today", "tomorrow" or "in N days").
4. `NotificationRepository.createForWorkshopUsers()` inserts one notification per workshop user, with the
   dedup key `TYPE:<invoiceId>:<Istanbul date>:<userId>`; the unique index skips a repeat (D-41).
5. Write the audit record (`REMINDER_JOB_RUN` with actor null, or `REMINDER_JOB_RUN_MANUALLY` with the
   admin) and return the counts. A failing scheduled run is logged; it never stops the server.

![Sequence diagram of the daily reminder job](uml/sequence-reminder-job.png)

*Figure: daily reminder job (source: [`uml/sequence-reminder-job.puml`](uml/sequence-reminder-job.puml)).*

**Dashboard** (`reports/reports.service.ts`): nothing is calculated in SQL. Balances are the ledger sum
(rule 3); total receivables add the positive balances and advances are shown apart, so one workshop's
advance does not hide what others owe. The overdue amount sums `openAmount` of invoices whose
`Invoice.status(now)` is `OVERDUE`, so it always equals the invoice screen (integration test). Exposure
and available credit use the credit check's formula (`availableCredit()`); "near the limit" is exposure
≥ 80% of the limit (`reports/domain/credit-usage.ts`, D-43). The overview is in the reports module because
credit cannot import orders (D-44).

![Class diagram of the reminder job and the dashboard calculations](uml/class-reminders-reports.png)

*Figure: reminder job and service, dashboard calculations (source: [`uml/class-reminders-reports.puml`](uml/class-reminders-reports.puml)).*

**Policy versions and terms history** (`credit/credit-policy.service.ts`, `credit/credit-limit.service.ts`):
a policy change is a new version that starts now or later (`credit/domain/policy-version.ts`), saved with
its audit record in one transaction. A terms change locks the credit account row like an approval, updates
the limit and the payment term and appends a `CreditLimitChange` row with the old and new values of both in
one transaction. The policy's payment term is only the default for new accounts (D-55). Neither touches
existing invoices or their due dates (rule 6, D-45; integration tests: an invoice's due date is unchanged,
the next approval uses the new limit, and only the next invoice uses a new term).

**Workshop status** (`credit/workshop-status.service.ts`, D-56): the admin sets `ACTIVE`, `ON_HOLD` or
`BLOCKED` with a reason under the same account row lock; the reason goes to the audit log. Only
`AccountStatusRule` reads the status, so no other code changed (integration test: an `ON_HOLD` workshop's
next order is rejected by that rule).

**Module dependencies:** `NotificationsModule` imports `InvoicingModule` (invoice repository) and
`CreditModule` (policy repository). `ReportsModule` imports `CreditModule`, `LedgerModule`, `OrdersModule`
and `InvoicingModule`; no module imports reports or notifications, so there is no cycle. `CreditModule`
now also exports `CREDIT_ACCOUNT_REPOSITORY` and `CREDIT_POLICY_REPOSITORY`.

**Domain code (no Prisma, unit-tested):** `businessDate()` / `daysBetween()`, `reminderFor()`,
`nextPolicyVersion()`, `creditUsage()`, `overdueSummary()` and `balanceTotals()`; amounts are `Money`.

**Screens:** `pages/notifications/NotificationsPage.tsx` (workshop: unread count, type badge, mark as
read); `pages/reports/DashboardPage.tsx` (four figures, workshops near their limit, and for the admin the
**"Run reminder job now"** button that shows how many reminders were created, "already sent today" on a
repeat); `pages/credit/WorkshopsPage.tsx` (credit usage per workshop, near-limit rows highlighted; admin
changes the limit and payment term with a reason, and the workshop status; terms history; a
**Statement** link to `pages/ledger/StatementPage.tsx` (`SupplierStatementPage`, the same table the workshop sees)); `pages/credit/CreditPolicyPage.tsx` (versions with the one
in force marked; admin form for a new version, prefilled with the current values). The
`PlaceholderPage` skeleton component is removed because no screen uses it any more.

### 6.7 User management

| Endpoint | Access | Description |
|----------|--------|-------------|
| `GET /api/users` | Admin | Every user with role and workshop, never the password hash |
| `POST /api/users/staff` | Admin | Adds a `SUPPLIER_STAFF` user |
| `POST /api/users/workshops` | Admin | Opens a workshop with its credit account and first login user |

`UserManagementService` (`apps/api/src/users/`) opens a workshop in one transaction: it reads the policy in
force for the payment term, refuses a used tax number or email (409), then `UserAdminRepository` creates the
workshop, its `CreditAccount`, the first `CreditLimitChange` row (0 → limit) and the `WORKSHOP` user, and
two audit records are written. Passwords are hashed with the existing `PasswordHasher` before the
transaction (bcrypt is slow on purpose). A unique-index violation from a simultaneous request is turned into
the same 409 by the repository. Writing users goes through its own `UserAdminRepository`, so the login's
`UserRepository` stays a small read-only interface (Interface Segregation). Screen:
`pages/users/UsersPage.tsx` (admin only, "Users" in the navigation). Decision: D-57.

### 6.8 Quality and security

No new business module; this phase checks and hardens what exists.

- **Lint and format:** one root ESLint flat config (`eslint.config.mjs`) and Prettier
  (`.prettierrc.json`) for both apps; `npm run lint` and `npm run format:check` pass (D-49).
- **Security review fixes:** an order total that does not fit in a 32-bit money column is refused
  in the domain (`Money.MAX_STORABLE_KURUS`, `Money.isStorable()`, `Order.place()`, D-50); the
  login verifies a dummy hash for unknown emails, so timing does not reveal which accounts exist
  (`AuthService`, D-52); the environment is validated at start-up (D-53); vulnerable Prisma CLI
  dependencies are overridden and the remaining dev-only audit findings are documented (D-51).
  `helmet` and `cookie-parser` moved from `main.ts` to `configureApp()` so the integration tests
  run with the same middleware as the real server.
- **Tests:** unit tests for `HttpExceptionFilter`, `JwtAuthGuard` and `validateEnv`; integration
  tests for security headers, cookie flags, the error body shape and oversized orders; web unit
  tests for money formatting and the API client. `npm run test:report` now also runs the web
  tests (reporter `apps/web/scripts/json-reporter.mjs`).
- **Documentation:** UML diagrams checked against the code and regenerated, SRS requirements,
  README user guide, `docs/DEMO_SCRIPT.md` and `docs/REQUIREMENTS_CHECKLIST.md`.
