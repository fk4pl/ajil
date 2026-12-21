# Ajil: Supplier Trade Credit Platform

Ajil is a **digital credit ledger** (the traditional "veresiye defteri") for an automotive
spare-parts supplier and the repair workshops that buy from it on account.

- A workshop orders parts on credit and follows its account statement.
- The supplier approves orders after a credit check and records deliveries, payments and returns.
- The system reminds workshops of invoices that are due soon or overdue.
- History is never deleted or changed: the ledger is append-only.

Ajil does not lend or move money; the supplier gives the credit and Ajil keeps the record.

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
  `PLANTUML_LIMIT_SIZE=16384 plantuml -tpng docs/uml/*.puml` (the limit keeps the wide class
  diagram from being cut off)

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

The server checks these settings at start-up and stops if one is missing or invalid.
`apps/api/.env.test` has the same variables but must point to the `ajil_test` database, because the
integration tests reset it. Only the `.example` files are committed.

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

Seed dates are relative to the day the seed runs. Run `npm run db:reset` on the morning of a demo,
so the "due soon" and "overdue" cases are correct.

## User guide

Log in at <http://localhost:5173> with one of the demo users above. The sidebar shows only the
screens of your role, and the server checks the role on every request. Amounts are shown and typed
in Turkish lira ("₺10.000,50", "10000,50"). An unknown address shows **Page not found** with a
**Go to home page** link.

![Login page](docs/images/01-login.png)

### Workshop screens

**Catalogue.** Active spare parts with SKU, brand, fitting vehicles and price. Search by name,
SKU, brand or vehicle, or filter by brand. Enter a quantity and press **Add to cart**.

![Catalogue with a search and the brand filter](docs/images/02-catalogue.png)

**Cart.** The chosen parts and the total. The **Credit preview** shows the limit, balance,
approved orders not yet delivered and available credit, and whether the order fits. Press **Place
order on credit**; the order then waits for approval, when the real credit check runs.

![Cart with the credit preview](docs/images/03-cart.png)

**My orders.** Every order with its status, lines and total. A rejected order shows the reason.
A pending order can be cancelled here.

![My orders with a rejected order and its reason](docs/images/04-my-orders.png)

**My invoices.** Every invoice with dates, amount, open amount and status (Open, Partially paid,
Paid, Overdue). **Details** opens one invoice with its parts and the total, paid, return credit and
open amount. **Print** prints it without the menu and buttons.

![My invoices with an open and an overdue invoice](docs/images/05-my-invoices.png)

**Account statement.** Date, description, debit (invoices), credit (payments and returns) and the
running balance. The last balance is what the workshop owes; a negative balance is an advance.
**Download CSV** saves it as a file that opens correctly in Excel.

![Account statement with the running balance](docs/images/06-statement.png)

**Returns.** Under **Request a return**, choose an invoice, enter the quantities (up to what can
be returned) and a reason, and press **Send request**. **My return requests** shows each request's
status and which invoices the credit went to.

![Return request form with the returnable quantities](docs/images/07-return-request.png)

**Notifications.** Messages about orders, invoices, payments, returns and due or overdue
invoices. Unread ones are bold; press **Mark as read** to mark one. The red number in the sidebar
is the unread count.

![Notifications list](docs/images/08-notifications.png)

### Supplier screens (staff and admin)

**Dashboard.** Total receivables, overdue amount, orders waiting for approval and workshops using
at least 80% of their limit. Admins also see **Run reminder job now**, which runs the daily
reminders at once (a second run on the same day creates no duplicates).

![Dashboard](docs/images/09-dashboard.png)

**Pending orders** (page title "Orders"). Orders filtered by status (**Pending** by default).
**Show credit check** shows the result of each credit rule without deciding. **Approve** runs the
credit check and approves the order, or rejects it with the reason of the failed rule.
**Reject…** rejects it by hand with a reason. Decided orders stay under **Just decided** with the
outcome and the stored credit check; **Clear** removes them.

![Pending orders with the credit check expanded](docs/images/10-pending-orders.png)

**Workshops & credit.** Every workshop with status, limit, balance, exposure, available credit
and usage. For each workshop:

- **Terms history** (admins: **Change terms / history**) lists every limit and payment term change.
  Admins enter a new limit and term with a reason and press **Save terms**. Existing due dates
  never change.
- Admins can set the status to **Active**, **On hold** or **Blocked** with a reason. Only an active
  workshop's orders can be approved.
- **Statement** opens the workshop's account statement, with **Download CSV**.

![Workshops and credit accounts with the limit history](docs/images/11-workshops-credit.png)

**Deliveries.** Approved orders waiting for delivery. **Record delivery** (with an optional date
and note) creates the invoice; its due date is the delivery date + payment term. The **Invoices**
list below shows all invoices; **Details** opens the printable invoice.

![Deliveries with an approved order and the invoice list](docs/images/12-deliveries.png)

**Payments.** Choose the workshop, enter the amount, method, optional reference and date, and
press **Record payment**. The oldest due invoices are paid first (FIFO); any rest is an advance for
the next invoice. **Recent payments** shows which invoices each payment paid.

![Payment form and recent payments with their allocations](docs/images/13-payments.png)

**Returns** (page title "Return management"). Return requests filtered by status. **Approve** or
**Reject** (with a reason) a request. When the parts arrive, **Parts received** credits the
workshop and lowers the open amount of the invoice (or of other invoices if it is already paid).

![Return management](docs/images/14-returns-management.png)

**Credit policy.** All policy versions (payment term, overdue days before hold, reminder days,
start date), with the current one marked. Admins add a new version that starts now or later;
existing invoices keep their due dates.

![Credit policy versions and the new version form](docs/images/15-credit-policy.png)

**Products.** Create products, change prices, and activate or deactivate them. A price change
affects only new orders.

![Product management](docs/images/16-products.png)

### Admin only

**Users.** Every user with role and workshop. **New workshop** opens a workshop with its credit
limit and first login user in one step. **New staff user** adds a supplier staff login. A used email
or tax number is refused.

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
