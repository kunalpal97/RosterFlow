import { prisma } from "@/lib/db/prisma";
import {
  validateRosterEntries,
  type GeneratedRosterEntry,
  type SchedulerAssignment,
  type SchedulerAvailability,
  type SchedulerBrandProcessRule,
  type SchedulerEmployee,
  type SchedulerHoliday,
  type SchedulerLeave,
} from "./engine";
import type { AssignedBrandProcess, LeaveType, OperatingMode, RosterEntryStatus } from "@/types";

export async function loadSchedulerContext(month: string) {
  const [settings, employeesDb, rulesDb, assignmentsDb, holidaysDb, leavesDb, availabilitiesDb] =
    await Promise.all([
      prisma.organizationSettings.findUnique({ where: { id: "default" } }),
      prisma.employee.findMany({ where: { isActive: true } }),
      prisma.brandProcessRule.findMany({
        include: { brand: true, process: true },
        where: { isActive: true, brand: { isActive: true }, process: { isActive: true } },
      }),
      prisma.employeeAssignment.findMany({ where: { isActive: true } }),
      prisma.publicHoliday.findMany({
        where: { date: { startsWith: month } },
      }),
      prisma.leaveRequest.findMany({
        where: { status: "APPROVED", date: { startsWith: month } },
      }),
      prisma.employeeAvailability.findMany({
        where: { date: { startsWith: month } },
      }),
    ]);

  const employees: SchedulerEmployee[] = employeesDb.map((e) => ({
    id: e.id,
    name: e.name,
    podId: e.podId,
    defaultWeeklyOffDay: e.defaultWeeklyOffDay,
    preferredWeeklyOffDay: e.preferredWeeklyOffDay,
    maxHoursPerWeek: e.maxHoursPerWeek,
    joiningDate: e.joiningDate,
    leavingDate: e.leavingDate,
    isActive: e.isActive,
  }));

  const rules: SchedulerBrandProcessRule[] = rulesDb.map((r) => ({
    brandId: r.brandId,
    brandCode: r.brand.code,
    brandName: r.brand.name,
    processId: r.processId,
    processCode: r.process.code,
    processName: r.process.name,
    operatingMode: r.operatingMode as OperatingMode,
    minStaffPerDay: r.minStaffPerDay,
    customDayMinStaff: r.customDayMinStaff ? JSON.parse(r.customDayMinStaff) : null,
    effectiveFrom: r.effectiveFrom,
    effectiveTo: r.effectiveTo,
  }));

  const assignments: SchedulerAssignment[] = assignmentsDb.map((a) => ({
    employeeId: a.employeeId,
    brandId: a.brandId,
    processId: a.processId,
    shiftWindow: a.shiftWindow,
    isPrimary: a.isPrimary,
    priority: a.priority,
    effectiveFrom: a.effectiveFrom,
    effectiveTo: a.effectiveTo,
  }));

  const holidays: SchedulerHoliday[] = holidaysDb.map((h) => ({
    date: h.date,
    name: h.name,
  }));

  const leaves: SchedulerLeave[] = leavesDb.map((l) => ({
    employeeId: l.employeeId,
    date: l.date,
    type: l.type as LeaveType,
  }));

  const availabilities: SchedulerAvailability[] = availabilitiesDb.map((a) => ({
    employeeId: a.employeeId,
    date: a.date,
    status: a.status as SchedulerAvailability["status"],
    reason: a.reason,
  }));

  return {
    employees,
    rules,
    assignments,
    holidays,
    leaves,
    availabilities,
    standardShiftHours: settings?.standardShiftHours ?? 8,
  };
}

export async function revalidateAndSyncConflicts(rosterId: string, month: string) {
  const [ctx, dbEntries] = await Promise.all([
    loadSchedulerContext(month),
    prisma.rosterEntry.findMany({ where: { rosterId } }),
  ]);

  const entries: GeneratedRosterEntry[] = dbEntries.map((e) => ({
    employeeId: e.employeeId,
    date: e.date,
    status: e.status as RosterEntryStatus,
    assignedBrandProcesses: JSON.parse(e.assignedBrandProcesses) as AssignedBrandProcess[],
    scheduledHours: e.scheduledHours,
    isManualOverride: e.isManualOverride,
    notes: e.notes,
  }));

  const conflicts = validateRosterEntries({
    month,
    employees: ctx.employees,
    rules: ctx.rules,
    assignments: ctx.assignments,
    holidays: ctx.holidays,
    leaves: ctx.leaves,
    availabilities: ctx.availabilities,
    entries,
    standardShiftHours: ctx.standardShiftHours,
  });

  const criticalCount = conflicts.filter((c) => c.severity === "CRITICAL").length;

  await prisma.$transaction(async (tx) => {
    await tx.rosterConflict.deleteMany({ where: { rosterId } });
    if (conflicts.length > 0) {
      await tx.rosterConflict.createMany({
        data: conflicts.map((c) => ({
          rosterId,
          date: c.date,
          brandId: c.brandId,
          processId: c.processId,
          employeeId: c.employeeId,
          severity: c.severity,
          type: c.type,
          requiredStaff: c.requiredStaff,
          availableStaff: c.availableStaff,
          shortage: c.shortage,
          message: c.message,
          suggestedResolution: c.suggestedResolution,
          isResolved: false,
        })),
      });
    }
    const current = await tx.roster.findUnique({ where: { id: rosterId }, select: { status: true } });
    await tx.roster.update({
      where: { id: rosterId },
      data: {
        conflictCount: conflicts.length,
        status:
          current?.status === "PUBLISHED"
            ? "PUBLISHED"
            : criticalCount > 0
              ? "NEEDS_REVIEW"
              : "GENERATED",
      },
    });
  });

  return conflicts;
}
