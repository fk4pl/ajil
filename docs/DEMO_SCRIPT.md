# Demo Script (10 minutes)

A step-by-step walkthrough for the project presentation: who logs in, what to do, what to show,
and which design pattern or rule to explain at each step. Times are a guide; the total is
10 minutes.

## Before the demo

1. `docker compose up -d`, then `npm run db:reset` **on the morning of the demo**. All seed dates
   are relative to the day of the seed, so "due in 2 days" and "30 days overdue" are correct today.
2. `npm run dev` and open <http://localhost:5173>.
3. Open two browser windows side by side (or one normal and one private window), so a workshop
   user and a supplier user can stay logged in at the same time:
   - Window A: workshop users (`kaya@ajil.local`, then `demir@ajil.local`)
   - Window B: supplier users (`staff@ajil.local`, then `admin@ajil.local`)
4. Passwords: `Workshop123!`, `Staff123!`, `Admin123!` (see the README).
5. Have `docs/uml/class.png` and `docs/uml/sequence-order-approval.png` open in a tab, in case
   the instructor asks to see the design behind a step.

Seed state you will rely on:

- **Kaya Fren Debriyaj** (clean): a pending water pump order, an advance payment.
- **Yildiz Oto Servis** (near its limit): balance ₺46.450 of ₺50.000 and a pending ₺6.800 order.
- **Demir Motor Tamir** (overdue): an invoice 30 days past due (₺9.430 still open), limit ₺40.000,
  available credit ₺24.250, policy v1 allows at most 15 overdue days.

## 1. Introduction (0:00–0:45)

Say: Ajil is a digital credit ledger (veresiye defteri) between one spare-parts supplier and the
workshops that buy on account. The supplier extends the credit; Ajil keeps the record and makes
sure balances stay correct as orders, payments and returns interact.

Show the README architecture section briefly: NestJS API (controllers → services → domain →
repositories), React web app, PostgreSQL.

## 2. Workshop places an order with a credit preview (0:45–1:45)

**Window A, `kaya@ajil.local`**

1. **Catalogue**: search "brake", filter by brand, add a part to the cart.
2. **Cart**: point at the **Credit preview** (limit, balance, approved-not-delivered, available).
3. Press **Place order on credit**. **My orders** shows it as pending.

Explain: the preview is only a guide; the real credit check runs again at approval, inside a
transaction. Prices are copied to the order lines at order time.

## 3. Supplier approves: Strategy + State + Observer (1:45–3:30)

**Window B, `staff@ajil.local`**

1. **Dashboard**: total receivables, overdue amount, pending approvals, workshops near their limit
   (Yildiz is listed).
2. **Orders** (pending): open Kaya's order and press **Show credit check**: three rules, each with
   its own result.
3. Press **Approve**. The order becomes APPROVED.
4. Open Yildiz's pending ₺6.800 order and press **Approve**. It is **rejected automatically** with
   the reason from `CreditLimitRule` (exposure + order > limit).
5. **Window A**: **Notifications** shows "Your order … was approved".

Explain:
- **Strategy**: `CreditRule` interface with `AccountStatusRule`, `OverdueInvoiceRule` and
  `CreditLimitRule` (`apps/api/src/credit/domain/rules/`). `CreditApprovalService` runs them in
  order. A new rule is a new class registered in the module, with no change to existing code
  (Open/Closed).
- **State**: `Order` holds an `OrderState` object (`PendingApprovalState`, `ApprovedState`, …).
  Approving a rejected order throws `IllegalOrderTransitionError` (409).
- **Race condition safety**: approval runs in one transaction with
  `SELECT … FOR UPDATE` on the credit account row, so two simultaneous approvals cannot jointly
  exceed the limit (integration test "does not let two simultaneous approvals jointly exceed the
  limit").
- **Explainable decisions**: the order stores a snapshot (limit, exposure, available, rule results,
  policy version).
- **Observer**: the service only emits `order.approved`; `DomainEventNotificationListener`
  creates the notification. The order service does not know how notifications are sent.

## 4. Credit policy v2: Demir's order is approved (3:30–5:30)

This shows that rules can change without being retroactive.

1. **Window A**, log in as `demir@ajil.local`. **My orders** shows a rejected order with the
   reason "Invoice … is overdue …". **My invoices** shows the overdue invoice.
2. **Catalogue**: add 4 × "Front brake pad set" (BRK-PAD-001, ₺1.450 each = ₺5.800) and
   **Place order on credit**. The preview shows it fits the available credit.
3. **Window B**, still as staff: **Orders** → Demir's new order → **Show credit check**:
   `CreditLimitRule` passes, but `OverdueInvoiceRule` fails (30 days overdue, maximum 15 under
   policy v1). Do **not** approve yet.
4. Log out and log in as `admin@ajil.local`. **Credit policy**: version 1 is in force. Add a new
   version: payment term 30, **max overdue before hold 45**, due-soon reminder 3, effective date
   empty (= now). Version 2 is now in force; version 1 is unchanged in the list.
5. **Orders** → Demir's order → **Approve**. It is approved. Expand the credit check: the stored
   snapshot shows "Policy version 2" and `OverdueInvoiceRule` passed (30 ≤ 45).
6. Point out that the earlier rejected order of Demir still shows its old reason and policy v1.

Explain:
- **Rule 6, changes are not retroactive**: a policy change is a new row (`CreditPolicy` version
  n+1) that cannot start in the past; old decisions keep the version they used. Existing invoices
  keep their due dates (integration test "does not change existing invoices").
- The same Strategy rules read their thresholds from the policy in force; no rule code changed.
- Who changed the policy and when is stored (`createdById`, audit log).

## 5. Delivery → invoice → ledger: Factory (5:30–6:45)

**Window B, admin (or staff)**

1. **Deliveries**: Kaya's order approved in step 3 → record the delivery. An invoice appears in the list
   with due date = delivery date + payment term.
2. **Window A**, log in as `kaya@ajil.local`: **My invoices** shows the new invoice;
   **Account statement** shows a debit line and the running balance.

Explain:
- **Factory**: `LedgerEntryFactory` creates every ledger entry with the right sign (invoice +,
  payment −, return credit −) and reference, in one place.
- **Append-only ledger**: a PostgreSQL trigger blocks UPDATE and DELETE on `LedgerEntry`
  (integration test "rejects UPDATE on a ledger entry at the database level"). Corrections are
  new `REVERSAL` entries.
- **Balances are derived**: balance = SUM(ledger amounts); there is no balance column.
- Kaya's ₺600 advance (from the seed) was applied to the new invoice in the same transaction:
  the invoice shows as partially paid at once.

## 6. Payment with FIFO allocation (6:45–7:45)

**Window B, staff or admin**

1. **Payments** → choose **Demir Motor Tamir**, amount `5.000`, method cash → record.
2. **Recent payments**: the payment was allocated to the oldest open invoice first.
3. **Window A** as Demir (or Workshops & credit in window B): the overdue invoice is now
   partially paid with a lower open amount.

Explain:
- **Strategy again**: `PaymentAllocationStrategy` with `FifoAllocationStrategy` (oldest due date
  first). Overpayment stays as an advance and is used for the next invoice.
- **Money**: an immutable value object in integer kuruş; no floating point anywhere.
- **Invoice status is derived**: open amount = amount − payments − return credits.

## 7. Partial return (7:45–8:45)

1. **Window A**, Kaya: **Returns** → choose the invoice, return 1 unit, give a reason. Trying a
   quantity above "invoiced − already returned" is refused.
2. **Window B**: **Returns** → approve → **Received**.
3. **Window A**: **Account statement** shows a return credit line; the invoice's open amount
   dropped.

Explain: the return process is a second **State** pattern (`ReturnRequestedState` →
`ReturnApprovedState` → `ReturnReceivedState`). A return on an already paid invoice becomes credit
that pays other open invoices.

## 8. Reminders and security (8:45–9:30)

1. **Window B**, admin: **Dashboard** → **Run reminder job now**. The result lists due-soon and
   overdue invoices; running it again creates no duplicates.
2. Mention the daily `@Cron` job at 08:00 Istanbul time runs the same use case.
3. Security in one sentence each: JWT in an httpOnly cookie, role guards on every endpoint, a
   workshop gets 403 for another workshop's data, every input is validated (400), errors never
   leak internals, login is rate-limited.

## 9. Quality and wrap-up (9:30–10:00)

Show `docs/TEST_REPORT.md` (generated from a real run with `npm run test:report`: unit,
integration and web unit tests with coverage), `docs/REQUIREMENTS_CHECKLIST.md` and the Git
history (`git log --oneline`, feature branches merged via pull requests).

## If something goes wrong

- Dates look wrong (no overdue invoice): run `npm run db:reset` again.
- "Too many requests" on login: the login is limited to 5 attempts a minute; wait a minute.
- A step was done twice (e.g. the order is already approved): the State pattern refuses it with a
  clear 409 message, which is itself a good thing to show.
