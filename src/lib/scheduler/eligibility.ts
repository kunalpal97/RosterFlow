import type {
  SchedulerAssignment,
  SchedulerBrandProcessRule,
  SchedulerEmployee,
} from "./types";

export function isDateWithinRange(
  date: string,
  from?: string | null,
  to?: string | null
): boolean {
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export function isEmployeeEmployedOnDate(
  emp: SchedulerEmployee,
  date: string
): boolean {
  if (!emp.isActive) return false;
  return isDateWithinRange(date, emp.joiningDate, emp.leavingDate);
}

export function isAssignmentEffectiveOnDate(
  assignment: SchedulerAssignment,
  date: string
): boolean {
  return isDateWithinRange(date, assignment.effectiveFrom, assignment.effectiveTo);
}

export function isRuleEffectiveOnDate(
  rule: SchedulerBrandProcessRule,
  date: string
): boolean {
  return isDateWithinRange(date, rule.effectiveFrom, rule.effectiveTo);
}

export function hasIncompatibleShiftOverlap(
  assignments: SchedulerAssignment[]
): boolean {
  const windows = new Set(
    assignments.map((a) => a.shiftWindow ?? "GENERAL").filter((w) => w !== "GENERAL")
  );
  // Incompatible if an employee is assigned to both MORNING and EVENING simultaneously
  return windows.has("MORNING") && windows.has("EVENING");
}

export function getEligibleEmployeesForBrandProcess(
  date: string,
  brandId: string,
  processId: string,
  employees: SchedulerEmployee[],
  assignments: SchedulerAssignment[]
): SchedulerEmployee[] {
  const empMap = new Map(employees.map((e) => [e.id, e]));
  return assignments
    .filter(
      (a) =>
        a.brandId === brandId &&
        a.processId === processId &&
        isAssignmentEffectiveOnDate(a, date)
    )
    .map((a) => empMap.get(a.employeeId))
    .filter((e): e is SchedulerEmployee => Boolean(e && isEmployeeEmployedOnDate(e, date)));
}
