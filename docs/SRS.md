# Software Requirements Specification (SRS): Ajil

Version 1.1. The functional and non-functional requirements below describe what the
code in this repository does; each one names where it is implemented and how it is tested, so
it can be checked. The stakeholder findings (section 3.2) come from the project brief, desk
research and a review of existing solutions; no interviews were carried out.

## 1. Introduction

### 1.1 Purpose

This document specifies the requirements of Ajil, a web application that records trade credit
between an automotive spare-parts supplier and the repair workshops that buy from it on account.
It is written for the project team, the instructor and anyone who installs or tests the system.

### 1.2 Scope

Ajil is a digital credit ledger (the traditional "veresiye defteri"). Workshops browse the
catalogue, place orders on credit and follow their invoices and account statement. The supplier
approves orders after a credit check, records deliveries (which create invoices), payments and
returns, and changes credit limits and the credit policy. The system reminds workshops of
invoices that are due soon or overdue.

In scope: one supplier, several workshops, the order → delivery → invoice → payment / return
cycle, credit checks, reminders and reports.

Out of scope: lending money or guaranteeing repayment (the supplier extends the credit, Ajil keeps
the record), real payment or shipping integrations (payments and deliveries are recorded by
hand), stock management, user self-registration and user management screens (users come from
the seed data).

### 1.3 Definitions and abbreviations

- **Kuruş**: 1/100 of a Turkish lira. Every amount is stored as an integer number of kuruş.
- **Ledger**: the append-only list of `LedgerEntry` rows of a workshop. Debits (invoices) are
  positive, credits (payments, return credits) negative.
- **Balance**: the sum of a workshop's ledger entries; what the workshop owes.
- **Exposure**: balance + total of approved orders not yet delivered.
- **Available credit**: credit limit − exposure.
- **Open amount** of an invoice: amount − payment allocations − return credit allocations.
- **Advance**: the part of a payment not allocated to any invoice; it pays later invoices.
- **Credit policy**: a versioned set of rules (payment term, maximum overdue days before an
  account is held, due-soon reminder days).
- **FIFO**: first in, first out; here, the invoice with the oldest due date is paid first.
- FR: functional requirement. NFR: non-functional requirement. JWT: JSON Web Token.

### 1.4 References

- `docs/DESIGN.md`: Software Design Document (SDD): architecture, data model, design patterns, UML diagrams
- `docs/DECISIONS.md`: design decisions with reasons and alternatives
- `docs/uml/`: use-case, class, sequence, state and ER diagrams
- `docs/TEST_REPORT.md`: generated test report
- `README.md`: installation and user guide

## 2. Overall description

### 2.1 Product perspective

Ajil is a standalone web application: a React single-page app (`apps/web`) talks to a NestJS
REST API (`apps/api`, prefix `/api`) that stores its data in PostgreSQL 16 through Prisma. It
replaces a paper or spreadsheet credit book.

### 2.2 User classes and characteristics

- **Workshop user** (`WORKSHOP`): the owner or staff of a repair workshop. Uses the catalogue,
  cart, own orders, invoices, account statement, returns and notifications. Sees only the data
  of their own workshop.
- **Supplier staff** (`SUPPLIER_STAFF`): approves and rejects orders, records deliveries,
  payments and returns, manages products, and sees the dashboard and credit accounts.
- **Supplier admin** (`SUPPLIER_ADMIN`): everything staff can do, plus changing credit limits
  and payment terms, changing a workshop's status, adding credit policy versions, managing users
  (opening workshops, adding staff) and running the reminder job by hand.
- **Scheduler**: the daily reminder job (not a person).

### 2.3 Operating environment

- Server: Node.js 22 or newer, PostgreSQL 16 (Docker Compose for development).
- Client: a current desktop browser (Chrome, Firefox, Edge, Safari).

### 2.4 Constraints

- Object-oriented TypeScript with NestJS on the server; React on the client.
- Money is stored only as integers (kuruş); no floating point or decimal types.
- The ledger is append-only, enforced by a database trigger.
- Balances are always derived from the ledger; no balance column.
- English for code, UI and documentation.

### 2.5 Assumptions and dependencies

- One supplier uses the system; all workshops buy from it.
- Payments and deliveries happen outside the system and are entered by supplier users.
- Users and workshops are created by the seed script (there is no registration screen).
- Time-based rules (due dates, reminders) use the Europe/Istanbul calendar day.

## 3. Stakeholders

### 3.1 Stakeholder list

- Supplier owner / manager: decides credit limits and policy, watches receivables.
- Supplier counter and accounting staff: approve orders, record deliveries, payments, returns.
- Workshop owners and staff: order parts on credit, follow their debt.
- Course instructor: evaluates the system and the documentation.

### 3.2 Stakeholder analysis and findings

#### 3.2.1 Method

No interviews, surveys or site visits were carried out for this project. The stakeholder analysis is based on three sources:

1. **Project brief.** The project description provided by the course instructor defines the main stakeholders (a spare-parts supplier and its workshop customers), the core problem (tracking credit purchases, available credit, unpaid invoices, returns and repayments) and the initial scope (one supplier, credit extended by the supplier, Ajil neither lends nor guarantees repayment).
2. **Desk research (secondary sources).** Published research and industry reporting on trade credit, late payment and credit sales, with a focus on small businesses and on the Turkish automotive aftermarket.
3. **Review of existing solutions.** Publicly available descriptions of Turkish "veresiye defteri" (credit book) and "cari hesap" (current account) applications.

The findings below are therefore assumptions supported by secondary evidence, not validated user needs. Section 3.2.6 lists the limitations.

#### 3.2.2 Stakeholders

| Stakeholder | Role in the system | Main interest |
|---|---|---|
| Supplier owner / credit manager | `SUPPLIER_ADMIN` | Limit credit risk, see total receivables and overdue amounts, set credit limits and rules |
| Supplier counter and accounting staff | `SUPPLIER_STAFF` | Approve or reject orders quickly, record deliveries, payments and returns without manual calculation |
| Workshop owner / buyer | `WORKSHOP` | Order parts on credit, know the current debt, due dates and available credit, request returns |
| External accountant (indirect) | Not a system user | Receives a reliable, chronological record of invoices, payments and returns |

#### 3.2.3 Findings from desk research

**F1. Trade credit is a financial service provided by the supplier.**
Trade credit is the agreed deferral of payment to a later date. A large share of business-to-business trade uses it, and research describes it as a financial service that suppliers provide to their buyers, making every supplier that sells on credit partly a credit provider (ACCA, *Ending Late Payment Part 1*; British Business Bank, *Trade Credit: A Literature Review*).
*Implication for Ajil:* The supplier must be able to set and change credit limits and credit rules, and every credit decision must be recorded and explainable.

**F2. Late payment causes cash-flow problems, especially for small firms.**
Studies on SMEs report that late payment by buyers is a major source of financial risk, and that small firms are less able to absorb it (Paul and Boden, 2011; Howorth and Wilson, 1998). A 2019 PYMNTS survey found that most firms receiving more than half of their payments late experience frequent cash-flow problems, and that firms paid late tend to pay their own suppliers late in turn.
*Implication for Ajil:* Overdue invoices must be visible to the supplier at a glance, customers should be reminded before and after the due date, and a seriously overdue customer should not receive new credit automatically.

**F3. Payment terms are getting longer in Turkey, and parts sellers finance the gap.**
Turkish business press reports that average payment terms in fast-moving consumer goods grew from roughly 45–60 days in 2021 to 60–95 days in 2025 (Capital, "Satış var tahsilat yok"). Representatives of spare-parts sellers say they sell on deferred terms while having to pay importers and wholesalers in cash (Posta, 2025), and cash-flow problems have been reported as the most important issue in the automotive aftermarket (CNN Türk).
*Implication for Ajil:* The supplier needs accurate exposure figures (balance plus approved but undelivered orders) before approving new credit, and payment terms must be configurable per customer.

**F4. Traditional credit books are informal and error-prone.**
Reporting on small shopkeepers describes paper "veresiye" books that rely on mutual trust and often turn into records of unrecoverable debt (CNN Türk, "Veresiye defterleri kayıp defterine dönüşüyor"). Software vendors present digital credit programs as a replacement for the paper book, organised around current accounts and debt ageing (Paraşüt blog, "Veresiye Programı").
*Implication for Ajil:* Records must be structured, chronological and protected against silent changes, and balances must be calculated by the system rather than by hand.

#### 3.2.4 Review of existing solutions

We reviewed the public store and vendor descriptions of several Turkish applications: Dijital Veresiye Defteri, FlexHesap, Cari Hesap Defteri, AKINSOFT Cari Takip and Paraşüt. According to these descriptions, they let a business create customer accounts, record debts, collections and payments, and view balances and account movements; some also offer stock tracking, multi-currency balances and debt-ageing reports.

Based on the descriptions we reviewed, these products are mainly single-sided tools kept by the seller. We did not see the following combination described in them, and it forms the focus of Ajil:

| Need | Typical credit-book app (as described) | Ajil |
|---|---|---|
| Customer places the order and sees their own statement | Usually seller-only records | Shared workflow: workshop orders and views its statement; supplier approves |
| Credit check before an order is approved | Not described | Rule-based check (account status, overdue invoices, available credit) with a stored, explainable decision |
| Partial payments and partial returns linked to invoices | Collections recorded against the account | FIFO allocation of payments and return credit to invoices; invoice status derived |
| Protection of financial history | Not described | Append-only ledger enforced by a database trigger |
| Changing credit rules without rewriting history | Not described | Versioned credit policy and limit history |

This comparison is limited to publicly available descriptions; we did not test these products.

#### 3.2.5 Stakeholder needs and how Ajil addresses them

| ID | Need | Source | Ajil feature | Requirements |
|---|---|---|---|---|
| SN-01 | Approve credit only when the customer can carry it | Brief, F1, F3 | Credit check at approval (status, overdue, available credit) | FR-10, FR-11, FR-34 |
| SN-02 | Understand why an order was approved or rejected | F1 | Rule-by-rule credit check snapshot stored on the order | FR-10, FR-12, FR-13 |
| SN-03 | See what each customer owes and what is overdue | Brief, F2 | Supplier dashboard, invoices with derived status, statements | FR-16, FR-17, FR-31, FR-32 |
| SN-04 | Know own debt, due dates and available credit | Brief | Workshop statement, invoices, available-credit preview in the cart | FR-04, FR-08, FR-16, FR-17 |
| SN-05 | Be reminded before and after due dates | F2 | Daily reminder job and notifications | FR-29, FR-30 |
| SN-06 | Record partial payments and returns correctly | Brief, F4 | FIFO payment allocation, return flow with return credit | FR-19, FR-20, FR-21, FR-23, FR-24, FR-25 |
| SN-07 | Trust that records are not changed silently | Brief, F4 | Append-only ledger, audit log | FR-18, FR-33 |
| SN-08 | Change credit rules and limits over time | Brief, F1 | Versioned credit policy, limit and term history | FR-26, FR-27, FR-28 |

#### 3.2.6 Limitations

- No primary data was collected. The needs above have not been validated with real suppliers or workshops.
- Desk research sources are partly international (UK and US studies) and may not fully reflect Turkish practice.
- The review of existing solutions is based on public descriptions only.

**Next step:** Validate SN-01 to SN-08 with at least one spare-parts supplier and a few workshop owners, and adjust priorities based on their feedback.

#### 3.2.7 References

- ACCA. *Ending Late Payment Part 1: Taking Stock.* https://www.accaglobal.com/content/dam/acca/global/PDF-technical/small-business/pol-tp-elp-1stock.pdf
- British Business Bank (2023). *Trade Credit: A Literature Review.* https://british-business-bank.co.uk/sites/g/files/sovrnj166/files/2023-07/Trade-Credit-A-Literature-Review.pdf
- Paul, S. Y. and Boden, R. (2011). Size matters: the late payment problem. *Journal of Small Business and Enterprise Development*, 18(4), 732–747. https://doi.org/10.1108/14626001111179776
- Howorth, C. and Wilson, N. (1998). Late payment and the small firm: an examination of case studies. *Journal of Small Business and Enterprise Development*, 5(4), 307–315. https://www.emerald.com/insight/content/doi/10.1108/EUM0000000006795/full/html
- PYMNTS (2019). *The Trade Credit Dilemma.* https://www.pymnts.com/wp-content/uploads/2019/05/Trade-Credit-Dilemma-Report.pdf
- Capital. "Satış var tahsilat yok." https://www.capital.com.tr/is-dunyasi/arastirmalar/satis-var-tahsilat-yok
- Posta. "Yedek parçada 'elektrikli' dönüşüm sancısı." https://www.posta.com.tr/ekonomi/yedek-parcada-elektrikli-donusum-sancisi-2914304
- CNN Türk. "Yedek parçacı yatırım planlıyor." https://www.cnnturk.com/otomobil/yedek-parcaci-yatirim-planliyor-2054453
- CNN Türk. "Veresiye defterleri 'kayıp defteri'ne dönüşüyor." https://www.cnnturk.com/ekonomi/veresiye-defterleri-kayip-defterine-donusuyor-491353
- Paraşüt. "Veresiye Programı." https://www.parasut.com/blog/veresiye-programi-parasut
- App Store descriptions: Dijital Veresiye Defteri (https://apps.apple.com/us/app/id6463430967), FlexHesap (https://apps.apple.com/us/app/id1585849382), Cari Hesap Defteri (https://apps.apple.com/app/id6758787704), AKINSOFT Cari Takip (https://apps.apple.com/tr/app/akinsoft-cari-takip/id1141663894)

## 4. Functional requirements

Each requirement lists the main API endpoint(s) (all under `/api`) and the tests that check it
(unit spec files under `apps/api/src`, integration specs under `apps/api/test`).

### 4.1 Authentication and authorization

- **FR-01** Users log in with email and password; on success the server sets a JWT in an
  httpOnly cookie. Unknown email and wrong password give the same 401 error.
  `POST auth/login`, `POST auth/logout`, `GET auth/me`. Tests: `auth.e2e-spec.ts`,
  `auth.service.spec.ts`.
- **FR-02** Every endpoint except login and logout requires a valid login (401 otherwise).
  Tests: `security.e2e-spec.ts`, `jwt-auth.guard.spec.ts`.
- **FR-03** Each endpoint allows only the roles listed in section 2.2 (403 otherwise).
  Tests: `roles.guard.spec.ts` and the 403 cases in every integration spec.
- **FR-04** A workshop user sees only their own workshop's orders, invoices, payments, returns,
  statement and notifications; asking for another workshop's record returns 403 and lists are
  always limited to the own workshop. Tests: "returns 403 when a workshop opens another
  workshop's …" cases in `orders`, `invoicing`, `payments`, `returns`, `notifications` specs.

### 4.2 Catalogue

- **FR-05** Users search products by text (name, SKU, brand, compatibility) and filter by brand.
  Workshops see only active products. `GET catalog/products`, `GET catalog/products/:id`.
  Tests: `catalog.e2e-spec.ts`.
- **FR-06** Supplier users create products and change price, details and active status; a SKU is
  unique (409). `POST catalog/products`, `PATCH catalog/products/:id`. Tests: `catalog.e2e-spec.ts`.

### 4.3 Orders and credit approval

- **FR-07** A workshop places an order on credit (1–50 lines, quantities 1–10,000); unit prices
  are copied from the catalogue at order time. Discontinued products and duplicate lines are
  refused, and so is an order total too large to store. `POST orders`. Tests: `orders.e2e-spec.ts`,
  `order.spec.ts`.
- **FR-08** Before ordering, the workshop sees a credit preview: limit, balance, approved but not
  delivered, exposure, available credit. `GET orders/credit-preview`.
- **FR-09** A workshop cancels its own order while it is pending. `POST orders/:id/cancel`.
- **FR-10** Supplier users see a rule-by-rule credit check of a pending order without deciding.
  `GET orders/:id/credit-check`.
- **FR-11** Approval runs the credit rules in order: the workshop is `ACTIVE`
  (`AccountStatusRule`), no invoice is overdue by more than the policy's
  `maxOverdueDaysBeforeHold` (`OverdueInvoiceRule`), and the order total ≤ available credit
  (`CreditLimitRule`). If all pass the order is approved, otherwise it is rejected with the
  reason of the failed rule. `POST orders/:id/approve`. Tests: `credit-rules.spec.ts`,
  `orders.e2e-spec.ts`.
- **FR-12** Supplier users reject a pending order manually with a reason. `POST orders/:id/reject`.
- **FR-13** Every approval and rejection stores who decided, when, the policy version and a
  snapshot of limit, exposure, available credit and each rule's result. Tests:
  "approves when the limit is sufficient and stores an explainable snapshot".
- **FR-14** Order status follows `PENDING_APPROVAL → APPROVED → DELIVERED`,
  `PENDING_APPROVAL → REJECTED` or `PENDING_APPROVAL → CANCELLED`; any other transition is
  refused with 409. Tests: `order-state.spec.ts`, `order.spec.ts`, 409 cases in the integration
  specs.

### 4.4 Delivery, invoicing and ledger

- **FR-15** Supplier users record the delivery of an approved order (date not in the future and not
  before the approval). This creates an invoice with the order's lines,
  `dueDate = deliveredAt + paymentTermDays` and the next consecutive number, plus an `INVOICE`
  ledger entry (+amount). `POST orders/:id/deliver`. Tests: `invoicing.e2e-spec.ts`.
- **FR-16** Users list and open invoices with the derived status `OPEN`, `PARTIALLY_PAID`,
  `PAID` or `OVERDUE` and the open amount, and filter by status. `GET invoices`,
  `GET invoices/:id`. Tests: `invoice.spec.ts`, `invoicing.e2e-spec.ts`.
- **FR-17** Users see an account statement: date, description, debit, credit and running
  balance; the closing balance equals the ledger sum. Supplier users open the statement of any
  workshop from the Workshops & credit screen. `GET ledger/statement` (`?workshopId=` for
  supplier users). Tests: `statement.spec.ts`, `invoicing.e2e-spec.ts`.
- **FR-18** Ledger entries are never updated or deleted; corrections are `REVERSAL` entries.
  Tests: `ledger-append-only.e2e-spec.ts`, `ledger-entry-factory.spec.ts`.

### 4.5 Payments

- **FR-19** Supplier users record a payment (workshop, amount, method, optional reference and
  date not in the future). A `PAYMENT` ledger entry (−amount) is added. `POST payments`.
  Tests: `payments.e2e-spec.ts`.
- **FR-20** The payment is allocated to open invoices oldest due date first (FIFO); the rest is
  kept as an advance. Tests: `fifo-allocation.strategy.spec.ts`, `payments.e2e-spec.ts`.
- **FR-21** An advance is applied to the next invoice when it is issued, in the same transaction
  as the delivery. Tests: "applies the advance to the next invoice when it is delivered".
- **FR-22** Users list and open payments with their allocations. `GET payments`,
  `GET payments/:id`, `GET payments/workshops`.

### 4.6 Returns

- **FR-23** A workshop requests a return of parts from one of its invoices; the quantity per line
  may not exceed invoiced − already returned (including pending requests). `POST returns`,
  `GET returns/invoices/:invoiceId/returnable`. Tests: `product-return.spec.ts`,
  `returns.e2e-spec.ts`.
- **FR-24** Supplier users approve or reject (with a reason) a requested return, and mark an
  approved return as received; other transitions are refused with 409. `POST returns/:id/approve`,
  `/reject`, `/receive`. Tests: `return-state.spec.ts`, `returns.e2e-spec.ts`.
- **FR-25** Receiving a return adds a `RETURN_CREDIT` ledger entry (−amount) and applies the credit
  to its own invoice first, then to other open invoices (FIFO); the rest is applied to later
  invoices. Tests: `return-credit.spec.ts`, `returns.e2e-spec.ts`.

### 4.7 Credit limits and policy

- **FR-26** Supplier admins change a workshop's credit limit and payment term with a reason; the
  old and new values, the reason and the user are kept as history (unchanged terms → 422).
  Supplier users read the history. A new term applies only to invoices issued afterwards.
  `PATCH credit/accounts/:workshopId/limit`, `GET credit/accounts/:workshopId/limit-history`.
  Tests: `credit.e2e-spec.ts`.
- **FR-27** Supplier admins add a credit policy version (default payment term for new accounts,
  maximum overdue days before hold, due-soon reminder days) that takes effect now or later, never in
  the past; old versions are not changed. `GET credit/policies`, `POST credit/policies`.
  Tests: `policy-version.spec.ts`, `credit.e2e-spec.ts`.
- **FR-28** Limit and policy changes do not change the due dates of existing invoices.
  Tests: "does not change existing invoices; the new limit applies to later credit checks".
- **FR-34** Supplier admins change a workshop's status (`ACTIVE`, `ON_HOLD`, `BLOCKED`) with a
  reason, written to the audit log; only an `ACTIVE` workshop's orders pass `AccountStatusRule`.
  `PATCH credit/accounts/:workshopId/status`. Tests: `workshop-status.service.spec.ts`,
  `credit.e2e-spec.ts`.

### 4.11 User management

- **FR-35** Supplier admins list all users (without password hashes) and add supplier staff
  users. `GET users`, `POST users/staff`. Tests: `user-management.service.spec.ts`,
  `users.e2e-spec.ts`.
- **FR-36** Supplier admins open a workshop: the workshop, its credit account with the first limit
  and the payment term of the policy in force, the first terms-history row and its first login
  user are created in one transaction. A used email or tax number → 409; other roles → 403.
  `POST users/workshops`. Tests: `user-management.service.spec.ts`, `users.e2e-spec.ts`.

### 4.8 Notifications and reminders

- **FR-29** Workshop users are notified when an order is approved or rejected, an invoice is
  issued, a payment is recorded and a return is decided or received. `GET notifications`,
  `PATCH notifications/:id/read`. Tests: `domain-event-notification.listener.spec.ts`,
  `notifications.e2e-spec.ts`.
- **FR-30** A daily job (08:00 Europe/Istanbul) creates reminders for invoices due within
  `dueSoonReminderDays` days and for overdue invoices, at most one per invoice, user and day.
  Supplier admins can run it by hand. `POST notifications/reminders/run`. Tests:
  `invoice-reminder.spec.ts`, `reminder.service.spec.ts`, `notifications.e2e-spec.ts`.

### 4.9 Reports

- **FR-31** Supplier users see a dashboard: total receivables, overdue amount, number of pending
  approvals and workshops using at least 80% of their limit. `GET reports/dashboard`.
  Tests: `receivables.spec.ts`, `reports.e2e-spec.ts`.
- **FR-32** Supplier users see every workshop's credit account: limit, balance, approved not
  delivered, exposure, available credit and usage. `GET reports/credit-accounts`.
  Tests: `credit-usage.spec.ts`, `reports.e2e-spec.ts`.

### 4.10 Audit

- **FR-33** Every significant action (order placed, approved, rejected, cancelled, delivered,
  invoice issued, payment recorded, advance applied, return requested / decided / received,
  limit, term, status and policy changes, users and workshops created, reminder runs) writes an `AuditLog` row with the actor, time and data,
  in the same transaction as the action.

## 5. Non-functional requirements

- **NFR-01 Money accuracy**: all amounts are integer kuruş handled by the immutable `Money` class;
  no float or decimal type is used (`money.spec.ts`).
- **NFR-02 Ledger integrity**: a PostgreSQL trigger refuses UPDATE and DELETE on `LedgerEntry`
  (`ledger-append-only.e2e-spec.ts`).
- **NFR-03 Derived balances**: balances and invoice statuses are always calculated from the
  ledger and allocations; no stored balance or status column.
- **NFR-04 Concurrency safety**: approvals, deliveries, payments and return receipts of one
  workshop lock its `CreditAccount` row (`SELECT … FOR UPDATE`), so two simultaneous approvals
  cannot exceed the limit and two payments cannot pay the same invoice twice (concurrency
  integration tests).
- **NFR-05 Explainability**: every credit decision can be explained afterwards from its stored
  snapshot and policy version.
- **NFR-06 No retroactive rule changes**: policy and limit changes create new versions or history
  rows.
- **NFR-07 Security, authentication**: passwords hashed with bcrypt; JWT in an httpOnly,
  `SameSite=Lax` cookie (`Secure` in production); login limited to 5 attempts per minute per
  client; same answer and timing for unknown email and wrong password.
- **NFR-08 Security, authorization**: role and workshop checks on the server for every endpoint.
- **NFR-09 Security, input validation**: every input is validated by DTO classes; unknown fields
  are refused; ids must be UUIDs; invalid input returns 400.
- **NFR-10 Security, error handling**: every error has the form `{ error: { code, message } }`;
  unexpected errors return a generic 500 message and are logged only on the server.
- **NFR-11 Security, configuration**: secrets live in `.env` (only `.env.example` is committed);
  the server refuses to start without required settings or with a weak JWT secret in production;
  helmet security headers; CORS limited to the web origin.
- **NFR-12 Auditability**: who did what and when is recorded for every significant action.
- **NFR-13 Maintainability**: layered architecture (controller, service, domain, repository),
  one NestJS module per business area, design patterns Strategy, State, Observer, Repository and
  Factory; ESLint and Prettier on the whole code base (`npm run lint`, `npm run format:check`).
- **NFR-14 Testability**: domain classes have no Prisma or HTTP dependency; services are unit
  tested with in-memory fake repositories; integration tests run against a separate database.
- **NFR-15 Usability**: amounts are shown and accepted in Turkish format ("₺10.000,50"); each
  role sees only its own screens; errors are shown as readable messages.
- **NFR-16 Time handling**: "today", due-soon and overdue days are counted in the
  Europe/Istanbul calendar.
- **NFR-17 Portability**: the development database runs in Docker Compose; all setup steps are in
  the README.

## 6. Use cases

### 6.1 Use-case diagram

![Use-case diagram](uml/use-case.png)

Source: `docs/uml/use-case.puml`.

### 6.2 Use-case descriptions

**UC-01 Place order on credit** (actor: workshop user)
- Precondition: logged in as a workshop user; the cart has at least one product.
- Main flow: 1. The user opens the cart and sees the credit preview. 2. The user places the order.
  3. The system copies the current prices, saves the order as `PENDING_APPROVAL` and writes an
  audit record.
- Alternative flows: a product is discontinued → 422; invalid quantity → 400; total too large → 422.
- Postcondition: the order waits for approval. Related: FR-07, FR-08.

**UC-02 Approve or reject order** (actor: supplier staff or admin)
- Precondition: the order is `PENDING_APPROVAL`.
- Main flow: 1. Staff opens the pending order and may view the credit check. 2. Staff presses
  Approve. 3. The system locks the workshop's credit account, runs the credit rules, approves the
  order, stores the snapshot, writes an audit record and notifies the workshop.
- Alternative flows: a rule fails → the order is rejected with that rule's reason; staff rejects
  manually with a reason; the order is not pending → 409.
- Postcondition: the order is `APPROVED` or `REJECTED` with an explainable snapshot.
  Related: FR-10 – FR-14. Sequence: `docs/uml/sequence-order-approval.puml`.

**UC-03 Record delivery** (actor: supplier staff or admin)
- Precondition: the order is `APPROVED`.
- Main flow: 1. Staff records the delivery with an optional date and note. 2. The system moves the
  order to `DELIVERED`, creates the delivery, the invoice and the `INVOICE` ledger entry, applies
  any advance and unused return credit, and notifies the workshop.
- Alternative flows: the order is not approved → 409; date in the future or before approval → 422.
- Related: FR-15, FR-21. Sequence: `docs/uml/sequence-delivery-invoice.puml`.

**UC-04 Record payment** (actor: supplier staff or admin)
- Main flow: 1. Staff chooses the workshop and enters amount, method, reference and date. 2. The
  system locks the credit account, allocates the amount FIFO, saves the payment and its
  allocations, adds the `PAYMENT` ledger entry and notifies the workshop.
- Alternative flows: invalid amount → 400; date in the future → 422; unknown workshop → 404.
- Postcondition: invoice open amounts and the balance are lower; any rest is an advance.
  Related: FR-19 – FR-22. Sequence: `docs/uml/sequence-payment.puml`.

**UC-05 Request and process a return** (actors: workshop user, supplier staff)
- Main flow: 1. The workshop chooses an invoice, enters quantities and a reason. 2. Staff approves
  the request. 3. When the parts arrive, staff marks it received. 4. The system adds the
  `RETURN_CREDIT` ledger entry and applies the credit to the invoice, then to other open invoices.
- Alternative flows: quantity above the returnable quantity → 422; staff rejects with a reason;
  illegal transition → 409; another workshop's invoice → 403.
- Related: FR-23 – FR-25. Sequence: `docs/uml/sequence-return.puml`.

**UC-06 View account statement** (actor: workshop user; supplier users for any workshop)
- Main flow: the system lists the ledger entries in date order with debit, credit and running
  balance, ending at the ledger balance. Related: FR-17.

**UC-07 Change credit terms or status / add policy version** (actor: supplier admin)
- Main flow: the admin enters a new limit and payment term with a reason, a new workshop status
  with a reason, or new policy values with an optional start date. The system stores a history
  row, the status or a new version and writes an audit record.
- Alternative flows: start date in the past → 422; same limit and term, or same status → 422;
  staff user → 403.
- Postcondition: later credit checks use the new values; existing invoices are unchanged.
  Related: FR-26 – FR-28, FR-34.

**UC-08 Create reminders** (actors: scheduler, supplier admin)
- Main flow: the job reads the policy in force, finds invoices due within the reminder window or
  overdue, and creates one notification per invoice, workshop user and day.
- Alternative flows: no policy in force → 422; a second run on the same day creates nothing new.
- Related: FR-30. Sequence: `docs/uml/sequence-reminder-job.puml`.

**UC-09 Open a workshop** (actor: supplier admin)
- Main flow: the admin enters the workshop's name, tax number, phone, address and credit limit
  and its first user's name, email and password. The system creates the workshop, its credit
  account (payment term from the policy in force), the first terms-history row and the login in
  one transaction and writes audit records.
- Alternative flows: email or tax number already used → 409 and nothing is created; invalid
  input → 400; staff or workshop user → 403.
- Postcondition: the new user can log in and order up to the limit. Related: FR-35, FR-36.

## 7. Appendices

- Data model: `docs/uml/er.puml` and `apps/api/prisma/schema.prisma`.
- Order and return lifecycles: `docs/uml/state-order.puml`, `docs/uml/state-return.puml`.
- Requirement-to-deliverable map: `docs/REQUIREMENTS_CHECKLIST.md`.
