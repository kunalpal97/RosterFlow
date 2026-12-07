# RosterFlow — Build Progress & Decisions

## Phase Roadmap
- [x] **Phase 1 — Audit & Baseline:** Inspected codebase, documented gaps in `docs/IMPLEMENTATION_AUDIT.md`.
- [x] **Phase 2 — Database & Seed:** Refined `prisma/schema.prisma` (versioned `Roster`, `lockVersion`, `OrganizationSettings` with `Asia/Kolkata`, `EmployeeAvailability`, effective dates, structured `RosterConflict` shortage fields) and re-seeded 32 employees, 4 D2C pods, 20 D2C brands.
- [x] **Phase 3 — Auth, RBAC & Audit:** Added `/api/users` & `/api/settings`, pure `src/lib/auth/permissions.ts`, Pod-Lead scoping on `/api/employees` & `/api/rosters`, and full mutation audit logging.
- [x] **Phase 4 — CRUD & Rules:** Added `PATCH` edit/deactivate support on `/api/employees`, `/api/brands`, `/api/pods`, `/api/rules`, `/api/availability`, and historical-record deletion guards (`409`).
- [x] **Phase 5 — Modular Scheduling Engine:** Refactored `src/lib/scheduler/` into `types.ts`, `eligibility.ts`, `constraints.ts`, `fairness.ts`, `conflict-detector.ts`, `generator.ts`, `regeneration.ts`, and `engine.ts`.
- [x] **Phase 6 — Roster Versioning, 5 Views & Conflict Center:** Controlled lifecycle (`DRAFT` -> `GENERATED` / `NEEDS_REVIEW` -> `PUBLISHED` -> `SUPERSEDED`), optimistic concurrency (`lockVersion`), override-preserving regeneration, CSV export, and `/api/conflicts` Conflict Center.
- [x] **Phase 7 — RosterFlow Left Sidebar & Overview Dashboard:** Persistent collapsible Left Sidebar (`MAIN`, `WORKFORCE`, `OPERATIONS`, `ADMINISTRATION`), breadcrumbs, real DB KPIs (`OverviewDashboard.tsx`), Dark/Light theme, and mobile drawer.
- [x] **Phase 8 — QA, Tests & Docs:** Scenarios A–I + Fairness + RBAC Vitest suite passing (8/8), ESLint clean, Next.js production build passing, `README.md` updated.
