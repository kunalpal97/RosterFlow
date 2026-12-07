import { validateRosterEntries } from "./conflict-detector";
import { isEmployeeEmployedOnDate } from "./eligibility";
import { calculateFairnessMetrics } from "./fairness";
import { generateMonthlyRoster } from "./generator";
import type {
  GeneratedRosterEntry,
  GenerateRosterInput,
  OverridePreservationResult,
} from "./types";

export function regenerateWithOverrides(
  input: GenerateRosterInput,
  existingManualOverrides: GeneratedRosterEntry[]
): OverridePreservationResult {
  const base = generateMonthlyRoster(input);
  const leaveMap = new Map(
    input.leaves.map((l) => [`${l.employeeId}:${l.date}`, l])
  );
  const availMap = new Map(
    (input.availabilities ?? []).map((a) => [`${a.employeeId}:${a.date}`, a])
  );
  const empMap = new Map(input.employees.map((e) => [e.id, e]));

  const droppedOverrides: { employeeId: string; date: string; reason: string }[] = [];
  let preservedOverridesCount = 0;

  const entryMap = new Map(
    base.entries.map((e) => [`${e.employeeId}:${e.date}`, e])
  );

  for (const ov of existingManualOverrides) {
    if (!ov.isManualOverride) continue;
    const emp = empMap.get(ov.employeeId);
    if (!emp || !isEmployeeEmployedOnDate(emp, ov.date)) {
      droppedOverrides.push({
        employeeId: ov.employeeId,
        date: ov.date,
        reason: "Employee is inactive or outside employment dates",
      });
      continue;
    }

    const leave = leaveMap.get(`${ov.employeeId}:${ov.date}`);
    const avail = availMap.get(`${ov.employeeId}:${ov.date}`);

    if (ov.status === "WORKING" && (leave || avail?.status === "UNAVAILABLE")) {
      droppedOverrides.push({
        employeeId: ov.employeeId,
        date: ov.date,
        reason: leave
          ? `Cannot preserve WORKING override due to approved ${leave.type}`
          : "Cannot preserve WORKING override due to UNAVAILABLE status",
      });
      continue;
    }

    entryMap.set(`${ov.employeeId}:${ov.date}`, { ...ov, isManualOverride: true });
    preservedOverridesCount += 1;
  }

  const mergedEntries = Array.from(entryMap.values());
  const conflicts = validateRosterEntries({
    month: input.month,
    employees: input.employees.filter((e) => e.isActive),
    rules: input.rules,
    assignments: input.assignments,
    holidays: input.holidays,
    leaves: input.leaves,
    availabilities: input.availabilities,
    entries: mergedEntries,
    standardShiftHours: input.standardShiftHours,
  });

  const fairness = calculateFairnessMetrics(
    mergedEntries,
    input.employees.filter((e) => e.isActive)
  );

  return {
    entries: mergedEntries,
    conflicts,
    fairness,
    preservedOverridesCount,
    droppedOverrides,
  };
}
