# Software Requirements Specification (SRS): Ajil

Version 1.1. The requirements below describe what the code in this repository does. Each one names
where it is implemented and how it is tested. The stakeholder findings (section 3.2) come from the
project brief, desk research and a review of existing solutions; no interviews were carried out.

## 1. Introduction

### 1.1 Purpose

This document lists the requirements of Ajil, a web application that records trade credit between
an automotive spare-parts supplier and the repair workshops that buy from it on account. It is for
the project team, the instructor and anyone who installs or tests the system.

### 1.2 Scope

Ajil is a digital credit ledger (the traditional "veresiye defteri"). Workshops order on credit and
follow their invoices and statement. The supplier approves orders after a credit check, records
deliveries (which create invoices), payments and returns, and changes credit limits and the credit
policy. The system reminds workshops of invoices that are due soon or overdue.

In scope: one supplier, several workshops, the order → delivery → invoice → payment / return
cycle, credit checks, reminders and reports.

Out of scope: lending money or guaranteeing repayment (the supplier gives the credit, Ajil keeps the
record), real payment or shipping integrations (payments and deliveries are entered by hand), stock
management and user self-registration (a supplier admin adds new workshops and staff users).

### 1.3 Definitions and abbreviations

- **Kuruş**: 1/100 of a Turkish lira. Every amount is stored as a whole number of kuruş.
- **Ledger**: the append-only list of a workshop's entries. Invoices are positive; payments and
  return credits are negative.
- **Balance**: the sum of a workshop's ledger entries; what the workshop owes.
- **Exposure**: balance + approved orders not yet delivered.
- **Available credit**: credit limit − exposure.
- **Open amount** of an invoice: amount − payments − return credits applied to it.
- **Advance**: the part of a payment not used for any invoice; it pays later invoices.
- **Credit policy**: a versioned set of rules (payment term, overdue days before an account is
  held, due-soon reminder days).
- **FIFO**: first in, first out; the invoice with the oldest due date is paid first.
- FR: functional requirement. NFR: non-functional requirement. JWT: JSON Web Token.

### 1.4 References

- `docs/DESIGN.md`: Software Design Document (SDD): architecture, data model, design patterns, UML diagrams
- `docs/DECISIONS.md`: design decisions with reasons and alternatives
- `docs/uml/`: use-case, class, sequence, state and ER diagrams
- `docs/TEST_REPORT.md`: generated test report
- `README.md`: installation and user guide

## 2. Overall description

### 2.1 Product perspective

Ajil is a standalone web application. A React app (`apps/web`) talks to a NestJS REST API
(`apps/api`, under `/api`), which stores the data in PostgreSQL 16. It replaces a paper or
spreadsheet credit book.

### 2.2 User classes and characteristics

- **Workshop user** (`WORKSHOP`): the owner or staff of a repair workshop. Uses the catalogue,
  cart, orders, invoices, statement, returns and notifications. Sees only their own workshop's data.
- **Supplier staff** (`SUPPLIER_STAFF`): approves and rejects orders, records deliveries, payments
  and returns, manages products, and sees the dashboard and credit accounts.
- **Supplier admin** (`SUPPLIER_ADMIN`): everything staff can do, plus credit limits and payment
  terms, workshop status, credit policy versions, users (new workshops and staff) and running the
  reminder job by hand.
- **Scheduler**: the daily reminder job (not a person).

### 2.3 Operating environment

- Server: Node.js 22 or newer, PostgreSQL 16 (Docker Compose for development).
- Client: a current desktop browser (Chrome, Firefox, Edge, Safari).

### 2.4 Constraints

- Object-oriented TypeScript with NestJS on the server; React on the client.
- Money is stored only as whole numbers (kuruş); no floating point or decimal types.
- The ledger is append-only, enforced by a database trigger.
- Balances are always calculated from the ledger; there is no balance column.
- English for code, UI and documentation.

### 2.5 Assumptions and dependencies

- One supplier uses the system; all workshops buy from it.
- Payments and deliveries happen outside the system and are entered by supplier users.
- A supplier admin adds new workshops and staff users on the Users screen; there is no
  self-registration. The demo users come from the seed script.
- Dates (due dates, reminders) use the Europe/Istanbul calendar day.

## 3. Stakeholders

### 3.1 Stakeholder list

- Supplier owner / manager: decides credit limits and policy, watches receivables.
- Supplier counter and accounting staff: approve orders, record deliveries, payments, returns.
- Workshop owners and staff: order parts on credit, follow their debt.
- Course instructor: evaluates the system and the documentation.

### 3.2 Stakeholder analysis and findings

#### 3.2.1 Method

We did not carry out interviews, surveys or site visits. The analysis uses three sources:

1. **Project brief:** the instructor's description of the stakeholders, the problem and the scope.
2. **Desk research:** published research and industry news on trade credit and late payment,
   focused on small businesses and the Turkish automotive aftermarket.
3. **Review of existing solutions:** public descriptions of Turkish "veresiye defteri" and "cari
   hesap" apps.

The findings are therefore assumptions backed by secondary sources, not validated user needs
(see 3.2.6).

#### 3.2.2 Stakeholders

| Stakeholder | Role in the system | Main interest |
|---|---|---|
| Supplier owner / credit manager | `SUPPLIER_ADMIN` | Limit credit risk, see total receivables and overdue amounts, set credit limits and rules |
| Supplier counter and accounting staff | `SUPPLIER_STAFF` | Approve or reject orders quickly, record deliveries, payments and returns without manual calculation |
| Workshop owner / buyer | `WORKSHOP` | Order parts on credit, know the current debt, due dates and available credit, request returns |
| External accountant (indirect) | Not a system user | Receives a reliable, chronological record of invoices, payments and returns |

#### 3.2.3 Findings from desk research

**F1. Trade credit is a financial service provided by the supplier.**
Much business-to-business trade is paid later on agreed terms, so a supplier that sells on credit
is partly a credit provider (ACCA, *Ending Late Payment Part 1*; British Business Bank, *Trade
Credit: A Literature Review*).
*For Ajil:* the supplier sets and changes credit limits and rules, and every credit decision is
recorded and explainable.

**F2. Late payment causes cash-flow problems, especially for small firms.**
Late payment is a major risk for SMEs, and small firms absorb it less easily (Paul and Boden,
2011; Howorth and Wilson, 1998). Most firms that get more than half of their payments late have
frequent cash-flow problems, and they tend to pay their own suppliers late (PYMNTS, 2019).
*For Ajil:* overdue invoices are visible at a glance, customers are reminded before and after the
due date, and a seriously overdue customer gets no new credit automatically.

**F3. Payment terms are getting longer in Turkey, and parts sellers finance the gap.**
Average payment terms in fast-moving consumer goods grew from about 45–60 days in 2021 to 60–95 days
in 2025 (Capital). Spare-parts sellers sell on credit but pay their suppliers in cash (Posta, 2025),
and cash flow is reported as the biggest issue in the automotive aftermarket (CNN Türk).
*For Ajil:* the supplier needs accurate exposure before approving new credit, and payment terms are
set per customer.

**F4. Traditional credit books are informal and error-prone.**
Paper "veresiye" books rely on trust and often end as records of unpaid debt (CNN Türk). Software
vendors offer digital credit programs as a replacement (Paraşüt).
*For Ajil:* records are structured, in date order and protected against silent changes, and the
system calculates the balances.

#### 3.2.4 Review of existing solutions

We read the public descriptions of Dijital Veresiye Defteri, FlexHesap, Cari Hesap Defteri,
AKINSOFT Cari Takip and Paraşüt. They let a business keep customer accounts, record debts and
payments, and see balances; some also track stock, currencies and debt ageing. They are mainly
one-sided tools kept by the seller. We did not see the following combination in them, and it is
the focus of Ajil:

| Need | Typical credit-book app (as described) | Ajil |
|---|---|---|
| Customer places the order and sees their own statement | Usually seller-only records | Shared workflow: workshop orders and views its statement; supplier approves |
| Credit check before an order is approved | Not described | Rule-based check (account status, overdue invoices, available credit) with a stored, explainable decision |
| Partial payments and partial returns linked to invoices | Collections recorded against the account | FIFO allocation of payments and return credit to invoices; invoice status derived |
| Protection of financial history | Not described | Append-only ledger enforced by a database trigger |
| Changing credit rules without rewriting history | Not described | Versioned credit policy and limit history |

We did not test these products.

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

- No primary data was collected. The needs above are not validated with real suppliers or workshops.
- Some desk research sources are from the UK and the US and may not fully match Turkish practice.
- The review of existing solutions uses public descriptions only.

**Next step:** Check SN-01 to SN-08 with at least one spare-parts supplier and a few workshop
owners, and change the priorities based on their feedback.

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

Each requirement names the main API endpoint (all under `/api`) and the tests that check it (unit
specs in `apps/api/src`, integration specs in `apps/api/test`).

### 4.1 Authentication and authorization

- **FR-01** Users log in with email and password; the server then sets a login cookie. A wrong
  email or password gives the same 401 error. `POST auth/login`, `POST auth/logout`,
  `GET auth/me`. Tests: `auth.e2e-spec.ts`, `auth.service.spec.ts`.
- **FR-02** Every endpoint except login and logout needs a login (401 otherwise). Tests:
  `security.e2e-spec.ts`, `jwt-auth.guard.spec.ts`.
- **FR-03** Each endpoint allows only the roles in section 2.2 (403 otherwise). Tests:
  `roles.guard.spec.ts` and the 403 cases in every integration spec.
- **FR-04** A workshop user sees only their own workshop's data; another workshop's record returns
  403. Tests: the "returns 403 when a workshop opens another workshop's …" cases in the `orders`,
  `invoicing`, `payments`, `returns` and `notifications` specs.

### 4.2 Catalogue

- **FR-05** Users search products by text and filter by brand. Workshops see only active products.
  `GET catalog/products`, `GET catalog/products/:id`. Tests: `catalog.e2e-spec.ts`.
- **FR-06** Supplier users create products and change their price, details and active status; a SKU
  must be unique (409). `POST catalog/products`, `PATCH catalog/products/:id`. Tests:
  `catalog.e2e-spec.ts`.

### 4.3 Orders and credit approval

- **FR-07** A workshop places an order on credit (1–50 lines, quantities 1–10,000). Prices are
  copied from the catalogue at order time. Discontinued products, duplicate lines and a total too
  large to store are refused. `POST orders`. Tests: `orders.e2e-spec.ts`, `order.spec.ts`.
- **FR-08** Before ordering, the workshop sees a credit preview: limit, balance, approved but not
  delivered, exposure and available credit. `GET orders/credit-preview`.
- **FR-09** A workshop cancels its own pending order. `POST orders/:id/cancel`.
- **FR-10** Supplier users see the rule-by-rule credit check of a pending order without deciding.
  `GET orders/:id/credit-check`.
- **FR-11** Approval runs the credit rules in order: the workshop is active (`AccountStatusRule`),
  no invoice is overdue longer than the policy allows (`OverdueInvoiceRule`), and the order total
  fits in the available credit (`CreditLimitRule`). If all pass, the order is approved; otherwise
  it is rejected with the reason of the failed rule. `POST orders/:id/approve`. Tests:
  `credit-rules.spec.ts`, `orders.e2e-spec.ts`.
- **FR-12** Supplier users reject a pending order by hand with a reason. `POST orders/:id/reject`.
- **FR-13** Every decision stores who decided, when, the policy version and a snapshot of limit,
  exposure, available credit and each rule's result. Tests: "approves when the limit is sufficient
  and stores an explainable snapshot".
- **FR-14** Order status follows `PENDING_APPROVAL → APPROVED → DELIVERED`,
  `PENDING_APPROVAL → REJECTED` or `PENDING_APPROVAL → CANCELLED`; any other move returns 409.
  Tests: `order-state.spec.ts`, `order.spec.ts` and the 409 cases in the integration specs.

### 4.4 Delivery, invoicing and ledger

- **FR-15** Supplier users record the delivery of an approved order (the date may not be in the
  future or before the approval). This creates a numbered invoice with the order's lines, a due
  date of delivery date + payment term, and an `INVOICE` ledger entry. `POST orders/:id/deliver`.
  Tests: `invoicing.e2e-spec.ts`.
- **FR-16** Users list and open invoices with their status (`OPEN`, `PARTIALLY_PAID`, `PAID`,
  `OVERDUE`) and open amount, and filter by status. `GET invoices`, `GET invoices/:id`. Tests:
  `invoice.spec.ts`, `invoicing.e2e-spec.ts`.
- **FR-17** Users see an account statement: date, description, debit, credit and running balance;
  the last balance equals the ledger sum. Supplier users open any workshop's statement from the
  Workshops & credit screen. `GET ledger/statement`. Tests: `statement.spec.ts`,
  `invoicing.e2e-spec.ts`.
- **FR-18** Ledger entries are never changed or deleted; corrections are `REVERSAL` entries. Tests:
  `ledger-append-only.e2e-spec.ts`, `ledger-entry-factory.spec.ts`.

### 4.5 Payments

- **FR-19** Supplier users record a payment (workshop, amount, method, optional reference, and a
  date not in the future). A `PAYMENT` ledger entry is added. `POST payments`. Tests:
  `payments.e2e-spec.ts`.
- **FR-20** The payment pays the open invoices oldest due date first (FIFO); the rest is kept as an
  advance. Tests: `fifo-allocation.strategy.spec.ts`, `payments.e2e-spec.ts`.
- **FR-21** An advance pays the next invoice as soon as it is issued. Tests: "applies the advance
  to the next invoice when it is delivered".
- **FR-22** Users list and open payments with the invoices they paid. `GET payments`,
  `GET payments/:id`, `GET payments/workshops`.

### 4.6 Returns

- **FR-23** A workshop requests a return of parts from one of its invoices. The quantity per line
  may not exceed invoiced − already returned (pending requests count too). `POST returns`,
  `GET returns/invoices/:invoiceId/returnable`. Tests: `product-return.spec.ts`,
  `returns.e2e-spec.ts`.
- **FR-24** Supplier users approve or reject (with a reason) a return request, and mark an approved
  return as received; other moves return 409. `POST returns/:id/approve`, `/reject`, `/receive`.
  Tests: `return-state.spec.ts`, `returns.e2e-spec.ts`.
- **FR-25** Receiving a return adds a `RETURN_CREDIT` ledger entry. The credit goes to its own
  invoice first, then to other open invoices (FIFO); the rest pays later invoices. Tests:
  `return-credit.spec.ts`, `returns.e2e-spec.ts`.

### 4.7 Credit limits and policy

- **FR-26** Supplier admins change a workshop's credit limit and payment term with a reason. The
  old and new values, the reason and the user are kept as history (no change → 422), and supplier
  users can read it. A new term applies only to later invoices.
  `PATCH credit/accounts/:workshopId/limit`, `GET credit/accounts/:workshopId/limit-history`.
  Tests: `credit.e2e-spec.ts`.
- **FR-27** Supplier admins add a credit policy version (default payment term for new accounts,
  overdue days before hold, due-soon reminder days). It starts now or later, never in the past, and
  old versions do not change. `GET credit/policies`, `POST credit/policies`. Tests:
  `policy-version.spec.ts`, `credit.e2e-spec.ts`.
- **FR-28** Limit and policy changes do not change the due dates of existing invoices. Tests: "does
  not change existing invoices; the new limit applies to later credit checks".
- **FR-34** Supplier admins change a workshop's status (`ACTIVE`, `ON_HOLD`, `BLOCKED`) with a
  reason, which goes to the audit log. Only an active workshop's orders pass `AccountStatusRule`.
  `PATCH credit/accounts/:workshopId/status`. Tests: `workshop-status.service.spec.ts`,
  `credit.e2e-spec.ts`.

### 4.11 User management

- **FR-35** Supplier admins list all users (without passwords) and add supplier staff users.
  `GET users`, `POST users/staff`. Tests: `user-management.service.spec.ts`, `users.e2e-spec.ts`.
- **FR-36** Supplier admins open a workshop. The workshop, its credit account (first limit and the
  current policy's payment term), the first history row and its first user are created together.
  A used email or tax number → 409; other roles → 403. `POST users/workshops`. Tests:
  `user-management.service.spec.ts`, `users.e2e-spec.ts`.

### 4.8 Notifications and reminders

- **FR-29** Workshop users are notified when an order is approved or rejected, an invoice is
  issued, a payment is recorded, or a return is decided or received. `GET notifications`,
  `PATCH notifications/:id/read`. Tests: `domain-event-notification.listener.spec.ts`,
  `notifications.e2e-spec.ts`.
- **FR-30** A daily job (08:00 Istanbul time) creates reminders for invoices due soon and for
  overdue invoices, at most one per invoice, user and day. Supplier admins can also run it by hand.
  `POST notifications/reminders/run`. Tests: `invoice-reminder.spec.ts`,
  `reminder.service.spec.ts`, `notifications.e2e-spec.ts`.

### 4.9 Reports

- **FR-31** Supplier users see a dashboard: total receivables, overdue amount, pending approvals and
  workshops using at least 80% of their limit. `GET reports/dashboard`. Tests:
  `receivables.spec.ts`, `reports.e2e-spec.ts`.
- **FR-32** Supplier users see every workshop's credit account: limit, balance, approved not
  delivered, exposure, available credit and usage. `GET reports/credit-accounts`. Tests:
  `credit-usage.spec.ts`, `reports.e2e-spec.ts`.

### 4.10 Audit

- **FR-33** Every significant action (orders, deliveries, invoices, payments, advances, returns,
  limit, term, status and policy changes, new users and workshops, reminder runs) writes an
  `AuditLog` row with who, when and what, together with the action itself.

## 5. Non-functional requirements

- **NFR-01 Money accuracy**: all amounts are whole kuruş, handled by the `Money` class; no float or
  decimal types (`money.spec.ts`).
- **NFR-02 Ledger integrity**: a database trigger blocks changes and deletes on the ledger
  (`ledger-append-only.e2e-spec.ts`).
- **NFR-03 Derived balances**: balances and invoice statuses are always calculated, never stored.
- **NFR-04 Concurrency safety**: approvals, deliveries, payments and return receipts of one workshop
  lock its credit account, so two approvals at the same time cannot exceed the limit and two
  payments cannot pay the same invoice twice (concurrency integration tests).
- **NFR-05 Explainability**: every credit decision can be explained later from its stored snapshot
  and policy version.
- **NFR-06 No retroactive rule changes**: policy and limit changes create new versions or history
  rows.
- **NFR-07 Security, authentication**: passwords are hashed with bcrypt; the login token is in an
  httpOnly cookie (HTTPS-only in production); at most 5 login attempts per minute; the same answer
  and timing for a wrong email or a wrong password.
- **NFR-08 Security, authorization**: the server checks the role and the workshop on every endpoint.
- **NFR-09 Security, input validation**: every input is validated; unknown fields and invalid ids
  are refused with 400.
- **NFR-10 Security, error handling**: every error has the same `{ error: { code, message } }` form;
  unexpected errors show a general message and are logged only on the server.
- **NFR-11 Security, configuration**: secrets live in `.env` (only `.env.example` is committed); the
  server does not start without the required settings or with a weak secret in production; security
  headers; requests allowed only from the web app's address.
- **NFR-12 Auditability**: who did what and when is recorded for every significant action.
- **NFR-13 Maintainability**: layered architecture, one NestJS module per business area, the
  Strategy, State, Observer, Repository and Factory patterns, and ESLint and Prettier on all code
  (`npm run lint`, `npm run format:check`).
- **NFR-14 Testability**: domain classes do not depend on the database or HTTP; services are unit
  tested with in-memory fakes; integration tests use a separate database.
- **NFR-15 Usability**: amounts are shown and typed in Turkish format ("₺10.000,50"); each role
  sees only its own screens; errors are shown as readable messages.
- **NFR-16 Time handling**: "today", due-soon and overdue days use the Europe/Istanbul calendar.
- **NFR-17 Portability**: the development database runs in Docker Compose; all setup steps are in
  the README.

## 6. Use cases

### 6.1 Use-case diagram

![Use-case diagram](uml/use-case.png)

Source: `docs/uml/use-case.puml`.

### 6.2 Use-case descriptions

**UC-01 Place order on credit** (actor: workshop user)
- Main flow: the user checks the credit preview in the cart and places the order. It is saved with
  the current prices and waits for approval.
- Alternative flows: discontinued product or total too large → 422; invalid quantity → 400.
- Related: FR-07, FR-08.

**UC-02 Approve or reject order** (actor: supplier staff or admin)
- Main flow: staff opens a pending order, may view the credit check, and presses Approve. The
  system runs the credit rules, approves the order, stores the snapshot and notifies the workshop.
- Alternative flows: a rule fails → rejected with that rule's reason; staff rejects by hand with a
  reason; the order is not pending → 409.
- Related: FR-10 – FR-14. Sequence: `docs/uml/sequence-order-approval.puml`.

**UC-03 Record delivery** (actor: supplier staff or admin)
- Main flow: staff records the delivery of an approved order. The system creates the invoice and
  its ledger entry, uses any advance or unused return credit, and notifies the workshop.
- Alternative flows: the order is not approved → 409; date in the future or before approval → 422.
- Related: FR-15, FR-21. Sequence: `docs/uml/sequence-delivery-invoice.puml`.

**UC-04 Record payment** (actor: supplier staff or admin)
- Main flow: staff enters the workshop, amount, method, reference and date. The system pays the open
  invoices FIFO, keeps any rest as an advance and notifies the workshop.
- Alternative flows: invalid amount → 400; date in the future → 422; unknown workshop → 404.
- Related: FR-19 – FR-22. Sequence: `docs/uml/sequence-payment.puml`.

**UC-05 Request and process a return** (actors: workshop user, supplier staff)
- Main flow: the workshop requests a return with quantities and a reason; staff approves it and
  marks it received when the parts arrive. The system credits the invoice, then other open invoices.
- Alternative flows: quantity too high → 422; staff rejects with a reason; illegal move → 409;
  another workshop's invoice → 403.
- Related: FR-23 – FR-25. Sequence: `docs/uml/sequence-return.puml`.

**UC-06 View account statement** (actor: workshop user; supplier users for any workshop)
- Main flow: the system lists the ledger entries with debit, credit and running balance.
  Related: FR-17.

**UC-07 Change credit terms or status / add policy version** (actor: supplier admin)
- Main flow: the admin enters a new limit and term, a new status, or a new policy version. The
  system saves it as history or a new version; existing invoices do not change.
- Alternative flows: start date in the past or nothing changed → 422; staff user → 403.
- Related: FR-26 – FR-28, FR-34.

**UC-08 Create reminders** (actors: scheduler, supplier admin)
- Main flow: the job creates one notification per due-soon or overdue invoice, workshop user and day.
- Alternative flows: no policy in force → 422; a second run on the same day creates nothing.
- Related: FR-30. Sequence: `docs/uml/sequence-reminder-job.puml`.

**UC-09 Open a workshop** (actor: supplier admin)
- Main flow: the admin enters the workshop's details, credit limit and first user. The system
  creates them together; the user can then log in and order.
- Alternative flows: email or tax number already used → 409; invalid input → 400; other roles → 403.
- Related: FR-35, FR-36.

## 7. Appendices

- Data model: `docs/uml/er.puml` and `apps/api/prisma/schema.prisma`.
- Order and return lifecycles: `docs/uml/state-order.puml`, `docs/uml/state-return.puml`.
- Requirement-to-deliverable map: `docs/REQUIREMENTS_CHECKLIST.md`.
