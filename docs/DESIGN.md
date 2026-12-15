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
| Observer | `apps/api/src/shared/events/domain-events.ts` | Event classes in Phase 0, listeners in Phases 2–5 |
| Strategy | Credit rules, payment allocation | Phase 1, Phase 3 |
| State | Order lifecycle | Phase 1 |
| Factory | `LedgerEntryFactory` | Phase 2 |

### 3.1 Repository

- **Where:** Each module's `repositories/` folder, e.g. `apps/api/src/orders/repositories/order.repository.ts`
  (interface + `ORDER_REPOSITORY` token) and `apps/api/src/auth/repositories/prisma-user.repository.ts`
  (Prisma implementation). Services inject the interface: `@Inject(USER_REPOSITORY) users: UserRepository`.
- **Why:** Business logic does not depend on how data is stored. Unit tests replace the database with
  in-memory fakes (see `apps/api/src/auth/auth.service.spec.ts`). Methods accept an optional
  transaction client, so a service can combine several calls in one transaction.
- **Alternative:** Calling Prisma from services: less code, but services become hard to unit-test and
  tied to one ORM.

### 3.2 Observer

- **Where:** Event classes in `apps/api/src/shared/events/domain-events.ts` (`OrderApprovedEvent`,
  `OrderRejectedEvent`, `InvoiceIssuedEvent`, `PaymentRecordedEvent`, `ReturnReceivedEvent`), published
  through `@nestjs/event-emitter`. Listeners (notifications, audit log) are added by the module owners.
- **Why:** The service that approves an order should not know how notifications are sent or how the
  audit log is written. New reactions to an event can be added without touching the publisher (Open/Closed).
- **Alternative:** The order service calls the notification service directly: simpler, but tightly coupled.

### 3.3 Strategy: credit rules and payment allocation *(Phase 1, Phase 3)*

[TO BE COMPLETED BY MODULE OWNER]

### 3.4 State: order lifecycle *(Phase 1)*

[TO BE COMPLETED BY MODULE OWNER]

### 3.5 Factory: `LedgerEntryFactory` *(Phase 2)*

[TO BE COMPLETED BY MODULE OWNER]

## 4. OOP and SOLID in the code

| Principle | Where | How |
|-----------|-------|-----|
| Encapsulation | `apps/api/src/shared/domain/money.ts` | Private constructor and field; immutable; all arithmetic and validation inside the class |
| Single Responsibility | `auth/auth.service.ts`, `auth/password/bcrypt-password-hasher.ts`, `auth/repositories/prisma-user.repository.ts` | Login logic, hashing and data access are separate classes |
| Open/Closed | `shared/events/domain-events.ts` | New listeners without changing publishers (more in Phases 1–3: rules, strategies) |
| Liskov Substitution | `PrismaUserRepository` / fake repository in `auth.service.spec.ts` | Any `UserRepository` implementation can replace another |
| Interface Segregation | `*/repositories/*.repository.ts`, `auth/password/password-hasher.ts` | Small interfaces, one per aggregate or concern |
| Dependency Inversion | `auth/auth.module.ts` | Services depend on tokens (`USER_REPOSITORY`, `PASSWORD_HASHER`, `TRANSACTION_RUNNER`); concrete classes are bound in the module |
| Inheritance and polymorphism | `shared/events/domain-events.ts`, `shared/domain/domain-error.ts` | Events extend the abstract `DomainEvent`; business errors extend `DomainError` (order states in Phase 1) |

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
