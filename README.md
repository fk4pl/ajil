# Ajil: Supplier Trade Credit Platform

Ajil is a **digital credit ledger** (the traditional "veresiye defteri") for an automotive
spare-parts supplier and the repair workshops that buy from it on account.

- A workshop browses the catalogue, places orders on credit and views its account statement.
- The supplier approves orders after a credit check, delivers, invoices, and records payments and returns.
- The system reminds workshops of invoices that are due soon or overdue.
- History is never deleted or overwritten: the ledger is append-only.

Ajil does not lend money or move money; the supplier extends the credit and Ajil keeps the record.

## Documentation

| Document | Content |
|----------|---------|
| [docs/SRS.md](docs/SRS.md) | Requirements and stakeholders |
| [docs/DESIGN.md](docs/DESIGN.md) | Software Design Document (SDD): architecture, modules, data model, design patterns, SOLID, UML diagrams |
| [docs/DECISIONS.md](docs/DECISIONS.md) | What we decided, why, and the alternatives |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | Generated test report (`npm run test:report`) |
| [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md) | Team members and responsibilities |
| [docs/REQUIREMENTS_CHECKLIST.md](docs/REQUIREMENTS_CHECKLIST.md) | Where each instructor requirement is met |
| [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) | Step-by-step 10-minute demo |
| [docs/INDUSTRY_VISIT.md](docs/INDUSTRY_VISIT.md) | Industry visit summary (no visit was made; see SRS section 3.2) |
| [docs/uml/](docs/uml/) | PlantUML sources and PNGs: use-case, class (overview plus one per module and pattern), sequence, state and ER diagrams |

## Requirements

- Node.js 22 or newer, npm 10 or newer
- Docker with Docker Compose (for PostgreSQL 16)
- Optional: PlantUML, to regenerate the diagrams:
  `PLANTUML_LIMIT_SIZE=16384 plantuml -tpng docs/uml/*.puml` (the limit stops the wide class
  diagram from being cut off at 4096 px)

## Installation

```bash
# 1. Start PostgreSQL (creates the "ajil" and "ajil_test" databases)
docker compose up -d

# 2. Install dependencies for all workspaces
npm install

# 3. Create the environment files
cp .env.example apps/api/.env
cp apps/api/.env.test.example apps/api/.env.test
#    then set JWT_SECRET in apps/api/.env to a long random string, e.g.:
#    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 4. Create the tables and load the demo data
npm run db:migrate
npm run db:seed
```

## Configuration (`apps/api/.env`)

| Variable | Example | Meaning |
|----------|---------|---------|
| `DATABASE_URL` | `postgresql://ajil:ajil@localhost:5432/ajil?schema=public` | Development database |
| `JWT_SECRET` | long random string | Signs the login tokens. Keep it secret. |
| `JWT_EXPIRES_IN` | `8h` | How long a login lasts (`30m`, `8h`, `1d` or seconds). The login cookie expires at the same time as the token |
| `NODE_ENV` | `production` | Optional. In production the login cookie is sent only over HTTPS (`Secure`) and the server refuses to start with a `JWT_SECRET` shorter than 32 characters or equal to the example value |
| `PORT` | `3000` | API port |
| `WEB_ORIGIN` | `http://localhost:5173` | Allowed browser origin (CORS) |

The server checks these settings at start-up and stops with a clear message if one is missing
or invalid. `apps/api/.env.test` has the same variables but must point to the `ajil_test` database:
integration tests refuse to run otherwise, because they reset that database.
Only the `.example` files are committed; the real `.env` files are ignored by Git.

## Running

```bash
npm run dev
```

- Web app: <http://localhost:5173>
- API: <http://localhost:3000/api> (the web dev server forwards `/api` to it)

## Commands

| Command | What it does |
|---------|--------------|
| `docker compose up -d` | Start the database |
| `npm run dev` | Run the API and the web app together |
| `npm run db:migrate` | Apply migrations (and create new ones after editing `schema.prisma`) |
| `npm run db:seed` | Load the demo data into an empty database |
| `npm run db:reset` | Drop everything, re-apply migrations and re-seed (dates are recalculated) |
| `npm test` | API unit tests, integration tests, then web unit tests |
| `npm run test:unit` | Unit tests only (no database needed) |
| `npm run test:e2e` | Integration tests against `ajil_test` |
| `npm run test:web` | Web unit tests (Node's built-in test runner, no database needed) |
| `npm run test:report` | Run all tests with coverage and regenerate `docs/TEST_REPORT.md` |
| `npm run lint` | ESLint over both apps (`npm run lint:fix` fixes what it can) |
| `npm run format:check` | Check Prettier formatting (`npm run format` rewrites the files) |
| `npm run build` | Build the API and the web app |

## Demo users

| Role | Email | Password | Scenario |
|------|-------|----------|----------|
| Supplier admin | `admin@ajil.local` | `Admin123!` | Everything, plus credit terms, workshop status, policy versions and users |
| Supplier staff | `staff@ajil.local` | `Staff123!` | Approvals, deliveries, payments, returns |
| Workshop | `yildiz@ajil.local` | `Workshop123!` | **Close to its limit**: an invoice due in 2 days and a pending order larger than the available credit |
| Workshop | `demir@ajil.local` | `Workshop123!` | **Overdue**: an invoice 30 days past due (partially paid) and a rejected order |
| Workshop | `kaya@ajil.local` | `Workshop123!` | **Clean**: a paid invoice with a received return, an advance payment, approved / cancelled / pending orders |

All seed dates are relative to the day the seed runs, so the "due soon" and "overdue" cases are
correct on the day of the demo. Run `npm run db:reset` on the morning of a demo to refresh them.

## User guide

Log in at <http://localhost:5173> with one of the demo users above. The sidebar only shows the
screens of your role; the server checks the role again on every request, so a hidden screen
cannot be reached by typing its address. Amounts are shown in Turkish lira ("₺10.000,50") and
can be typed the same way ("10.000,50" or "10000,50").
An address that matches no screen shows **Page not found** with a **Go to home page** link.

![Login page](docs/images/01-login.png)

### Workshop screens

**Catalogue.** Lists the active spare parts with SKU, brand, the vehicles a part fits and the price.
Type in the search box to search by name, SKU, brand or vehicle, or pick a brand from the filter.
Enter a quantity and press **Add to cart**. Discontinued parts are not shown.

![Catalogue with a search and the brand filter](docs/images/02-catalogue.png)

**Cart.** Shows the chosen parts, quantities and the order total. The **Credit preview** box shows
the credit limit, the current balance, the approved orders not yet delivered and the available
credit, and says whether this order fits. Press **Place order on credit** to send the order; it
waits for the supplier's approval. The preview is only a guide: the real credit check runs again
when the supplier approves.

![Cart with the credit preview](docs/images/03-cart.png)

**My orders.** Every order with its status (pending, approved, delivered, rejected, cancelled),
lines and total. A rejected order shows the reason (for example which invoice is overdue). A
pending order can be cancelled here.

![My orders with a rejected order and its reason](docs/images/04-my-orders.png)

**My invoices.** Every invoice with number, issue date, due date, amount, open amount and status
(Open, Partially paid, Paid, Overdue). The status is calculated from payments and returns, never
stored.
**Details** opens one invoice: number, issue and due date, workshop, the invoiced parts, and the
total, paid, return credit and open amount. **Print** prints it without the menu and buttons.

![My invoices with an overdue and a partially paid invoice](docs/images/05-my-invoices.png)

**Account statement.** The ledger of the workshop: date, description, debit (invoices), credit
(payments and return credits) and the running balance after each line. The last balance is what
the workshop owes; a negative balance is credit in the workshop's favour (an advance).
**Download CSV** saves the statement as a file that opens in Excel with Turkish characters intact
(columns: date, description, debit, credit, balance, and a total row).

![Account statement with the running balance](docs/images/06-statement.png)

**Returns.** Under **Request a return**, choose an invoice; the table shows, for each part, how
many were invoiced and how many are already returned. Enter the quantities and a reason and press
**Send request**. A request above the returnable quantity is refused. **My return requests** shows each
request's status and, once received, which invoices the credit was applied to.

![Return request form with the returnable quantities](docs/images/07-return-request.png)

**Notifications.** Messages about approved or rejected orders, new invoices, payments, returns,
and reminders for invoices due soon or overdue. Unread ones are shown in bold; press **Mark as
read** to mark one as read. The red number next to **Notifications** in the sidebar is the
unread count; it goes down as soon as one is marked read and refreshes every minute.

![Notifications list](docs/images/08-notifications.png)

### Supplier screens (staff and admin)

**Dashboard.** Total receivables, the overdue amount, the number of orders waiting for approval
and the workshops that use at least 80% of their credit limit. Admins also see **Run reminder job
now**, which runs the daily reminder job immediately (useful in a demo; running it twice on the
same day creates no duplicates).

![Dashboard](docs/images/09-dashboard.png)

**Pending orders** (page title "Orders"). All orders, filtered by status (**Pending** by default;
**Approved**, **Rejected**, **All**). **Show credit check** displays the rule-by-rule result for a
pending order (account status, overdue invoices, credit limit with limit, exposure and available
credit) without deciding. **Approve** runs the credit check and approves the order, or rejects it
automatically with the reason of the first failed rule. **Reject…** asks for a reason and rejects
it manually. After a decision the order stays on screen under **Just decided** with the outcome
("Approved", "Rejected automatically by the credit check: …" or "Rejected by you: …") and the
stored credit check, including the policy version used; **Clear** removes these cards.

![Pending orders with the credit check expanded](docs/images/10-pending-orders.png)

**Workshops & credit.** Every workshop with status, limit, balance, approved-not-delivered amount,
exposure, available credit and usage. For each workshop:

- **Terms history** (admins: **Change terms / history**) shows every change of the credit limit and
  payment term with the old and new values, the reason and who made it. Admins can enter a new
  limit and payment term with a reason and press **Save terms**. A new limit only affects later
  credit checks and a new term only invoices issued from now on; existing due dates never move.
- Admins also see a status form: choose **Active**, **On hold** or **Blocked**, give a reason and
  press **Change status**. Only an active workshop's orders can be approved
  (`AccountStatusRule`); the reason is kept in the audit log.
- **Statement** opens the workshop's account statement (the same table the workshop sees, with
  the same **Download CSV** button).

![Workshops and credit accounts with the limit history](docs/images/11-workshops-credit.png)

**Deliveries.** Approved orders waiting for delivery. Press **Record delivery** (optionally with a
date and a note); the invoice is created automatically with due date = delivery date + payment term,
and the amount is added to the workshop's ledger. Below, the **Invoices** list shows all invoices
of all workshops; **Details** opens the printable invoice (see **My invoices**).

![Deliveries with an approved order and the invoice list](docs/images/12-deliveries.png)

**Payments.** Under **Record a payment**, choose the workshop, enter the amount, method,
optional reference and date, and press **Record payment**. The payment is applied to the open invoices oldest-due first (FIFO);
any rest is kept as an advance and used for the next invoice. **Recent payments** shows which
invoices each payment paid and how much credit is left.

![Payment form and recent payments with their allocations](docs/images/13-payments.png)

**Returns** (page title "Return management"). Return requests of all workshops, filtered by
status. A requested return can be approved (**Approve**) or rejected with a reason (**Reject**);
when the parts arrive, press **Parts received** on an approved return, which credits
the workshop and lowers the open amount of the invoice (or of other open invoices if it is
already paid).

![Return management](docs/images/14-returns-management.png)

**Credit policy.** All policy versions (default payment term for new accounts, maximum overdue
days before an account is held, due-soon reminder days, effective date, creator), with the version
in force marked. Admins
can add a new version; it takes effect now or at a later date, never in the past, and existing
invoices keep their due dates.

![Credit policy versions and the new version form](docs/images/15-credit-policy.png)

**Products.** Create products (SKU, name, brand, fitting vehicles, price), change prices and
activate or deactivate products. A price change only affects new orders: order lines keep the
price at order time.

![Product management](docs/images/16-products.png)

### Admin only

**Users.** Lists every user with role and workshop. **New workshop** opens a workshop in one step:
workshop name, tax number (10 or 11 digits), phone, address and credit limit, plus the name, email
and password of its first login user. The account's payment term is the credit policy's default
term for new accounts. **New staff user** adds a supplier staff login. An email or tax number that
is already used is refused.

![Users with the new workshop form](docs/images/17-users.png)

## Project structure

```
apps/
  api/                 NestJS backend
    prisma/            schema.prisma, migrations, seed.ts
    src/<module>/      one folder per business module
    src/shared/        Money, domain events, audit log, transactions
    src/common/        guards, decorators, error filter
    test/              integration tests (Supertest)
    scripts/           test report generator
  web/                 React frontend
    src/pages/<module>/
docs/                  SRS, design, decisions, test report, UML
docker-compose.yml     PostgreSQL 16
```
