# AGENTS.md — ShiftCraft Context & Engineering Rules

Welcome to **ShiftCraft** (Smart Roster & Pod Operations Platform).
Before making any changes, read **`docs/TECH_SPEC.md`** (the single source of truth for architecture, database schema, RBAC, scheduling logic, and API contracts) and **`docs/PROGRESS.md`** (current implementation status).

## 1. Project Identity
- **Name:** ShiftCraft
- **Domain:** D2C CX & Operations Workforce Roster Management (30+ employees, Pods, Pod Leads, Brands, Processes, Client-Specific Operating Rules).
- **Primary Priority:** Reliable, deterministic scheduling logic, accurate coverage calculation, and clear conflict detection—never silently generate an invalid roster.

## 2. Tech Stack
- **Framework:** Next.js (App Router) + TypeScript (strict mode)
- **Styling:** Tailwind CSS + `lucide-react`
- **Database & ORM:** PostgreSQL + Prisma ORM (`prisma/schema.prisma`)
- **Auth & RBAC:** Auth.js (NextAuth v5) Credentials + JWT Session + `bcryptjs`
- **Validation:** Zod (`src/lib/validations/`)
- **Testing:** Vitest (`src/lib/scheduler/__tests__/`)

## 3. Architecture & Folder Boundaries
Keep backend, shared contracts, and frontend strictly separated:
- **Backend (Server-only):**
  - `src/app/api/**` — REST API route handlers (must enforce auth + RBAC + Zod validation + audit logging on mutations)
  - `src/lib/scheduler/**` — Pure TypeScript scheduling & conflict-detection engine (no DB or React imports)
  - `src/lib/auth/**` — Session helpers & RBAC permission checks (`OPS_MANAGER`, `POD_LEAD`, `EMPLOYEE`)
  - `src/lib/audit/**` — Immutable audit-log writer (`recordAuditLog`)
  - `src/lib/db/**` — Prisma singleton client
- **Shared Contracts:**
  - `src/lib/validations/**` — Zod schemas shared by API routes and forms
  - `src/types/**` — Shared TypeScript interfaces & enums
- **Frontend (Browser UI):**
  - `src/app/(dashboard)/**`, `src/app/login/**` — App Router pages
  - `src/components/**` — Modular UI components

## 4. Non-Negotiable Engineering Rules
1. **No Hardcoded Operational Data:** All employees, pods, brands, processes, rules, leaves, and holidays must live in PostgreSQL and be manageable from the UI. `prisma/seed.ts` only provides initial realistic 30+ employee sample data.
2. **RBAC on Every Endpoint:** Never rely solely on hiding UI buttons. Every `src/app/api/**` route must verify the authenticated user and role permissions server-side.
3. **Audit Every Mutation:** All create/update/delete/generate/publish/override actions must call `recordAuditLog(...)` inside the same flow or transaction.
4. **Pure Scheduling Engine:** Keep `src/lib/scheduler/` pure and deterministic so it can be unit-tested without a database or browser.
5. **Update Docs:** Whenever you change the schema, API routes, or scheduling rules, update `docs/TECH_SPEC.md` and `docs/PROGRESS.md`.

## 5. Common Commands
- `npm run dev` — Start local dev server
- `npm run build` — Production build + TypeScript check
- `npm run lint` — ESLint check
- `npx prisma migrate dev` — Run database migrations
- `npx prisma db seed` — Seed realistic 30+ employee dataset
- `npm test` — Run scheduling engine unit tests

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
