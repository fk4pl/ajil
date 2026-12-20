# Team Contributions

Each module was developed on a `feature/<short-name>` branch and merged through a pull request.
Commits are made with each member's own Git identity, so `git log --author` and `git shortlog -sn`
show individual contributions. The table below only lists work that is visible in the Git
history; anything else must be filled in by the team.

## Members

| Member | GitHub | Role in the project |
|--------|--------|---------------------|
| [TO BE COMPLETED BY TEAM: full name] | `fk4pl` | All source code, tests, UML and technical documentation (see below) |
| [TO BE COMPLETED BY TEAM] | [TO BE COMPLETED BY TEAM] | [TO BE COMPLETED BY TEAM] |
| [TO BE COMPLETED BY TEAM] | [TO BE COMPLETED BY TEAM] | [TO BE COMPLETED BY TEAM] |

## Work by phase

| Phase | Module(s) | Branch / pull request | Responsible member |
|-------|-----------|-----------------------|--------------------|
| 0. Setup | Monorepo, Docker database, complete Prisma schema, ledger trigger, `Money`, repository interfaces, domain events, seed data, login and role guards, layout, test infrastructure, docs skeleton | `feature/setup`, PR #1 | `fk4pl` |
| 1. Catalogue and orders | `catalog`, `orders`, `credit` (rules): State and Strategy patterns, credit-checked approval | `feature/orders`, PR #2 | `fk4pl` |
| 2. Delivery, invoicing and ledger | `invoicing`, `ledger`: automatic invoicing, `LedgerEntryFactory`, statement, Observer listener | `feature/invoicing`, PR #3 | `fk4pl` |
| 3. Payments | `payments`: `FifoAllocationStrategy`, advances | `feature/payments`, PR #4 | `fk4pl` |
| 4. Returns | `returns`: return State pattern, quantity checks, return credit | `feature/returns`, PR #5 | `fk4pl` |
| 5. Reminders and dashboard | `notifications`, `reports`, `credit` (policy versions, limit history) | `feature/reminders`, PR #6 | `fk4pl` |
| 6. Quality and delivery | ESLint and Prettier, security review and fixes, missing tests, test report, UML check, README user guide, demo script, SRS, requirements checklist | `feature/quality` | `fk4pl` |

Every commit in the repository up to and including Phase 6 was made by `fk4pl`
(`git shortlog -sn --all`).

## Work outside the repository

The following deliverables are not in the Git history, so they are left for the team to record
truthfully:

- Stakeholder interviews and findings (`docs/SRS.md` section 3.2): [TO BE COMPLETED BY TEAM]
- Industry visit (`docs/INDUSTRY_VISIT.md`): [TO BE COMPLETED BY TEAM]
- Presentation and demo: [TO BE COMPLETED BY TEAM]
- Reviews, testing by hand, screenshots for the README: [TO BE COMPLETED BY TEAM]
