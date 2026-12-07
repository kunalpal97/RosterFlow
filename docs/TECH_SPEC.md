# RosterFlow — Master Technical Specification (`TECH_SPEC.md`)

> **Single Source of Truth:** Complete architecture, database schema, RBAC permissions, modular scheduling engine, conflict detection rules, API contracts, and deployment setup for **RosterFlow**.

---

## 1. System Overview & Core Principles
RosterFlow is a production-style **Smart Workforce & Operations Scheduling Platform** for D2C CX/Operations teams managing 30+ specialists across **Pods**, **Brands**, and **Processes** (`CS`, `ACC`, `RET`, `NDR`).

1. **Calendar Separation:** Brand/Process *Operating Calendars* (`ALL_365`, `DAILY_EXCEPT_HOLIDAYS`, `NO_SUNDAYS_OR_HOLIDAYS`) are modeled independently from Employee *Availability & Working Schedules*.
2. **Hard Constraints vs. Soft Preferences:** Approved leaves, `EmployeeAvailability`, employment dates, weekly hour limits, and mandatory client coverage override soft weekly-off preferences.
3. **Zero Silent Failures:** Unsatisfied requirements emit structured `RosterConflict` records (`requiredStaff`, `availableStaff`, `shortage`, `suggestedResolution`).
4. **Controlled Roster Versioning:** Lifecycle `DRAFT → GENERATED / NEEDS_REVIEW → PUBLISHED → SUPERSEDED` with optimistic concurrency (`lockVersion`) and override-preserving regeneration.
5. **Server-Side RBAC & Audit Trail:** Every API route enforces `OPS_MANAGER`, `POD_LEAD`, or `EMPLOYEE` permissions and writes immutable `AuditLog` entries.

---

## 2. Architecture & Folder Structure

```text
shiftcraft/ (RosterFlow)
├── AGENTS.md                        # Cross-agent engineering rules
├── CLAUDE.md                        # Pointer to AGENTS.md & TECH_SPEC.md
├── docs/
│   ├── TECH_SPEC.md                 # Master technical specification
│   ├── IMPLEMENTATION_AUDIT.md      # Phase 1 audit & gap analysis
│   └── PROGRESS.md                  # Phase-by-phase build log
├── prisma/
│   ├── schema.prisma                # Database schema
│   └── seed.ts                      # 32 specialists, 4 D2C Pods, 20 D2C Brands
└── src/
    ├── app/
    │   ├── api/                     # Server-only REST endpoints
    │   │   ├── assignments/
    │   │   ├── audit-logs/
    │   │   ├── auth/[...nextauth]/ & register/
    │   │   ├── availability/
    │   │   ├── brands/
    │   │   ├── conflicts/
    │   │   ├── dashboard/
    │   │   ├── employees/
    │   │   ├── holidays/
    │   │   ├── leaves/
    │   │   ├── pods/
    │   │   ├── processes/
    │   │   ├── rosters/
    │   │   ├── rules/
    │   │   ├── settings/
    │   │   └── users/
    │   ├── login/ & signup/
    │   └── page.tsx                 # Protected App Shell entry
    ├── components/
    │   ├── admin/AdminPanel.tsx
    │   ├── audit/AuditLogPanel.tsx
    │   ├── conflicts/ConflictCenter.tsx & ConflictPanel.tsx
    │   ├── dashboard/OverviewDashboard.tsx
    │   ├── layout/DashboardClient.tsx, ThemeProvider.tsx, ThemeToggle.tsx
    │   ├── management/ManagementHub.tsx
    │   ├── roster/RosterWorkspace.tsx
    │   └── ui/                      # Button, Card, Badge, Input, DatePicker, Skeleton
    ├── lib/
    │   ├── audit/audit.ts
    │   ├── auth/auth.ts, permissions.ts, rbac.ts
    │   ├── db/prisma.ts
    │   ├── scheduler/
    │   │   ├── types.ts             # Pure scheduler interfaces
    │   │   ├── eligibility.ts       # Employment & assignment effective dates, shift overlap
    │   │   ├── constraints.ts       # Month dates, weekly hours, validated backup ranking
    │   │   ├── fairness.ts          # Workload & weekly-off variance metrics
    │   │   ├── conflict-detector.ts # Structured conflict classification
    │   │   ├── generator.ts         # Deterministic monthly generator
    │   │   ├── regeneration.ts      # Override-preserving regeneration
    │   │   ├── engine.ts            # Barrel export
    │   │   ├── db-helpers.ts        # Prisma context loader & conflict sync
    │   │   └── __tests__/engine.test.ts
    │   └── validations/schemas.ts   # Shared Zod schemas
    └── types/index.ts
```

---

## 3. Database Schema (`prisma/schema.prisma`)
- **`OrganizationSettings`**: `organizationName`, `timezone` (`Asia/Kolkata`), `defaultMaxHoursPerWk` (`48`), `standardShiftHours` (`8`).
- **`User`**: `id`, `email`, `name`, `passwordHash`, `role` (`OPS_MANAGER | POD_LEAD | EMPLOYEE`), `isActive`, `employeeId`.
- **`Pod`** & **`Employee`**: `podId`, `isPodLead`, `defaultWeeklyOffDay`, `preferredWeeklyOffDay`, `maxHoursPerWeek`, `joiningDate`, `leavingDate`, `isActive`.
- **`EmployeeAvailability`**: `employeeId`, `date`, `status` (`AVAILABLE | UNAVAILABLE | PREFERRED_OFF`), `reason`.
- **`Brand`**, **`Process`**, **`BrandProcessRule`**: `operatingMode`, `minStaffPerDay`, `customDayMinStaff`, `effectiveFrom`, `effectiveTo`, `isActive`.
- **`EmployeeAssignment`**: `employeeId`, `brandId`, `processId`, `shiftWindow` (`GENERAL | MORNING | EVENING`), `isPrimary`, `priority`, `effectiveFrom`, `effectiveTo`, `isActive`.
- **`PublicHoliday`** & **`LeaveRequest`**: `PLANNED_LEAVE | COMP_OFF | UNPLANNED_ABSENCE`, `PENDING | APPROVED | REJECTED`.
- **`Roster`**, **`RosterEntry`**, **`RosterConflict`**: Versioned (`[month, version]`), `lockVersion` for optimistic concurrency, `requiredStaff`, `availableStaff`, `shortage`, `isResolved`, `resolvedById`, `resolutionNotes`.
- **`AuditLog`**: Immutable activity trail.

---

## 4. Environment Variables (`.env.example`)
- `DATABASE_URL` — SQLite (`file:./dev.db`) locally or PostgreSQL (`postgresql://...`) in production
- `AUTH_SECRET` — NextAuth secret (`openssl rand -base64 32`)
- `NEXTAUTH_URL` — Public base URL
