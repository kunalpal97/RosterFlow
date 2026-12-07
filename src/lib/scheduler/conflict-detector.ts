import {
  findValidatedBackupCandidates,
  getMonthDates,
  getRequiredStaffForDay,
  getWeeklyScheduledHours,
} from "./constraints";
import {
  hasIncompatibleShiftOverlap,
  isAssignmentEffectiveOnDate,
  isEmployeeEmployedOnDate,
} from "./eligibility";
import type {
  GeneratedConflict,
  GeneratedRosterEntry,
  SchedulerAssignment,
  SchedulerAvailability,
  SchedulerBrandProcessRule,
  SchedulerEmployee,
  SchedulerHoliday,
  SchedulerLeave,
} from "./types";
import type { ConflictType } from "@/types";

export function validateRosterEntries(params: {
  month: string;
  employees: SchedulerEmployee[];
  rules: SchedulerBrandProcessRule[];
  assignments: SchedulerAssignment[];
  holidays: SchedulerHoliday[];
  leaves?: SchedulerLeave[];
  availabilities?: SchedulerAvailability[];
  entries: GeneratedRosterEntry[];
  extraWarnings?: GeneratedConflict[];
  standardShiftHours?: number;
}): GeneratedConflict[] {
  const {
    month,
    employees,
    rules,
    assignments,
    holidays,
    leaves = [],
    availabilities = [],
    entries,
    extraWarnings = [],
    standardShiftHours = 8,
  } = params;

  const dates = getMonthDates(month);
  const holidaySet = new Set(holidays.map((h) => h.date));
  const entryMap = new Map<string, GeneratedRosterEntry>();
  for (const entry of entries) {
    entryMap.set(`${entry.employeeId}:${entry.date}`, entry);
  }

  const conflicts: GeneratedConflict[] = [...extraWarnings];
  const ruleMap = new Map(rules.map((r) => [`${r.brandId}:${r.processId}`, r]));

  // 1. Check daily Brand/Process staffing coverage
  for (const { date, dayOfWeek } of dates) {
    const isHoliday = holidaySet.has(date);

    for (const rule of rules) {
      const requiredStaff = getRequiredStaffForDay(rule, date, dayOfWeek, isHoliday);
      if (requiredStaff <= 0) {
        // Check if someone was mistakenly manually scheduled on a closed process
        const scheduledOnClosed = entries.filter(
          (e) =>
            e.date === date &&
            e.status === "WORKING" &&
            e.assignedBrandProcesses.some(
              (bp) => bp.brandId === rule.brandId && bp.processId === rule.processId
            )
        );
        for (const bad of scheduledOnClosed) {
          conflicts.push({
            date,
            brandId: rule.brandId,
            processId: rule.processId,
            employeeId: bad.employeeId,
            severity: "WARNING",
            type: "PROCESS_CLOSED",
            requiredStaff: 0,
            availableStaff: scheduledOnClosed.length,
            shortage: 0,
            message: `${rule.brandName} (${rule.processCode}) is closed on ${date}, but an employee is scheduled as WORKING.`,
            suggestedResolution: "Switch entry to WEEKLY_OFF or PUBLIC_HOLIDAY.",
          });
        }
        continue;
      }

      const activeAssignments = assignments.filter(
        (a) =>
          a.brandId === rule.brandId &&
          a.processId === rule.processId &&
          isAssignmentEffectiveOnDate(a, date)
      );

      const workingAssigned = activeAssignments.filter((a) => {
        const entry = entryMap.get(`${a.employeeId}:${date}`);
        return (
          entry?.status === "WORKING" &&
          entry.assignedBrandProcesses.some(
            (bp) => bp.brandId === rule.brandId && bp.processId === rule.processId
          )
        );
      });

      if (workingAssigned.length >= requiredStaff) continue;

      const unavailableOnLeave = activeAssignments.filter((a) => {
        const s = entryMap.get(`${a.employeeId}:${date}`)?.status;
        return s === "PLANNED_LEAVE" || s === "COMP_OFF" || s === "UNASSIGNED_GAP";
      });
      const onWeeklyOff = activeAssignments.filter((a) => {
        const s = entryMap.get(`${a.employeeId}:${date}`)?.status;
        return s === "WEEKLY_OFF" || s === "PUBLIC_HOLIDAY";
      });

      const shortage = requiredStaff - workingAssigned.length;
      const type: ConflictType =
        workingAssigned.length === 0
          ? unavailableOnLeave.length > 0
            ? "LEAVE_VIOLATION"
            : onWeeklyOff.length > 0
              ? "WEEKLY_OFF_VIOLATION"
              : "COVERAGE_GAP"
          : "MINIMUM_STAFFING_VIOLATION";

      const backups = findValidatedBackupCandidates({
        date,
        brandId: rule.brandId,
        processId: rule.processId,
        employees,
        assignments,
        leaves,
        availabilities,
        entryMap,
        allEntries: entries,
        standardShiftHours,
      });

      const primaryMissingEmpId =
        unavailableOnLeave[0]?.employeeId ?? onWeeklyOff[0]?.employeeId ?? null;

      conflicts.push({
        date,
        brandId: rule.brandId,
        processId: rule.processId,
        employeeId: primaryMissingEmpId,
        severity: "CRITICAL",
        type,
        requiredStaff,
        availableStaff: workingAssigned.length,
        shortage,
        message: `${rule.brandName} (${rule.processCode}) requires ${requiredStaff} staff on ${date}, but only ${workingAssigned.length} working (shortage of ${shortage}).`,
        suggestedResolution:
          backups.length > 0
            ? `Validated backups: ${backups.map((b) => `${b.name} (${b.reason})`).join(", ")}.`
            : "No valid replacement is available (all process-qualified staff are unavailable, at capacity, or on leave).",
      });
    }

    // 2. Check overlapping incompatible shift windows per employee on this date
    for (const emp of employees) {
      if (!isEmployeeEmployedOnDate(emp, date)) continue;
      const empAssignsToday = assignments.filter(
        (a) => a.employeeId === emp.id && isAssignmentEffectiveOnDate(a, date)
      );
      if (hasIncompatibleShiftOverlap(empAssignsToday) && empAssignsToday[0]) {
        const r = ruleMap.get(`${empAssignsToday[0].brandId}:${empAssignsToday[0].processId}`);
        if (r) {
          conflicts.push({
            date,
            brandId: r.brandId,
            processId: r.processId,
            employeeId: emp.id,
            severity: "CRITICAL",
            type: "OVERLAPPING_ASSIGNMENT",
            requiredStaff: 1,
            availableStaff: 1,
            shortage: 0,
            message: `${emp.name} has overlapping incompatible shift windows (MORNING + EVENING) on ${date}.`,
            suggestedResolution: "Adjust shiftWindow on one of the conflicting assignments.",
          });
        }
      }
    }
  }

  // 3. Check weekly working-hour limits per employee
  const checkedWeeks = new Set<string>();
  for (const emp of employees) {
    for (const { date } of dates) {
      const weekKey = `${emp.id}:${date.slice(0, 7)}:${Math.floor((Number(date.slice(8)) - 1) / 7)}`;
      if (checkedWeeks.has(weekKey)) continue;
      checkedWeeks.add(weekKey);

      const hours = getWeeklyScheduledHours(emp.id, date, entries);
      if (hours > emp.maxHoursPerWeek) {
        const firstAssign = assignments.find((a) => a.employeeId === emp.id);
        if (firstAssign) {
          conflicts.push({
            date,
            brandId: firstAssign.brandId,
            processId: firstAssign.processId,
            employeeId: emp.id,
            severity: "WARNING",
            type: "WORKING_HOURS_VIOLATION",
            requiredStaff: 1,
            availableStaff: 1,
            shortage: 0,
            message: `${emp.name} is scheduled for ${hours}h in the week of ${date}, exceeding max ${emp.maxHoursPerWeek}h/week.`,
            suggestedResolution: "Assign an extra weekly off or redistribute shifts.",
          });
        }
      }
    }
  }

  return conflicts;
}
