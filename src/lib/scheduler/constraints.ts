import { isAssignmentEffectiveOnDate, isEmployeeEmployedOnDate, isRuleEffectiveOnDate } from "./eligibility";
import type {
  BackupCandidate,
  GeneratedRosterEntry,
  SchedulerAssignment,
  SchedulerAvailability,
  SchedulerBrandProcessRule,
  SchedulerEmployee,
  SchedulerLeave,
} from "./types";

export function getMonthDates(month: string): { date: string; dayOfWeek: number }[] {
  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const m = Number(monthStr);
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const result: { date: string; dayOfWeek: number }[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(Date.UTC(year, m - 1, day));
    result.push({ date: d.toISOString().slice(0, 10), dayOfWeek: d.getUTCDay() });
  }
  return result;
}

export function getRequiredStaffForDay(
  rule: SchedulerBrandProcessRule,
  date: string,
  dayOfWeek: number,
  isPublicHoliday: boolean
): number {
  if (!isRuleEffectiveOnDate(rule, date)) return 0;
  if (rule.operatingMode === "DAILY_EXCEPT_HOLIDAYS" && isPublicHoliday) return 0;
  if (rule.operatingMode === "NO_SUNDAYS_OR_HOLIDAYS" && (dayOfWeek === 0 || isPublicHoliday)) {
    return 0;
  }

  const custom = rule.customDayMinStaff?.[String(dayOfWeek)];
  return typeof custom === "number" ? custom : rule.minStaffPerDay;
}

export function getWeekStartIso(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const dow = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

export function getWeeklyScheduledHours(
  employeeId: string,
  targetDate: string,
  entries: GeneratedRosterEntry[]
): number {
  const weekStart = getWeekStartIso(targetDate);
  const weekEndDate = new Date(`${weekStart}T00:00:00Z`);
  weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 6);
  const weekEnd = weekEndDate.toISOString().slice(0, 10);

  return entries
    .filter(
      (e) =>
        e.employeeId === employeeId &&
        e.status === "WORKING" &&
        e.date >= weekStart &&
        e.date <= weekEnd
    )
    .reduce((sum, e) => sum + e.scheduledHours, 0);
}

export function findValidatedBackupCandidates(params: {
  date: string;
  brandId: string;
  processId: string;
  employees: SchedulerEmployee[];
  assignments: SchedulerAssignment[];
  leaves: SchedulerLeave[];
  availabilities: SchedulerAvailability[];
  entryMap: Map<string, GeneratedRosterEntry>;
  allEntries: GeneratedRosterEntry[];
  standardShiftHours: number;
}): BackupCandidate[] {
  const {
    date,
    brandId,
    processId,
    employees,
    assignments,
    leaves,
    availabilities,
    entryMap,
    allEntries,
    standardShiftHours,
  } = params;

  const alreadyAssignedIds = new Set(
    assignments
      .filter(
        (a) =>
          a.brandId === brandId &&
          a.processId === processId &&
          isAssignmentEffectiveOnDate(a, date)
      )
      .map((a) => a.employeeId)
  );

  // Only recommend employees who have proven process eligibility (assigned to this process on another brand)
  const processEligibleIds = new Set(
    assignments
      .filter((a) => a.processId === processId && isAssignmentEffectiveOnDate(a, date))
      .map((a) => a.employeeId)
  );

  const leaveSet = new Set(
    leaves.filter((l) => l.date === date).map((l) => l.employeeId)
  );
  const unavailableSet = new Set(
    availabilities
      .filter((a) => a.date === date && a.status === "UNAVAILABLE")
      .map((a) => a.employeeId)
  );

  const candidates: BackupCandidate[] = [];

  for (const emp of employees) {
    if (alreadyAssignedIds.has(emp.id)) continue;
    if (!isEmployeeEmployedOnDate(emp, date)) continue;
    if (!processEligibleIds.has(emp.id)) continue;
    if (leaveSet.has(emp.id) || unavailableSet.has(emp.id)) continue;

    const entry = entryMap.get(`${emp.id}:${date}`);
    if (!entry) continue;
    if (
      entry.status === "PLANNED_LEAVE" ||
      entry.status === "COMP_OFF" ||
      entry.status === "UNASSIGNED_GAP" ||
      entry.status === "WEEKLY_OFF"
    ) {
      // Never recommend someone on approved leave or weekly off
      continue;
    }

    const weeklyHours = getWeeklyScheduledHours(emp.id, date, allEntries);
    const hasHourCapacity =
      entry.status === "WORKING"
        ? weeklyHours <= emp.maxHoursPerWeek
        : weeklyHours + standardShiftHours <= emp.maxHoursPerWeek;

    if (!hasHourCapacity) continue;

    const currentBrandCount = entry.assignedBrandProcesses.length;
    if (currentBrandCount >= 3) continue; // Avoid overloading already stretched specialists

    const score = (entry.status === "PUBLIC_HOLIDAY" ? 1 : 2) + (3 - currentBrandCount) * 2;
    candidates.push({
      employeeId: emp.id,
      name: emp.name,
      reason:
        currentBrandCount === 0
          ? "Process-qualified & free"
          : `Process-qualified (${currentBrandCount} active brand)`,
      score,
    });
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 3);
}
