# RosterFlow — Smart Workforce & Operations Scheduling Platform

**RosterFlow** is an end-to-end workforce scheduling and roster management platform built for D2C CX and operations teams managing 30+ specialists across multiple **Pods**, **Brands**, and **Processes** (`CS`, `ACC`, `Retention`, `NDR`).

It solves the underlying operational scheduling problem: separating **Brand/Process Operating Calendars** from **Employee Availability & Working Schedules**, enforcing **hard constraints vs. soft preferences**, tracking **versioned rosters** with optimistic concurrency, detecting **staffing shortages** with validated backup recommendations, and enforcing **server-side RBAC** with an immutable **Audit Log**.

---

## Key Features
- **Operations Overview Dashboard:** Real DB-calculated KPIs (`Total Employees`, `Active Brands`, `Active Processes`, `Working Shift-Days`, `Coverage %`, `Critical Coverage Gaps`, `Open Conflicts`), Monthly Roster Status, Brand Staffing Distribution, Upcoming Leaves, and Recent Activity.
- **Modular Deterministic Scheduling Engine (`src/lib/scheduler/`):**
  - Clean separation: `types.ts`, `eligibility.ts`, `constraints.ts`, `fairness.ts`, `conflict-detector.ts`, `generator.ts`, `regeneration.ts`.
  - Handles 28/29/30/31-day months, leap years, `Asia/Kolkata` timezone, mid-month join/leave dates, effective-dated assignments/rules, weekly working-hour limits (`maxHoursPerWeek`), and incompatible shift-window overlaps (`MORNING` + `EVENING`).
- **Controlled Roster Versioning & Optimistic Concurrency:**
  - Lifecycle: `DRAFT` → `GENERATED` / `NEEDS_REVIEW` → `PUBLISHED` → `SUPERSEDED`.
  - `lockVersion` prevents silent concurrent overwrites when multiple managers edit simultaneously.
  - Regeneration preserves feasible manual overrides and reports any overrides invalidated by new leaves.
- **5 Stakeholder Views + CSV Export:** Company-Wide, Pod-Wise, Brand-Wise, Process-Wise, and Employee-Wise (Sun–Sat monthly calendar).
- **Conflict Center:** Searchable & filterable conflict tracker (`CRITICAL`, `WARNING`, `INFO`) displaying `requiredStaff`, `availableStaff`, `shortage`, validated backup recommendations, and Resolve/Reopen workflow.
- **RBAC & Audit Trail:** `OPS_MANAGER`, `POD_LEAD`, and `EMPLOYEE` roles enforced server-side on every API route, plus User Management and Organization Settings.

---

## Tech Stack
- **Framework:** Next.js 16 (App Router) + TypeScript
- **UI & Styling:** Tailwind CSS v4, Lucide React, Sonner, custom Month/Date calendar pickers
- **Database & ORM:** Prisma ORM (`sqlite` for local dev, `postgresql` for Neon/Vercel production)
- **Auth & Security:** Auth.js (NextAuth v5) Credentials + JWT, `bcryptjs`, server-side RBAC
- **Validation & Testing:** Zod, Vitest

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   ```bash
   cp .env.example .env
   ```
3. **Push schema & seed realistic 32-employee D2C dataset:**
   ```bash
   npx prisma db push
   npx prisma db seed
   ```
4. **Run tests, lint, build, and start dev server:**
   ```bash
   npm test
   npm run lint
   npm run build
   npm run dev
   ```

### Demo Accounts (Quick Role Switcher on `/login`)
Password for all demo accounts: `password123`
- **Ops Manager:** `ops@shiftcraft.io`
- **Pod Lead (Beauty & Skincare Ops):** `podlead@shiftcraft.io`
- **Employee:** `employee@shiftcraft.io`

---

## Production Deployment (Vercel + Neon PostgreSQL)

1. **Provision PostgreSQL on Neon (or Supabase):**
   - Create a free project on [neon.tech](https://neon.tech) and copy the pooled `DATABASE_URL`.
2. **Switch Prisma provider to PostgreSQL:**
   - In `prisma/schema.prisma`, change `provider = "sqlite"` to `provider = "postgresql"`.
   - Run:
     ```bash
     DATABASE_URL="your-neon-postgres-url" npx prisma db push
     DATABASE_URL="your-neon-postgres-url" npx prisma db seed
     ```
3. **Deploy to Vercel:**
   - Import your GitHub repository in [vercel.com/new](https://vercel.com/new).
   - Add Environment Variables:
     - `DATABASE_URL` = your Neon PostgreSQL URL
     - `AUTH_SECRET` = output of `openssl rand -base64 32`
     - `NEXTAUTH_URL` = your Vercel deployment URL (e.g. `https://rosterflow.vercel.app`)
   - Click **Deploy**.

---

## Demo Video Walkthrough Checklist (3–5 Minutes)
1. **Login & RBAC (0:00–0:45):** Show `/login` Quick Demo Access, sign in as `Ops Manager`, and point out the Left Sidebar & Overview KPIs.
2. **Organization & Working Rules (0:45–1:30):** Open `Brands` & `Working Rules` to show ~80% single-resource vs ~20% multi-resource brands and mixed calendars (`ALL_365` vs `NO_SUNDAYS_OR_HOLIDAYS`).
3. **Roster Generation & 5 Views (1:30–2:45):** Generate `2026-12` roster, inspect Company-Wide, Brand-Wise, and Employee-Wise Sun–Sat calendar views + CSV export.
4. **Conflict Center & Post-Generation Change (2:45–4:00):** Approve a pending leave (or edit a shift manually), show immediate re-validation, `shortage` calculation, validated backup recommendation, and `Audit Log` entry.

---

## Approach Note (For Submission)
> RosterFlow separates brand/process operating calendars from employee availability and models constraints in a deterministic TypeScript engine (`src/lib/scheduler/`) independent of the Next.js UI. Hard constraints (approved leaves, operating calendars, weekly hour limits, and effective dates) always take priority over soft preferences, surfacing structured conflicts (`requiredStaff`, `availableStaff`, `shortage`) and validated backup candidates rather than silently generating invalid rosters. Controlled roster versioning (`lockVersion`), server-side RBAC, and immutable audit logging ensure full operational accountability.

---

## DataStraw Assessment — 8 Architecture Questions

### 1. How is the data model designed?
`Pod` groups `Employee`s (`1:N`, with Pod Leads via `isPodLead`, plus `maxHoursPerWeek`, `joiningDate`, `leavingDate`). `Brand` and `Process` (`CS`, `ACC`, `RET`, `NDR`) are linked via `BrandProcessRule` (`operatingMode`, `minStaffPerDay`, effective dates). `EmployeeAssignment` models many-to-many allocations (`shiftWindow`, effective dates). `EmployeeAvailability` and `LeaveRequest` track employee unavailability independently of client calendars. `Roster` stores versioned runs (`version`, `lockVersion`, `status`) with `RosterEntry` and `RosterConflict` rows, and `AuditLog` records every mutation.

### 2. How does roster generation work?
The deterministic engine (`src/lib/scheduler/generator.ts`) expands the target month, checks employment & assignment effective dates, applies approved leaves and `EmployeeAvailability` as hard unavailability, evaluates client `operatingMode` (`ALL_365`, `DAILY_EXCEPT_HOLIDAYS`, `NO_SUNDAYS_OR_HOLIDAYS`) against `PublicHoliday`s, checks weekly offs and soft preferences, and runs `validateRosterEntries` to emit structured conflicts and `FairnessMetrics`.

### 3. How are single-employee and multi-employee brands handled?
- **Single-resource brands (~80% in seed):** If closed on Sundays/holidays and the employee's off is Sunday, coverage is 100% satisfied. If `ALL_365` with 1 employee, the engine honors their mandatory weekly off and flags a `CRITICAL` `WEEKLY_OFF_VIOLATION` with shortage details rather than silently generating an invalid roster.
- **Multi-resource brands (~20% in seed):** Weekly offs are checked against `totalAssignedToday - alreadyOff - 1 >= requiredStaff`, staggering offs across assigned staff.

### 4. What happens when the only assigned employee is unavailable?
The entry is marked `PLANNED_LEAVE` / `COMP_OFF` / `UNASSIGNED_GAP` (never forced to work), `validateRosterEntries` emits a `CRITICAL` conflict with `requiredStaff`, `availableStaff: 0`, and `shortage`, and `findValidatedBackupCandidates` searches for process-qualified, available, non-overloaded backups—explicitly stating *"No valid replacement is available"* if none qualify.

### 5. How are conflicts detected and resolved?
Conflicts are categorized (`COVERAGE_GAP`, `LEAVE_VIOLATION`, `WEEKLY_OFF_VIOLATION`, `MINIMUM_STAFFING_VIOLATION`, `OVERLAPPING_ASSIGNMENT`, `PROCESS_CLOSED`, `PREFERENCE_VIOLATION`, `WORKING_HOURS_VIOLATION`) and surfaced in the **Conflict Center** with filters, validated backup suggestions, and a Resolve/Reopen workflow audited in `AuditLog`.

### 6. What is automated and what remains under human control?
- **Automated:** Calendar expansion, constraint/overlap/hour-limit validation, post-leave re-validation, override-preserving regeneration, fairness metrics, and backup qualification.
- **Human-controlled:** Publishing rosters, approving leaves, manual shift overrides, resolving conflicts, and confirming overwrites of published versions.

### 7. How will the application scale?
1. Offload large roster generation runs to an async worker queue.
2. Add indexed `month` + `podId` pagination and virtualized grid rendering for 100+ employees.
3. Run PostgreSQL (Neon/Supabase) with connection pooling for concurrent multi-manager production traffic.

### 8. What are the next improvements?
1. One-click "Apply Suggested Backup" directly inside the Conflict Center.
2. Automated weekend/holiday fairness rotation across consecutive months.
3. Webhook/email notifications to Pod Leads when a published roster is modified.
