import type {
  FairnessMetrics,
  GeneratedRosterEntry,
  SchedulerEmployee,
} from "./types";

export function calculateFairnessMetrics(
  entries: GeneratedRosterEntry[],
  employees: SchedulerEmployee[]
): FairnessMetrics {
  if (employees.length === 0) {
    return { averageWorkingDays: 0, averageSundayShifts: 0, maxWeeklyOffVariance: 0 };
  }

  const workingCounts: number[] = [];
  const sundayShiftCounts: number[] = [];
  const offCounts: number[] = [];

  for (const emp of employees) {
    const empEntries = entries.filter((e) => e.employeeId === emp.id);
    const working = empEntries.filter((e) => e.status === "WORKING").length;
    const sundays = empEntries.filter(
      (e) => e.status === "WORKING" && new Date(`${e.date}T00:00:00Z`).getUTCDay() === 0
    ).length;
    const offs = empEntries.filter((e) => e.status === "WEEKLY_OFF").length;

    workingCounts.push(working);
    sundayShiftCounts.push(sundays);
    offCounts.push(offs);
  }

  const avgWork = workingCounts.reduce((a, b) => a + b, 0) / employees.length;
  const avgSun = sundayShiftCounts.reduce((a, b) => a + b, 0) / employees.length;
  const maxOff = Math.max(...offCounts);
  const minOff = Math.min(...offCounts);

  return {
    averageWorkingDays: Math.round(avgWork * 10) / 10,
    averageSundayShifts: Math.round(avgSun * 10) / 10,
    maxWeeklyOffVariance: maxOff - minOff,
  };
}
