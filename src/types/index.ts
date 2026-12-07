export type UserRole = "OPS_MANAGER" | "POD_LEAD" | "EMPLOYEE";

export type OperatingMode =
  | "ALL_365"
  | "DAILY_EXCEPT_HOLIDAYS"
  | "NO_SUNDAYS_OR_HOLIDAYS";

export type LeaveType = "PLANNED_LEAVE" | "COMP_OFF" | "UNPLANNED_ABSENCE";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED";

export type RosterStatus =
  | "DRAFT"
  | "GENERATED"
  | "NEEDS_REVIEW"
  | "PUBLISHED"
  | "SUPERSEDED";

export type RosterEntryStatus =
  | "WORKING"
  | "WEEKLY_OFF"
  | "PUBLIC_HOLIDAY"
  | "PLANNED_LEAVE"
  | "COMP_OFF"
  | "UNASSIGNED_GAP";

export type ConflictSeverity = "CRITICAL" | "WARNING" | "INFO";

export type ConflictType =
  | "COVERAGE_GAP"
  | "EMPLOYEE_UNAVAILABLE"
  | "WEEKLY_OFF_VIOLATION"
  | "LEAVE_VIOLATION"
  | "OVERLAPPING_ASSIGNMENT"
  | "PROCESS_CLOSED"
  | "MINIMUM_STAFFING_VIOLATION"
  | "PREFERENCE_VIOLATION"
  | "WORKING_HOURS_VIOLATION";

export interface AssignedBrandProcess {
  brandId: string;
  brandCode: string;
  brandName: string;
  processId: string;
  processCode: string;
  processName: string;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  employeeId: string | null;
  podId: string | null;
}
