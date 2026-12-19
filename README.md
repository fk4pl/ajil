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
| [docs/DESIGN.md](docs/DESIGN.md) | Architecture, modules, data model, design patterns, SOLID |
| [docs/DECISIONS.md](docs/DECISIONS.md) | What we decided, why, and the alternatives |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | Generated test report (`npm run test:report`) |
| [docs/CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md) | Team members and responsibilities |
| [docs/REQUIREMENTS_CHECKLIST.md](docs/REQUIREMENTS_CHECKLIST.md) | Where each instructor requirement is met |
| [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) | Step-by-step 10-minute demo |
| [docs/INDUSTRY_VISIT.md](docs/INDUSTRY_VISIT.md) | Industry visit summary (template) |
| [docs/uml/](docs/uml/) | PlantUML sources and PNGs |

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
| Supplier admin | `admin@ajil.local` | `Admin123!` | Everything, including credit limits and policy |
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

[SCREENSHOT: Login page]

### Workshop screens

**Catalogue.** Lists the active spare parts with SKU, brand, the vehicles a part fits and the price.
Type in the search box to search by name, SKU, brand or vehicle, or pick a brand from the filter.
Enter a quantity and press **Add** to put the part in the cart. Discontinued parts are not shown.

[SCREENSHOT: Catalogue with a search and the brand filter]

**Cart.** Shows the chosen parts, quantities and the order total. The **Credit preview** box shows
the credit limit, the current balance, the approved orders not yet delivered and the available
credit, and says whether this order fits. Press **Place order on credit** to send the order; it
waits for the supplier's approval. The preview is only a guide: the real credit check runs again
when the supplier approves.

[SCREENSHOT: Cart with the credit preview]

**My orders.** Every order with its status (pending, approved, delivered, rejected, cancelled),
lines and total. A rejected order shows the reason (for example which invoice is overdue). A
pending order can be cancelled here.

[SCREENSHOT: My orders with a rejected order and its reason]

**My invoices.** Every invoice with number, issue date, due date, amount, open amount and status
(Open, Partially paid, Paid, Overdue). The status is calculated from payments and returns, never
stored.

[SCREENSHOT: My invoices with an overdue and a partially paid invoice]

**Account statement.** The ledger of the workshop: date, description, debit (invoices), credit
(payments and return credits) and the running balance after each line. The last balance is what
the workshop owes; a negative balance is credit in the workshop's favour (an advance).

[SCREENSHOT: Account statement with the running balance]

**Returns.** Under **Request a return**, choose an invoice; the table shows, for each part, how
many were invoiced and how many are already returned. Enter the quantities and a reason and send
the request. A request above the returnable quantity is refused. **My return requests** shows each
request's status and, once received, which invoices the credit was applied to.

[SCREENSHOT: Return request form with the returnable quantities]

**Notifications.** Messages about approved or rejected orders, new invoices, payments, returns,
and reminders for invoices due soon or overdue. Unread ones are shown in bold; press **Mark as
read** to mark one as read.

[SCREENSHOT: Notifications list]

### Supplier screens (staff and admin)

**Dashboard.** Total receivables, the overdue amount, the number of orders waiting for approval
and the workshops that use at least 80% of their credit limit. Admins also see **Run reminder job
now**, which runs the daily reminder job immediately (useful in a demo; running it twice on the
same day creates no duplicates).

[SCREENSHOT: Dashboard]

**Orders.** All orders, filtered by status (pending by default). **Show credit check** displays
the rule-by-rule result for a pending order (account status, overdue invoices, credit limit with
limit, exposure and available credit) without deciding. **Approve** runs the credit check and
approves the order, or rejects it automatically with the reason of the first failed rule.
**Reject** rejects it manually with a reason. Decided orders keep the snapshot of the values
used at the moment of the decision and the policy version.

[SCREENSHOT: Pending orders with the credit check expanded]

**Workshops & credit.** Every workshop with status, limit, balance, approved-not-delivered amount,
exposure, available credit and usage. Expand **Limit history** (admins: **Change limit / history**) to see each limit change with the
old and new value, the reason and who made it. Admins can enter a new limit and a reason; the
change applies to later credit checks only.

[SCREENSHOT: Workshops and credit accounts with the limit history]

**Deliveries.** Approved orders waiting for delivery. Record a delivery (optionally with a date
and a note); the invoice is created automatically with due date = delivery date + payment term,
and the amount is added to the workshop's ledger. Below, the **Invoices** list shows all invoices
of all workshops.

[SCREENSHOT: Deliveries with an approved order and the invoice list]

**Payments.** Under **Record a payment**, choose the workshop and enter the amount, method,
optional reference and date. The payment is applied to the open invoices oldest-due first (FIFO);
any rest is kept as an advance and used for the next invoice. **Recent payments** shows which
invoices each payment paid and how much credit is left.

[SCREENSHOT: Payment form and recent payments with their allocations]

**Returns.** Return requests of all workshops. A requested return can be approved or rejected
(with a reason); an approved return is marked **Received** when the parts arrive, which credits
the workshop and lowers the open amount of the invoice (or of other open invoices if it is
already paid).

[SCREENSHOT: Return management]

**Credit policy.** All policy versions (payment term, maximum overdue days before an account is
held, due-soon reminder days, effective date, creator), with the version in force marked. Admins
can add a new version; it takes effect now or at a later date, never in the past, and existing
invoices keep their due dates.

[SCREENSHOT: Credit policy versions and the new version form]

**Products.** Create products (SKU, name, brand, fitting vehicles, price), change prices and
activate or deactivate products. A price change only affects new orders: order lines keep the
price at order time.

[SCREENSHOT: Product management]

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
