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
| `JWT_EXPIRES_IN` | `8h` | How long a login lasts |
| `PORT` | `3000` | API port |
| `WEB_ORIGIN` | `http://localhost:5173` | Allowed browser origin (CORS) |

`apps/api/.env.test` has the same variables but must point to the `ajil_test` database:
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

[TO BE COMPLETED BY TEAM] – a screen-by-screen guide is added as the screens are built.

### Workshop screens
Catalogue, Cart, My orders, My invoices, Account statement, Returns, Notifications.

### Supplier screens
Dashboard, Pending orders, Workshops & credit, Deliveries, Payments, Returns, Credit policy, Products.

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
