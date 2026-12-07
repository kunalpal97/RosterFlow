import type {
  AssignedBrandProcess,
  ConflictSeverity,
  ConflictType,
  LeaveType,
  OperatingMode,
  RosterEntryStatus,
} from "@/types";

export interface SchedulerEmployee {
  id: string;
  name: string;
  podId: string;
  defaultWeeklyOffDay: number; // 0=Sun .. 6=Sat
  preferredWeeklyOffDay: number | null;
  maxHoursPerWeek: number;
  joiningDate: string | null;
  leavingDate: string | null;
  isActive: boolean;
}

export interface SchedulerBrandProcessRule {
  brandId: string;
  brandCode: string;
  brandName: string;
  processId: string;
  processCode: string;
  processName: string;
  operatingMode: OperatingMode;
  minStaffPerDay: number;
  customDayMinStaff?: Record<string, number> | null;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
}

export interface SchedulerAssignment {
  employeeId: string;
  brandId: string;
  processId: string;
  shiftWindow?: string; // GENERAL | MORNING | EVENING
  isPrimary: boolean;
  priority: number;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
}

export interface SchedulerLeave {
  employeeId: string;
  date: string; // YYYY-MM-DD
  type: LeaveType;
}

export interface SchedulerAvailability {
  employeeId: string;
  date: string; // YYYY-MM-DD
  status: "AVAILABLE" | "UNAVAILABLE" | "PREFERRED_OFF";
  reason?: string | null;
}

export interface SchedulerHoliday {
  date: string; // YYYY-MM-DD
  name: string;
}

export interface GeneratedRosterEntry {
  employeeId: string;
  date: string;
  status: RosterEntryStatus;
  assignedBrandProcesses: AssignedBrandProcess[];
  scheduledHours: number;
  isManualOverride: boolean;
  notes: string | null;
}

export interface GeneratedConflict {
  date: string;
  brandId: string;
  processId: string;
  employeeId: string | null;
  severity: ConflictSeverity;
  type: ConflictType;
  requiredStaff: number;
  availableStaff: number;
  shortage: number;
  message: string;
  suggestedResolution: string;
}

export interface BackupCandidate {
  employeeId: string;
  name: string;
  reason: string;
  score: number;
}

export interface FairnessMetrics {
  averageWorkingDays: number;
  averageSundayShifts: number;
  maxWeeklyOffVariance: number;
}

export interface GenerateRosterInput {
  month: string; // YYYY-MM
  employees: SchedulerEmployee[];
  rules: SchedulerBrandProcessRule[];
  assignments: SchedulerAssignment[];
  leaves: SchedulerLeave[];
  availabilities?: SchedulerAvailability[];
  holidays: SchedulerHoliday[];
  standardShiftHours?: number;
}

export interface GenerateRosterOutput {
  entries: GeneratedRosterEntry[];
  conflicts: GeneratedConflict[];
  fairness: FairnessMetrics;
}

export interface OverridePreservationResult {
  entries: GeneratedRosterEntry[];
  conflicts: GeneratedConflict[];
  fairness: FairnessMetrics;
  preservedOverridesCount: number;
  droppedOverrides: { employeeId: string; date: string; reason: string }[];
}
