# RosterFlow — Smart Workforce & Operations Scheduling

**RosterFlow** is an end-to-end workforce roster management platform built for D2C CX and operations teams managing 30+ specialists across multiple **Pods**, **Brands**, and **Processes** (`CS`, `ACC`, `Retention`, `NDR`).

It separates **Brand/Process Operating Calendars** from **Employee Availability & Schedules**, enforces **hard constraints vs. soft preferences**, tracks **controlled roster versions** with optimistic concurrency, detects **staffing shortages** with validated backup recommendations, and enforces **server-side RBAC** with an immutable **Audit Log**.

---

## Key Features
- **Operations Overview Dashboard:** Live DB-calculated KPIs (Employees, Active Brands, Processes, Working Shift-Days, Coverage %, Critical Gaps, Open Conflicts), Brand Staffing Distribution, Upcoming Leaves, and Recent Activity.
- **Modular Deterministic Scheduling Engine (`src/lib/scheduler/`):**
  - `eligibility.ts`, `constraints.ts`, `fairness.ts`, `conflict-detector.ts`, `generator.ts`, `regeneration.ts`
  - Handles 28/29/30/31-day months, leap years, `Asia/Kolkata` timezone, mid-month join/leave dates, effective-dated assignments/rules, weekly working-hour limits, and overlapping shift-window checks.
- **Controlled Roster Versioning:** `DRAFT` → `GENERATED` / `NEEDS_REVIEW` → `PUBLISHED` → `SUPERSEDED`, optimistic concurrency (`lockVersion`), override-preserving regeneration, and CSV export.
- **5 Stakeholder Views:** Company-Wide, Pod-Wise, Brand-Wise, Process-Wise, and Employee-Wise (interactive Sun–Sat monthly calendar).
- **Conflict Center:** Searchable & filterable conflict tracker (`CRITICAL`, `WARNING`, `INFO`) with `requiredStaff`, `availableStaff`, `shortage`, validated backup recommendations, and Resolve/Reopen workflow.
- **RBAC & Audit Trail:** `OPS_MANAGER`, `POD_LEAD`, and `EMPLOYEE` roles enforced server-side across all API routes, plus User Management and Organization Settings.

---

## Quick Start (Local Setup)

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
4. **Run tests, lint, and start dev server:**
   ```bash
   npm test
   npm run lint
   npm run dev
   ```

### Demo Accounts (Quick Role Switcher on `/login`)
Password for all demo accounts: `password123`
- **Ops Manager:** `ops@shiftcraft.io`
- **Pod Lead (Beauty & Skincare Ops):** `podlead@shiftcraft.io`
- **Employee:** `employee@shiftcraft.io`

---

## DataStraw Assessment — 8 Architecture Questions

### 1. How is the data model designed?
`Pod` groups `Employee`s (`1:N`, with Pod Leads via `isPodLead` and `maxHoursPerWeek` / `joiningDate` / `leavingDate`). `Brand` and `Process` are linked via `BrandProcessRule` (`operatingMode`, `minStaffPerDay`, effective dates). `EmployeeAssignment` models many-to-many allocations (`shiftWindow`, effective dates). `EmployeeAvailability` and `LeaveRequest` track employee unavailability independently of client calendars. `Roster` stores versioned runs (`version`, `lockVersion`, `status`) with `RosterEntry` and `RosterConflict` rows, and `AuditLog` records every mutation.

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
3. Switch `prisma/schema.prisma` `provider` from `sqlite` to `postgresql` (Neon/Supabase) for concurrent multi-manager production traffic.

### 8. What are the next improvements?
1. One-click "Apply Suggested Backup" directly inside the Conflict Center.
2. Automated weekend/holiday fairness rotation across consecutive months.
3. Webhook/email notifications to Pod Leads when a published roster is modified.
