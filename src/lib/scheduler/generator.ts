import { validateRosterEntries } from "./conflict-detector";
import { getMonthDates, getRequiredStaffForDay } from "./constraints";
import { isAssignmentEffectiveOnDate, isEmployeeEmployedOnDate } from "./eligibility";
import { calculateFairnessMetrics } from "./fairness";
import type {
  GeneratedConflict,
  GeneratedRosterEntry,
  GenerateRosterInput,
  GenerateRosterOutput,
  SchedulerAvailability,
  SchedulerBrandProcessRule,
  SchedulerLeave,
} from "./types";
import type { AssignedBrandProcess, RosterEntryStatus } from "@/types";

export function generateMonthlyRoster(input: GenerateRosterInput): GenerateRosterOutput {
  const {
    month,
    employees,
    rules,
    assignments,
    leaves,
    availabilities = [],
    holidays,
    standardShiftHours = 8,
  } = input;

  const dates = getMonthDates(month);
  const holidayMap = new Map(holidays.map((h) => [h.date, h.name]));
  const leaveMap = new Map<string, SchedulerLeave>();
  for (const l of leaves) {
    leaveMap.set(`${l.employeeId}:${l.date}`, l);
  }
  const availMap = new Map<string, SchedulerAvailability>();
  for (const a of availabilities) {
    availMap.set(`${a.employeeId}:${a.date}`, a);
  }

  const ruleMap = new Map<string, SchedulerBrandProcessRule>();
  for (const r of rules) {
    ruleMap.set(`${r.brandId}:${r.processId}`, r);
  }

  const activeEmployees = employees.filter((e) => e.isActive);
  const entries: GeneratedRosterEntry[] = [];
  const preferenceWarnings: GeneratedConflict[] = [];
  const offCountOnDay = new Map<string, number>();

  for (const emp of activeEmployees) {
    for (const { date, dayOfWeek } of dates) {
      if (!isEmployeeEmployedOnDate(emp, date)) {
        entries.push({
          employeeId: emp.id,
          date,
          status: "UNASSIGNED_GAP",
          assignedBrandProcesses: [],
          scheduledHours: 0,
          isManualOverride: false,
          notes: "Outside employment dates",
        });
        continue;
      }

      const leave = leaveMap.get(`${emp.id}:${date}`);
      const avail = availMap.get(`${emp.id}:${date}`);
      const holidayName = holidayMap.get(date);
      const isHoliday = Boolean(holidayName);

      // 1. Approved Leave / Comp-Off / Explicit Unavailability (Hard Constraints)
      if (leave) {
        const status: RosterEntryStatus =
          leave.type === "COMP_OFF"
            ? "COMP_OFF"
            : leave.type === "UNPLANNED_ABSENCE"
              ? "UNASSIGNED_GAP"
              : "PLANNED_LEAVE";
        entries.push({
          employeeId: emp.id,
          date,
          status,
          assignedBrandProcesses: [],
          scheduledHours: 0,
          isManualOverride: false,
          notes: leave.type.replace("_", " "),
        });
        continue;
      }

      if (avail?.status === "UNAVAILABLE") {
        entries.push({
          employeeId: emp.id,
          date,
          status: "UNASSIGNED_GAP",
          assignedBrandProcesses: [],
          scheduledHours: 0,
          isManualOverride: false,
          notes: avail.reason ?? "Marked Unavailable",
        });
        continue;
      }

      // Effective assignments for this employee on this date
      const empAssignsToday = assignments.filter(
        (a) => a.employeeId === emp.id && isAssignmentEffectiveOnDate(a, date)
      );
      const empBPs: AssignedBrandProcess[] = empAssignsToday
        .map((a) => {
          const rule = ruleMap.get(`${a.brandId}:${a.processId}`);
          if (!rule) return null;
          return {
            brandId: rule.brandId,
            brandCode: rule.brandCode,
            brandName: rule.brandName,
            processId: rule.processId,
            processCode: rule.processCode,
            processName: rule.processName,
          };
        })
        .filter((x): x is AssignedBrandProcess => x !== null);

      const requiredBPsToday = empBPs.filter((bp) => {
        const rule = ruleMap.get(`${bp.brandId}:${bp.processId}`);
        return rule ? getRequiredStaffForDay(rule, date, dayOfWeek, isHoliday) > 0 : false;
      });

      // 2. Public Holiday when none of the employee's assigned processes operate
      if (isHoliday && requiredBPsToday.length === 0) {
        entries.push({
          employeeId: emp.id,
          date,
          status: "PUBLIC_HOLIDAY",
          assignedBrandProcesses: [],
          scheduledHours: 0,
          isManualOverride: false,
          notes: holidayName ?? "Public Holiday",
        });
        continue;
      }

      // 3. Weekly Off Check (soft preference vs. mandatory default off)
      const isPreferredOff =
        avail?.status === "PREFERRED_OFF" ||
        (emp.preferredWeeklyOffDay !== null && dayOfWeek === emp.preferredWeeklyOffDay);
      const isDefaultOff = dayOfWeek === emp.defaultWeeklyOffDay;

      if (isPreferredOff || isDefaultOff) {
        let wouldBreakCoverage = false;
        for (const bp of requiredBPsToday) {
          const rule = ruleMap.get(`${bp.brandId}:${bp.processId}`)!;
          const reqStaff = getRequiredStaffForDay(rule, date, dayOfWeek, isHoliday);
          const totalAssignedToday = assignments.filter(
            (a) =>
              a.brandId === bp.brandId &&
              a.processId === bp.processId &&
              isAssignmentEffectiveOnDate(a, date)
          ).length;
          const alreadyOff = offCountOnDay.get(`${bp.brandId}:${bp.processId}:${date}`) ?? 0;
          if (totalAssignedToday - alreadyOff - 1 < reqStaff) {
            wouldBreakCoverage = true;
            break;
          }
        }

        if (!wouldBreakCoverage || requiredBPsToday.length === 0) {
          for (const bp of requiredBPsToday) {
            const key = `${bp.brandId}:${bp.processId}:${date}`;
            offCountOnDay.set(key, (offCountOnDay.get(key) ?? 0) + 1);
          }
          entries.push({
            employeeId: emp.id,
            date,
            status: "WEEKLY_OFF",
            assignedBrandProcesses: [],
            scheduledHours: 0,
            isManualOverride: false,
            notes: "Weekly Off",
          });
          continue;
        }

        // Soft preference overridden by mandatory coverage
        if (isPreferredOff && !isDefaultOff && requiredBPsToday[0]) {
          preferenceWarnings.push({
            date,
            brandId: requiredBPsToday[0].brandId,
            processId: requiredBPsToday[0].processId,
            employeeId: emp.id,
            severity: "WARNING",
            type: "PREFERENCE_VIOLATION",
            requiredStaff: 1,
            availableStaff: 1,
            shortage: 0,
            message: `${emp.name}'s preferred off on ${date} was overridden to maintain mandatory client coverage.`,
            suggestedResolution: "Assign a qualified backup if employee requires this specific off day.",
          });
        } else {
          // Mandatory weekly off on an uncovered day -> honor off, conflict detector flags CRITICAL shortage
          for (const bp of requiredBPsToday) {
            const key = `${bp.brandId}:${bp.processId}:${date}`;
            offCountOnDay.set(key, (offCountOnDay.get(key) ?? 0) + 1);
          }
          entries.push({
            employeeId: emp.id,
            date,
            status: "WEEKLY_OFF",
            assignedBrandProcesses: [],
            scheduledHours: 0,
            isManualOverride: false,
            notes: "Weekly Off (Coverage Gap Flagged)",
          });
          continue;
        }
      }

      // 4. WORKING on required BrandProcesses (never assign to closed processes)
      entries.push({
        employeeId: emp.id,
        date,
        status: requiredBPsToday.length > 0 ? "WORKING" : "WEEKLY_OFF",
        assignedBrandProcesses: requiredBPsToday,
        scheduledHours: requiredBPsToday.length > 0 ? standardShiftHours : 0,
        isManualOverride: false,
        notes:
          requiredBPsToday.length === 0
            ? "No active process demand"
            : isHoliday
              ? `Holiday Coverage (${holidayName})`
              : null,
      });
    }
  }

  const conflicts = validateRosterEntries({
    month,
    employees: activeEmployees,
    rules,
    assignments,
    holidays,
    leaves,
    availabilities,
    entries,
    extraWarnings: preferenceWarnings,
    standardShiftHours,
  });

  const fairness = calculateFairnessMetrics(entries, activeEmployees);

  return { entries, conflicts, fairness };
}
