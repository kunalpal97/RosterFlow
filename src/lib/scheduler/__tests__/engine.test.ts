import { describe, it, expect } from "vitest";
import {
  generateMonthlyRoster,
  validateRosterEntries,
  regenerateWithOverrides,
  calculateFairnessMetrics,
  type SchedulerEmployee,
  type SchedulerBrandProcessRule,
  type SchedulerAssignment,
} from "../engine";
import { canManagePod } from "@/lib/auth/permissions";

describe("RosterFlow Scheduling Engine — Scenarios A through I & RBAC", () => {
  const emp1: SchedulerEmployee = {
    id: "e1",
    name: "Amit",
    podId: "pod1",
    defaultWeeklyOffDay: 1,
    preferredWeeklyOffDay: 1,
    maxHoursPerWeek: 48,
    joiningDate: null,
    leavingDate: null,
    isActive: true,
  };

  const emp2: SchedulerEmployee = {
    id: "e2",
    name: "Rahul",
    podId: "pod1",
    defaultWeeklyOffDay: 2,
    preferredWeeklyOffDay: 2,
    maxHoursPerWeek: 48,
    joiningDate: null,
    leavingDate: null,
    isActive: true,
  };

  const emp3: SchedulerEmployee = {
    id: "e3",
    name: "Priya",
    podId: "pod1",
    defaultWeeklyOffDay: 0, // Sunday
    preferredWeeklyOffDay: 0,
    maxHoursPerWeek: 48,
    joiningDate: null,
    leavingDate: null,
    isActive: true,
  };

  const emp4Backup: SchedulerEmployee = {
    id: "e4",
    name: "Neha",
    podId: "pod2",
    defaultWeeklyOffDay: 3,
    preferredWeeklyOffDay: 3,
    maxHoursPerWeek: 48,
    joiningDate: null,
    leavingDate: null,
    isActive: true,
  };

  it("SCENARIO A: Two employees required on Sunday; Rahul on leave, Priya weekly off, Amit available -> shortage of 1", () => {
    const rules: SchedulerBrandProcessRule[] = [
      {
        brandId: "fkrt",
        brandCode: "FKRT",
        brandName: "FashionKart",
        processId: "cs",
        processCode: "CS",
        processName: "Customer Support",
        operatingMode: "ALL_365",
        minStaffPerDay: 2,
      },
    ];
    const assignments: SchedulerAssignment[] = [
      { employeeId: "e1", brandId: "fkrt", processId: "cs", isPrimary: true, priority: 1 },
      { employeeId: "e2", brandId: "fkrt", processId: "cs", isPrimary: true, priority: 1 },
      { employeeId: "e3", brandId: "fkrt", processId: "cs", isPrimary: true, priority: 1 },
    ];

    // 2026-12-06 is a Sunday
    const res = generateMonthlyRoster({
      month: "2026-12",
      employees: [emp1, emp2, emp3],
      rules,
      assignments,
      leaves: [{ employeeId: "e2", date: "2026-12-06", type: "PLANNED_LEAVE" }],
      holidays: [],
    });

    const sundayConflict = res.conflicts.find(
      (c) => c.date === "2026-12-06" && c.severity === "CRITICAL"
    );
    expect(sundayConflict).toBeDefined();
    expect(sundayConflict?.requiredStaff).toBe(2);
    expect(sundayConflict?.availableStaff).toBe(1);
    expect(sundayConflict?.shortage).toBe(1);
  });

  it("SCENARIO B: Employee with approved leave cannot be scheduled as WORKING", () => {
    const res = generateMonthlyRoster({
      month: "2026-12",
      employees: [emp1],
      rules: [
        {
          brandId: "b1",
          brandCode: "MNML",
          brandName: "Minimalist",
          processId: "cs",
          processCode: "CS",
          processName: "Customer Support",
          operatingMode: "NO_SUNDAYS_OR_HOLIDAYS",
          minStaffPerDay: 1,
        },
      ],
      assignments: [{ employeeId: "e1", brandId: "b1", processId: "cs", isPrimary: true, priority: 1 }],
      leaves: [{ employeeId: "e1", date: "2026-12-10", type: "PLANNED_LEAVE" }],
      holidays: [],
    });

    const entry = res.entries.find((e) => e.date === "2026-12-10");
    expect(entry?.status).toBe("PLANNED_LEAVE");
    expect(entry?.scheduledHours).toBe(0);
    expect(entry?.assignedBrandProcesses).toHaveLength(0);
  });

  it("SCENARIO C: Process closed on Sunday generates no working assignment for that process", () => {
    const res = generateMonthlyRoster({
      month: "2026-12",
      employees: [emp1],
      rules: [
        {
          brandId: "b1",
          brandCode: "MNML",
          brandName: "Minimalist",
          processId: "ndr",
          processCode: "NDR",
          processName: "Non-Delivery Report",
          operatingMode: "NO_SUNDAYS_OR_HOLIDAYS",
          minStaffPerDay: 1,
        },
      ],
      assignments: [{ employeeId: "e1", brandId: "b1", processId: "ndr", isPrimary: true, priority: 1 }],
      leaves: [],
      holidays: [],
    });

    const sundayEntry = res.entries.find((e) => e.date === "2026-12-06");
    expect(sundayEntry?.status).not.toBe("WORKING");
    expect(sundayEntry?.assignedBrandProcesses).toHaveLength(0);
  });

  it("SCENARIO D: Detects overlapping incompatible shift windows (MORNING + EVENING)", () => {
    const res = generateMonthlyRoster({
      month: "2026-12",
      employees: [emp1],
      rules: [
        {
          brandId: "b1",
          brandCode: "MNML",
          brandName: "Minimalist",
          processId: "cs",
          processCode: "CS",
          processName: "Customer Support",
          operatingMode: "ALL_365",
          minStaffPerDay: 1,
        },
        {
          brandId: "b2",
          brandCode: "SNTC",
          brandName: "Snitch",
          processId: "acc",
          processCode: "ACC",
          processName: "Abandoned Cart",
          operatingMode: "ALL_365",
          minStaffPerDay: 1,
        },
      ],
      assignments: [
        { employeeId: "e1", brandId: "b1", processId: "cs", shiftWindow: "MORNING", isPrimary: true, priority: 1 },
        { employeeId: "e1", brandId: "b2", processId: "acc", shiftWindow: "EVENING", isPrimary: true, priority: 1 },
      ],
      leaves: [],
      holidays: [],
    });

    const overlap = res.conflicts.find((c) => c.type === "OVERLAPPING_ASSIGNMENT");
    expect(overlap).toBeDefined();
    expect(overlap?.severity).toBe("CRITICAL");
  });

  it("SCENARIO E & F: Revalidation after manual edit or post-generation leave approval detects new gap & qualified backup", () => {
    const rules: SchedulerBrandProcessRule[] = [
      {
        brandId: "b1",
        brandCode: "MNML",
        brandName: "Minimalist",
        processId: "cs",
        processCode: "CS",
        processName: "Customer Support",
        operatingMode: "NO_SUNDAYS_OR_HOLIDAYS",
        minStaffPerDay: 1,
      },
      {
        brandId: "b2",
        brandCode: "SNTC",
        brandName: "Snitch",
        processId: "cs",
        processCode: "CS",
        processName: "Customer Support",
        operatingMode: "NO_SUNDAYS_OR_HOLIDAYS",
        minStaffPerDay: 1,
      },
    ];
    const assignments: SchedulerAssignment[] = [
      { employeeId: "e3", brandId: "b1", processId: "cs", isPrimary: true, priority: 1 },
      { employeeId: "e4", brandId: "b2", processId: "cs", isPrimary: true, priority: 1 },
    ];

    const res = generateMonthlyRoster({
      month: "2026-12",
      employees: [emp3, emp4Backup],
      rules,
      assignments,
      leaves: [],
      holidays: [],
    });

    const updated = res.entries.map((entry) =>
      entry.employeeId === "e3" && entry.date === "2026-12-14"
        ? { ...entry, status: "PLANNED_LEAVE" as const, assignedBrandProcesses: [], scheduledHours: 0 }
        : entry
    );

    const conflicts = validateRosterEntries({
      month: "2026-12",
      employees: [emp3, emp4Backup],
      rules,
      assignments,
      holidays: [],
      entries: updated,
    });

    const clash = conflicts.find((c) => c.date === "2026-12-14" && c.brandId === "b1");
    expect(clash).toBeDefined();
    expect(clash?.type).toBe("LEAVE_VIOLATION");
    expect(clash?.suggestedResolution).toContain("Neha");
  });

  it("SCENARIO G: Solo assigned employee unavailable reports unresolved gap and explicit no-backup message", () => {
    const res = generateMonthlyRoster({
      month: "2026-12",
      employees: [emp3],
      rules: [
        {
          brandId: "b1",
          brandCode: "PILG",
          brandName: "Pilgrim",
          processId: "cs",
          processCode: "CS",
          processName: "Customer Support",
          operatingMode: "ALL_365",
          minStaffPerDay: 1,
        },
      ],
      assignments: [{ employeeId: "e3", brandId: "b1", processId: "cs", isPrimary: true, priority: 1 }],
      leaves: [{ employeeId: "e3", date: "2026-12-15", type: "PLANNED_LEAVE" }],
      holidays: [],
    });

    const gap = res.conflicts.find((c) => c.date === "2026-12-15" && c.severity === "CRITICAL");
    expect(gap).toBeDefined();
    expect(gap?.suggestedResolution).toContain("No valid replacement is available");
  });

  it("SCENARIO I: Regeneration preserves feasible manual overrides and reports infeasible ones", () => {
    const rules: SchedulerBrandProcessRule[] = [
      {
        brandId: "b1",
        brandCode: "MNML",
        brandName: "Minimalist",
        processId: "cs",
        processCode: "CS",
        processName: "Customer Support",
        operatingMode: "ALL_365",
        minStaffPerDay: 1,
      },
    ];
    const assignments: SchedulerAssignment[] = [
      { employeeId: "e1", brandId: "b1", processId: "cs", isPrimary: true, priority: 1 },
    ];

    const overrides = [
      {
        employeeId: "e1",
        date: "2026-12-07", // Emp1's default off, overridden to WORKING
        status: "WORKING" as const,
        assignedBrandProcesses: [
          {
            brandId: "b1",
            brandCode: "MNML",
            brandName: "Minimalist",
            processId: "cs",
            processCode: "CS",
            processName: "Customer Support",
          },
        ],
        scheduledHours: 8,
        isManualOverride: true,
        notes: "Approved swap",
      },
      {
        employeeId: "e1",
        date: "2026-12-12", // Now has approved leave, so WORKING override cannot be kept
        status: "WORKING" as const,
        assignedBrandProcesses: [],
        scheduledHours: 8,
        isManualOverride: true,
        notes: "Old override",
      },
    ];

    const regen = regenerateWithOverrides(
      {
        month: "2026-12",
        employees: [emp1],
        rules,
        assignments,
        leaves: [{ employeeId: "e1", date: "2026-12-12", type: "PLANNED_LEAVE" }],
        holidays: [],
      },
      overrides
    );

    expect(regen.preservedOverridesCount).toBe(1);
    expect(regen.droppedOverrides).toHaveLength(1);
    expect(regen.droppedOverrides[0].date).toBe("2026-12-12");
    expect(regen.entries.find((e) => e.date === "2026-12-07")?.status).toBe("WORKING");
  });

  it("Calculates fairness metrics and enforces RBAC pod boundaries", () => {
    const res = generateMonthlyRoster({
      month: "2026-12",
      employees: [emp1, emp2],
      rules: [
        {
          brandId: "b1",
          brandCode: "MNML",
          brandName: "Minimalist",
          processId: "cs",
          processCode: "CS",
          processName: "Customer Support",
          operatingMode: "ALL_365",
          minStaffPerDay: 1,
        },
      ],
      assignments: [
        { employeeId: "e1", brandId: "b1", processId: "cs", isPrimary: true, priority: 1 },
        { employeeId: "e2", brandId: "b1", processId: "cs", isPrimary: true, priority: 1 },
      ],
      leaves: [],
      holidays: [],
    });

    const fairness = calculateFairnessMetrics(res.entries, [emp1, emp2]);
    expect(fairness.averageWorkingDays).toBeGreaterThan(20);

    expect(
      canManagePod(
        { id: "u1", email: "ops@x.io", name: "Ops", role: "OPS_MANAGER", employeeId: null, podId: null },
        "pod2"
      )
    ).toBe(true);
    expect(
      canManagePod(
        { id: "u2", email: "lead@x.io", name: "Lead", role: "POD_LEAD", employeeId: "e1", podId: "pod1" },
        "pod2"
      )
    ).toBe(false);
    expect(
      canManagePod(
        { id: "u3", email: "emp@x.io", name: "Emp", role: "EMPLOYEE", employeeId: "e1", podId: "pod1" },
        "pod1"
      )
    ).toBe(false);
  });
});
