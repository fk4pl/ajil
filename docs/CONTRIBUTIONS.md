# Team Contributions

The four team members worked side by side. The project scope, the architecture, the design
decisions and the main features were developed together. The author of each commit is the member
who led that piece of work, so `git log --author` and `git shortlog -sn` show who led what. Every
feature was developed on its own branch and merged through a pull request (PR).

## Members

| Member | GitHub | Led |
|--------|--------|--------------------|
| Muhammet Furkan Kaplan | `fk4pl` | Architecture; core business logic (credit, ledger, payments, returns, reminders, user management); test infrastructure |
| Adem Özyılmaz | `Ademozy` | Date formatting; unread notification badge; 404 page; Software Design Document (SDD) |
| Berat Eker | `berathendrxx` | SRS stakeholder analysis; industry visit note; statement CSV download; this document; plain-English SRS |
| Ali Can Kumru | `lordkoyun` | Printable invoice page; README screenshots and user guide |

## Contributions by member

### Muhammet Furkan Kaplan (`fk4pl`)

Led: the architecture, the core business logic (credit, ledger, payments, returns, reminders, user
management) and the test infrastructure.

| Feature | What was built | Pull request |
|---------|----------------|--------------|
| Setup and architecture | Monorepo, Docker database, complete Prisma schema, ledger trigger, `Money`, repository interfaces, domain events, seed data, login and role guards, layout, test infrastructure, docs skeleton | #1 (`feature/setup`) |
| Orders and credit approval | `catalog`, `orders`, `credit`: products, cart, orders, State pattern for the order lifecycle, Strategy pattern for the credit rules, credit-checked approval and rejection | #2 (`feature/orders`) |
| Invoicing and ledger | `invoicing`, `ledger`: deliveries, automatic invoices, `LedgerEntryFactory`, account statement, notification listener (Observer) | #3 (`feature/invoicing`) |
| Payments | `payments`: payment recording, `FifoAllocationStrategy`, advances | #4 (`feature/payments`) |
| Returns | `returns`: return requests, State pattern for the return lifecycle, quantity checks, return credit | #5 (`feature/returns`) |
| Reminders and dashboard | `notifications`, `reports`, `credit`: daily reminder job, notifications, supplier dashboard, credit policy versions, limit history | #6 (`feature/reminders`) |
| User management, tests and documentation | `users` module (staff users and new workshops), ESLint and Prettier, security review and fixes, missing tests, test report, UML check, README, demo script, SRS, requirements checklist | #7 (`feature/quality`) |

### Adem Özyılmaz (`Ademozy`)

Led: date formatting, the unread notification badge, the 404 page and the Software Design Document (SDD).

| Feature | What was built | Pull request |
|---------|----------------|--------------|
| Date formatting | Shared `formatDate` / `formatDateTime` helpers with unit tests, plain dates read as local calendar days, every screen showing DD.MM.YYYY, regenerated test report | #8 (`feature/date-format`) |
| Unread notification badge | Unread count next to **Notifications** in the sidebar, updated when a notification is marked read, with unit tests (D-60) | #12 (`feature/notification-badge`) |
| 404 page | "Page not found" page with a link to the home page for unknown addresses (D-60) | #12 (`feature/notification-badge`) |
| Software Design Document | `docs/DESIGN.md` restructured as an SDD with contents, purpose and scope, definitions and all UML diagrams embedded | #13 (`docs/sdd`) |
| Plain SDD wording | `docs/DESIGN.md` rewritten in short sentences and plain English; shorter OOP/SOLID table | #17 (`docs/sdd-plain`) |

### Berat Eker (`berathendrxx`)

Led: the SRS stakeholder analysis, the industry visit note, the statement CSV download, this document
and the plain-English SRS.

| Feature | What was built | Pull request |
|---------|----------------|--------------|
| SRS stakeholder analysis | Stakeholder analysis and findings from desk research in `docs/SRS.md`, stakeholder needs SN-01 to SN-08 linked to the functional requirements | #9 (`feature/stakeholder-analysis`) |
| Industry visit note | `docs/INDUSTRY_VISIT.md` records that no industry visit was carried out | #9 (`feature/stakeholder-analysis`) |
| Statement CSV download | **Download CSV** on the account statement (workshop and supplier view), UTF-8 BOM for Excel, with unit tests (D-58) | #10 (`feature/statement-csv`) |
| Team contributions | This document; development phase names replaced with feature names in the documentation | #15 (`docs/contributions`), #16 (`docs/contributions-lead`) |
| Plain SRS wording | `docs/SRS.md` rewritten in short sentences and plain English; scope matched to the user management screen | #18 (`docs/plain-srs-readme`) |

### Ali Can Kumru (`lordkoyun`)

Led: the printable invoice page and the README screenshots and user guide.

| Feature | What was built | Pull request |
|---------|----------------|--------------|
| Printable invoice page | Invoice detail page with a **Print** button; menu and buttons hidden when printing; unit tests (D-59) | #11 (`feature/invoice-print`) |
| README screenshots and user guide | A screenshot of every screen in the README user guide (`docs/images/`) | #14 (`docs/screenshots`) |
| Plain README wording | README overview and user guide rewritten in short sentences and plain English | #18 (`docs/plain-srs-readme`) |
