# Team Contributions

Each member develops their module on a `feature/<short-name>` branch and merges it via a pull
request. Each member's commits are made with their own Git identity, so `git log --author` and
`git shortlog -sn` show individual contributions.

| Phase | Module(s) | Folders | Responsible member |
|-------|-----------|---------|--------------------|
| 0. Setup | Monorepo, database, schema, auth, layout, test infrastructure, docs skeleton | whole repository | [TO BE COMPLETED BY TEAM] |
| 1. Catalogue and orders | `catalog`, `orders`, `credit` (rules) | `apps/api/src/{catalog,orders,credit}`, `apps/web/src/pages/{catalog,orders,credit}` | [TO BE COMPLETED BY TEAM] |
| 2. Delivery, invoicing and ledger | `invoicing`, `ledger` | `apps/api/src/{invoicing,ledger}`, `apps/web/src/pages/{invoicing,ledger}` | [TO BE COMPLETED BY TEAM] |
| 3. Payments | `payments` | `apps/api/src/payments`, `apps/web/src/pages/payments` | [TO BE COMPLETED BY TEAM] |
| 4. Returns | `returns` | `apps/api/src/returns`, `apps/web/src/pages/returns` | [TO BE COMPLETED BY TEAM] |
| 5. Reminders and dashboard | `notifications`, `reports`, `credit` (policy versions, limit history) | `apps/api/src/{notifications,reports}`, `apps/web/src/pages/{notifications,reports}` | [TO BE COMPLETED BY TEAM] |
| 6. Quality and delivery | Tests, security review, UML, report, README | `docs/`, `apps/api/test` | [TO BE COMPLETED BY TEAM] |
