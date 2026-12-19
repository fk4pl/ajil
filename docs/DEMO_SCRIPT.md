# Demo Script (10 minutes)

A step-by-step walkthrough for the project presentation. Each step says who logs in, what to do,
what to show and which design pattern or rule to explain. Times are a guide; the total is
10 minutes. Button and menu names are written exactly as they appear on screen.

## Before the demo

1. Run `docker compose up -d`, then `npm run db:reset` **on the morning of the demo**. All seed
   dates are relative to the day of the seed, so "due in 2 days" and "30 days overdue" are correct
   today. The reset also removes anything created in a rehearsal, such as policy version 2.
2. Run `npm run dev` and open <http://localhost:5173>.
3. Open two browser windows side by side (or one normal and one private window), so a workshop
   user and a supplier user can stay logged in at the same time:
   - Window A: workshop users (`kaya@ajil.local`, then `demir@ajil.local`)
   - Window B: supplier users (`staff@ajil.local`, then `admin@ajil.local`)
4. Passwords: `Workshop123!`, `Staff123!`, `Admin123!` (see the README). Login allows 5 attempts
   a minute, so avoid typos.
5. Keep `docs/uml/class.png` (overview) and `docs/uml/sequence-order-approval.png` open in a tab, in
   case the instructor asks to see the design behind a step.

The seed state you will rely on:

- **Kaya Fren Debriyaj** (clean):
  - a pending order "Water pump" ₺2.150
  - an approved order of air and cabin filters ₺4.050
  - a ₺600 advance (credit from an earlier payment)
- **Yildiz Oto Servis** (near its limit): balance ₺46.450 of a ₺50.000 limit, and a pending order
  "Battery 12V 60Ah × 2", ₺6.800.
- **Demir Motor Tamir** (overdue):
  - an invoice 30 days past due with ₺9.430 still open
  - limit ₺40.000, available credit ₺24.250
  - policy v1 allows at most 15 overdue days

## 1. Introduction (0:00–0:30)

Say: Ajil is a digital credit ledger (veresiye defteri) between one spare-parts supplier and the
workshops that buy on account. The supplier extends the credit; Ajil keeps the record and keeps
balances correct as orders, payments and returns interact.

Briefly show the architecture: a NestJS API (controller → service → domain → repository), a React
web app and PostgreSQL.

## 2. Workshop places an order with a credit preview (0:30–1:15)

**Window A, `kaya@ajil.local`**

1. **Catalogue**: type "disc" in the search box. On "Front brake disc (pair)", Brembo, BRK-DSC-001,
   ₺3.250, press **Add to cart**.
2. **Cart**: point at the **Credit preview** box: credit limit, current balance, approved but not
   delivered, available credit.
3. Press **Place order on credit**. **My orders** shows a pending order of ₺3.250.

Explain: the preview is only a guide; the real credit check runs again at approval, inside a
transaction. Prices are copied to the order lines at order time.

## 3. Supplier approves: Strategy, State and Observer (1:15–3:00)

**Window B, `staff@ajil.local`**

1. **Dashboard**: total receivables, overdue amount, pending approvals, and the workshops near
   their limit (Yildiz is listed).
2. **Pending orders**: on Kaya's ₺3.250 brake disc order, press **Show credit check**. Each of the
   three rules shows its own result.
3. Press **Approve**. The card moves under **Just decided** with "Approved: every credit rule
   passed."
4. On Yildiz's ₺6.800 battery order, press **Approve**. Under **Just decided** it shows "Rejected
   automatically by the credit check" with the reason from `CreditLimitRule` (exposure + order >
   limit), and the stored credit check opens below.
5. **Window A**: **Notifications** shows that the order was approved.

Explain:
- **Strategy**: the `CreditRule` interface with `AccountStatusRule`, `OverdueInvoiceRule` and
  `CreditLimitRule` (`apps/api/src/credit/domain/rules/`). `CreditApprovalService` runs them in
  order. A new rule is a new class added to the rule list, with no change to existing code
  (Open/Closed).
- **State**: `Order` holds an `OrderState` object (`PendingApprovalState`, `ApprovedState`, …).
  Approving a rejected order throws `IllegalOrderTransitionError` (409).
- **Race condition safety**: approval runs in one transaction with `SELECT … FOR UPDATE` on the
  credit account row, so two simultaneous approvals cannot jointly exceed the limit. The
  integration test "does not let two simultaneous approvals jointly exceed the limit" checks it.
- **Explainable decisions**: the order stores a snapshot of the limit, exposure, available
  credit, rule results and policy version.
- **Observer**: the service only emits `order.approved`; `DomainEventNotificationListener`
  creates the notification. The order service does not know how notifications are sent.

## 4. Credit policy v2: Demir's order is approved (3:00–4:45)

This step shows that rules can change without being retroactive.

1. **Window A**: log in as `demir@ajil.local`.
   - **My orders** shows a rejected order with the reason "Invoice … is overdue …".
   - **My invoices** shows the overdue invoice.
2. **Catalogue**: search "pad". On "Front brake pad set", Bosch, BRK-PAD-001, ₺1.450, enter
   quantity 4 and press **Add to cart**. In the **Cart** the preview shows the ₺5.800 order fits
   the available credit. Press **Place order on credit**.
3. **Window B**, still as staff: **Pending orders** → Demir's ₺5.800 order → **Show credit
   check**.
   - `CreditLimitRule` passes.
   - `OverdueInvoiceRule` fails: 30 days overdue, maximum 15 under policy v1.
   - Do **not** approve yet.
4. Log out, then log in as `admin@ajil.local`. Open **Credit policy**: version 1 is in force. Under
   **New policy version**, enter:
   - Default payment term for new accounts: 30
   - **Max overdue before hold: 45**
   - Due-soon reminder: 3
   - Effective from: leave empty (= now)

   Press **Save as new version**. Version 2 is now in force, and version 1 is unchanged in the list.
5. **Pending orders** → Demir's ₺5.800 order → **Approve**. It appears under **Just decided** as
   approved. The credit check below shows `OverdueInvoiceRule` passed (30 ≤ 45) and "Policy
   version 2".
6. Click the **Rejected** filter. Demir's earlier rejected order still shows its old reason and
   "Policy version 1".

Explain:
- **Rule 6, changes are not retroactive**: a policy change is a new `CreditPolicy` row (version
  n+1) that cannot start in the past, and old decisions keep the version they used. Existing
  invoices keep their due dates.
- The same Strategy rules read their thresholds from the policy in force; no rule code changed.
- Who changed the policy and when is stored (`createdById` and the audit log).

## 5. Putting a workshop on hold: AccountStatusRule (4:45–5:45)

**Window B, `admin@ajil.local`**

1. **Workshops & credit** → Kaya Fren Debriyaj → **Change terms / history**. In the status form
   below, choose "On hold: new orders are rejected", enter the reason "Cheque bounced" and press
   **Change status**.
2. **Window A**: log in as `kaya@ajil.local`. Add "Oil filter", Bosch, OIL-FLT-002, ₺210 to the
   cart and press **Place order on credit**.
3. **Window B**: **Pending orders** → Kaya's ₺210 order → **Approve**. **Just decided** shows
   "Rejected automatically by the credit check: Workshop account is ON_HOLD; orders cannot be
   approved."
4. Back in **Workshops & credit**, set Kaya to "Active: orders can be approved" with the reason
   "Cheque cleared".

Explain: the status is changed under the same row lock as an approval and written to the audit
log with the reason. The rule that rejected the order is the same `AccountStatusRule` class;
nothing in the order code knows about holds.

## 6. Delivery → invoice → ledger: Factory (5:45–6:45)

**Window B, admin (or staff)**

1. **Deliveries**: on Kaya's ₺3.250 brake disc order (approved in step 3; the ₺4.050 filter order
   from the seed is also listed), press **Record delivery**. An invoice appears in the
   **Invoices** list with due date = delivery date + payment term.
2. **Window A**, Kaya:
   - **My invoices** shows the new invoice, already partially paid: the seed's ₺600 advance was
     applied in the same transaction.
   - **Account statement** shows a debit line and the running balance.

Explain:
- **Factory**: `LedgerEntryFactory` creates every ledger entry with the right sign (invoice +,
  payment −, return credit −) and reference, in one place.
- **Append-only ledger**: a PostgreSQL trigger blocks UPDATE and DELETE on `LedgerEntry`, which
  the integration test "rejects UPDATE on a ledger entry at the database level" checks.
  Corrections can only be new entries.
- **Balances are derived**: the balance is the sum of the ledger amounts; there is no balance
  column.

## 7. Payment with FIFO allocation (6:45–7:45)

**Window B**

1. **Payments** → under **Record a payment** choose **Demir Motor Tamir**, amount `5.000`, method
   cash, and press **Record payment**.
2. **Recent payments**: the whole ₺5.000 went to Demir's oldest invoice, the overdue one.
3. **Deliveries** → **Invoices** (or **Workshops & credit** → **Statement** for Demir):
   - That invoice's open amount fell from ₺9.430 to ₺4.430.
   - It is still **Overdue**, because money is still open after its due date.
   - Demir's balance is ₺5.000 lower.

Explain:
- **Strategy again**: `PaymentAllocationStrategy` with `FifoAllocationStrategy` (oldest due date
  first). An overpayment would stay as an advance and pay the next invoice.
- **Money**: an immutable value object in integer kuruş; no floating point anywhere.
- **Invoice status is derived**: open amount = amount − payments − return credits; overdue
  wins over "partially paid" while money is open after the due date.

## 8. Partial return (7:45–8:45)

1. **Window A**, Kaya: **Returns** → under **Request a return** choose the invoice from step 6.
   Enter 1 unit and a reason, then press **Send request**. A quantity above "invoiced − already
   returned" is refused.
2. **Window B**: **Returns** → on the request press **Approve**, then **Parts received**.
3. **Window A**: **Account statement** shows a return credit line, and the invoice's open amount
   dropped.

Explain: the return process is a second **State** pattern (`ReturnRequestedState` →
`ReturnApprovedState` → `ReturnReceivedState`). A return on an already paid invoice becomes credit
that pays other open invoices.

## 9. Reminders, users and security (8:45–9:30)

1. **Window B**, admin: **Dashboard** → **Run reminder job now**. The result lists due-soon and
   overdue invoices; running it again creates no duplicates. The daily `@Cron` job at 08:00
   Istanbul time runs the same use case.
2. **Users**: show the list and the **New workshop** form. A new workshop, its credit account and
   its first login are created in one transaction. The payment term comes from the policy in force
   (its default term for new accounts), and a used email or tax number is refused with 409.
3. Security in one sentence each:
   - The JWT is kept in an httpOnly cookie.
   - Every endpoint has a role guard, and a workshop gets 403 for another workshop's data.
   - Every input is validated (400), and errors never leak internals.
   - Login is rate-limited.

## 10. Quality and wrap-up (9:30–10:00)

Show:
- `docs/TEST_REPORT.md`: generated from a real run with `npm run test:report`. It has unit,
  integration and web tests, the scenario table mapping each required scenario to test IDs, and
  coverage.
- `docs/REQUIREMENTS_CHECKLIST.md`.
- The Git history (`git log --oneline`): feature branches merged through pull requests.

## If something goes wrong

- Dates look wrong (no overdue invoice), or policy version 2 already exists: run
  `npm run db:reset` again.
- "Too many requests" on login: login is limited to 5 attempts a minute; wait a minute.
- A step was done twice (e.g. the order is already approved): the State pattern refuses it with a
  clear 409 message, which is itself a good thing to show.
- Kaya was left on hold after step 5: set it back to "Active" on **Workshops & credit**.
