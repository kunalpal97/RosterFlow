# ShiftCraft — Master Technical Specification (`TECH_SPEC.md`)

> **Single Source of Truth:** This document defines the complete architecture, data model, RBAC permissions, scheduling algorithm, conflict detection rules, API contracts, and deployment setup for **ShiftCraft**.

---

## 1. System Overview & Goals
ShiftCraft is a browser-based **Smart Roster Management System** built for a D2C CX/Operations company managing 30+ employees across multiple operational **Pods**, **Brands**, and **Processes** (`CS`, `ACC`, `Retention`, `NDR`, etc.).

### Core Design Principles
1. **Calendar Separation:** A Brand/Process *Operating Calendar* (when client coverage is required) is modeled independently from an Employee's *Working Schedule* (working days, weekly offs, leaves, comp-offs).
2. **Hard Constraints vs. Soft Preferences:** Client coverage and approved leaves are hard constraints; preferred weekly-off days are soft preferences.
3. **Zero Silent Failures:** If a roster cannot satisfy all constraints, the engine flags exact conflicts with actionable explanations and suggested resolutions.
4. **Full Accountability:** Authentication, Role-Based Access Control (RBAC), and immutable Audit Logs track who changed what and when.
5. **Dynamic Data:** All entities and rules are stored in PostgreSQL and editable from the UI without code changes.

---

## 2. Architecture & Folder Structure

```text
shiftcraft/
├── AGENTS.md                  # Universal AI-agent rules & conventions
├── CLAUDE.md                  # Pointer to AGENTS.md & TECH_SPEC.md
├── docs/
│   ├── TECH_SPEC.md           # This master technical document
│   └── PROGRESS.md            # Build checklist & architectural decisions
├── prisma/
│   ├── schema.prisma          # PostgreSQL database schema
│   └── seed.ts                # Realistic 30+ employee & ~80/20 brand seed
├── src/
│   ├── app/
│   │   ├── api/               # Backend REST endpoints (server-only)
│   │   ├── login/             # Login + Quick Demo Role Switcher
│   │   └── (dashboard)/       # Protected role-aware dashboard pages
│   ├── components/
│   │   ├── layout/            # Sidebar, Topbar, Role badge
│   │   ├── roster/            # 5 Roster views + manual edit drawer
│   │   ├── management/        # Dynamic CRUD modals & tables
│   │   ├── conflicts/         # Conflict panel & resolution suggestions
│   │   └── audit/             # Audit log timeline
│   ├── lib/
│   │   ├── auth/              # Auth.js config + RBAC guards
│   │   ├── audit/             # recordAuditLog() helper
│   │   ├── db/                # Prisma client singleton
│   │   ├── scheduler/         # Pure TypeScript scheduling & conflict engine
│   │   └── validations/       # Shared Zod schemas
│   └── types/                 # Shared TypeScript types
└── .env.example               # Required environment variables
```

---

## 3. Role-Based Access Control (RBAC) & Audit Logging

### Roles
| Role | Code | Capabilities |
| :--- | :--- | :--- |
| **Ops Manager** | `OPS_MANAGER` | Full CRUD on Pods, Brands, Processes, Employees, Rules, Holidays; Generate & Publish monthly rosters; Override conflicts; View full Audit Log. |
| **Pod Lead** | `POD_LEAD` | View Company roster; Manage & edit roster/assignments for **their own Pod**; Approve/reject Leave & Comp-off requests in their Pod; View Pod Audit Log. |
| **Employee** | `EMPLOYEE` | View their **own Employee-wise schedule**; Submit Leave / Comp-off requests; Set preferred weekly-off day. |

### Audit Log (`AuditLog`)
Every state-changing operation writes:
- `actorId`, `actorEmail`, `actorRole`
- `action` (e.g., `ROSTER_GENERATED`, `SHIFT_EDITED`, `LEAVE_APPROVED`, `ASSIGNMENT_CREATED`, `RULE_UPDATED`)
- `entityType` (`Roster`, `RosterEntry`, `LeaveRequest`, `BrandProcessRule`, `EmployeeAssignment`, etc.)
- `entityId`
- `summary` (human-readable description)
- `metadata` (`{ before, after }` JSON)
- `createdAt`

---

## 4. Database Schema (Conceptual Model)

1. **`User`**: `id`, `email`, `passwordHash`, `name`, `role` (`OPS_MANAGER | POD_LEAD | EMPLOYEE`), `employeeId` (optional 1:1 link).
2. **`Pod`**: `id`, `name`, `description`, `leadId` (links to Employee who is Pod Lead).
3. **`Employee`**: `id`, `name`, `email`, `podId`, `isPodLead`, `defaultWeeklyOffDay` (`0..6`, Sunday=0), `preferredWeeklyOffDay` (`0..6` nullable), `isActive`.
4. **`Brand`**: `id`, `name`, `code`, `isActive`.
5. **`Process`**: `id`, `name` (e.g., `Customer Support`, `Abandoned Cart Conversions`, `Retention`, `NDR`), `code` (`CS`, `ACC`, `RET`, `NDR`).
6. **`BrandProcessRule`**: `id`, `brandId`, `processId`, `operatingMode` (`ALL_365` | `DAILY_EXCEPT_HOLIDAYS` | `NO_SUNDAYS_OR_HOLIDAYS`), `minStaffPerDay` (int, default 1), `customDayMinStaff` (optional JSON overrides per weekday).
7. **`EmployeeAssignment`**: `id`, `employeeId`, `brandId`, `processId`, `isPrimary` (bool), `priority` (int).
   - Supports: 1 employee handling all processes for a brand (~80% pattern), 2–3 employees splitting processes on a brand, or multiple employees sharing the same process.
8. **`PublicHoliday`**: `id`, `date` (YYYY-MM-DD), `name`, `isNational`.
9. **`LeaveRequest`**: `id`, `employeeId`, `date` (YYYY-MM-DD), `type` (`PLANNED_LEAVE` | `COMP_OFF` | `UNPLANNED_ABSENCE`), `status` (`PENDING` | `APPROVED` | `REJECTED`), `reason`, `reviewedById`.
10. **`Roster`**: `id`, `month` (`YYYY-MM`), `status` (`DRAFT` | `PUBLISHED`), `generatedById`, `publishedAt`, `conflictCount`.
11. **`RosterEntry`**: `id`, `rosterId`, `employeeId`, `date` (`YYYY-MM-DD`), `status` (`WORKING` | `WEEKLY_OFF` | `PUBLIC_HOLIDAY` | `PLANNED_LEAVE` | `COMP_OFF` | `UNASSIGNED_GAP`), `assignedBrandProcesses` (JSON/relation of `{ brandId, processId }`), `isManualOverride`, `notes`.
12. **`RosterConflict`**: `id`, `rosterId`, `date`, `brandId`, `processId`, `employeeId` (nullable), `severity` (`CRITICAL` | `WARNING`), `type` (`NO_COVERAGE` | `INSUFFICIENT_STAFF` | `LEAVE_COVERAGE_CLASH` | `WEEKLY_OFF_CLASH` | `MULTI_BRAND_RIPPLE` | `PREFERENCE_OVERRIDDEN`), `message`, `suggestedResolution`, `isResolved`.
13. **`AuditLog`**: Immutable activity trail.

---

## 5. Scheduling & Conflict Detection Engine (`src/lib/scheduler/`)

### Inputs
- Target `month` (`YYYY-MM`)
- Active `BrandProcessRule`s
- Active `Employee`s & `EmployeeAssignment`s
- `PublicHoliday`s in target month
- Approved `LeaveRequest`s in target month

### Deterministic Generation Algorithm
1. **Build Operating Calendar:** For each `(brand, process)` and each day `d` in the month, determine `isRequiredDay` and `requiredStaff`:
   - `ALL_365`: always required (including Sundays & holidays).
   - `DAILY_EXCEPT_HOLIDAYS`: required unless `d` is a `PublicHoliday`.
   - `NO_SUNDAYS_OR_HOLIDAYS`: required unless `d` is Sunday or `PublicHoliday`.
2. **Determine Employee Hard Unavailability:** For each employee and day `d`, mark `PLANNED_LEAVE` / `COMP_OFF` / `UNPLANNED_ABSENCE` if an approved leave exists.
3. **Assign Weekly Offs & Evaluate Coverage:**
   - First honor employee `defaultWeeklyOffDay` / `preferredWeeklyOffDay` if doing so does **not** break `minStaffPerDay` for any assigned `(brand, process)`.
   - **Single-Resource Brand Rule (~80% brands):** If a solo employee's weekly off falls on a required `ALL_365` / `DAILY_EXCEPT_HOLIDAYS` day and no backup is assigned, the engine checks if shifting the weekly off to a non-required day resolves it; if the brand runs 365 days with only 1 assigned employee and no backup, it **flags a `CRITICAL` conflict** (`NO_COVERAGE` / `WEEKLY_OFF_CLASH`) and recommends assigning a backup or rotating pod cover—never silently leaving a gap unmarked.
   - **Multi-Resource Brand Rule (~20% brands):** Stagger weekly offs across assigned employees so `minStaffPerDay` is preserved every required day.
   - **Soft Preference Override:** If a required coverage day forces overriding a `preferredWeeklyOffDay`, schedule the employee as `WORKING` (hard constraint wins) and log a `WARNING` (`PREFERENCE_OVERRIDDEN`).
4. **Validate & Emit Conflicts:**
   - `NO_COVERAGE` (CRITICAL): Required `(brand, process)` on day `d` has 0 working assigned employees.
   - `INSUFFICIENT_STAFF` (CRITICAL): Working assigned employees < `minStaffPerDay`.
   - `MULTI_BRAND_RIPPLE` (WARNING/CRITICAL): One employee's leave/off creates gaps across ≥2 brands simultaneously.
   - `PREFERENCE_OVERRIDDEN` (WARNING): Employee's preferred off day was overridden to maintain mandatory client coverage.
5. **Post-Generation Change Impact (`simulateChange` / `revalidateRoster`):**
   - When an employee requests/gets approved leave after generation, or an Ops Manager manually edits a `RosterEntry`, re-run validation for affected `(brand, process, date)` cells, surface new conflicts immediately, and compute **Backup Candidate Suggestions** (active employees in the same Pod or with matching Process experience who are free or have capacity on that day).

---

## 6. Required Views & API Endpoints

### 5 Stakeholder Roster Views
1. **Company-Wide View:** Monthly matrix across all pods & employees + daily coverage health bar.
2. **Pod-Wise View:** Filtered by Pod & Pod Lead.
3. **Brand-Wise View:** Brand → Processes → Assigned Employees + daily `required vs. actual` coverage indicator.
4. **Process-Wise View:** Process (`CS`, `ACC`, `Retention`, `NDR`) → staffing across brands.
5. **Employee-Wise View:** Individual monthly calendar showing `WORKING`, `WEEKLY_OFF`, `PUBLIC_HOLIDAY`, `PLANNED_LEAVE`, `COMP_OFF`, and assigned brands/processes.

### API Route Groups (`src/app/api/`)
- `/api/auth/[...nextauth]` & `/api/auth/session`
- `/api/pods` (GET, POST, PATCH, DELETE)
- `/api/brands` (GET, POST, PATCH, DELETE)
- `/api/processes` (GET, POST, PATCH, DELETE)
- `/api/employees` (GET, POST, PATCH, DELETE)
- `/api/assignments` (GET, POST, DELETE)
- `/api/rules` (GET, POST, PATCH, DELETE)
- `/api/holidays` (GET, POST, DELETE)
- `/api/leaves` (GET, POST, PATCH [approve/reject + live roster impact])
- `/api/rosters` (GET, POST [generate], PATCH [manual entry edit / publish])
- `/api/audit-logs` (GET)

---

## 7. Environment Variables (`.env.example`)
- `DATABASE_URL` — PostgreSQL connection string
- `AUTH_SECRET` — NextAuth secret key
- `NEXTAUTH_URL` — Public base URL (e.g. `http://localhost:3000` or Vercel URL)
