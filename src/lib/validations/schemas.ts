import { z } from "zod";

export const podSchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(200).optional(),
});

export const brandSchema = z.object({
  name: z.string().min(2).max(80),
  code: z.string().min(2).max(8).transform((v) => v.toUpperCase()),
  isActive: z.boolean().optional(),
});

export const processSchema = z.object({
  name: z.string().min(2).max(80),
  code: z.string().min(2).max(8).transform((v) => v.toUpperCase()),
  description: z.string().max(200).optional(),
});

export const employeeSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  podId: z.string().min(1),
  isPodLead: z.boolean().default(false),
  defaultWeeklyOffDay: z.number().int().min(0).max(6).default(0),
  preferredWeeklyOffDay: z.number().int().min(0).max(6).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const assignmentSchema = z.object({
  employeeId: z.string().min(1),
  brandId: z.string().min(1),
  processId: z.string().min(1),
  isPrimary: z.boolean().default(true),
  priority: z.number().int().min(1).max(10).default(1),
});

export const ruleSchema = z.object({
  brandId: z.string().min(1),
  processId: z.string().min(1),
  operatingMode: z.enum([
    "ALL_365",
    "DAILY_EXCEPT_HOLIDAYS",
    "NO_SUNDAYS_OR_HOLIDAYS",
  ]),
  minStaffPerDay: z.number().int().min(1).max(50).default(1),
});

export const holidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  name: z.string().min(2).max(100),
  isNational: z.boolean().default(true),
});

export const leaveCreateSchema = z.object({
  employeeId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  type: z.enum(["PLANNED_LEAVE", "COMP_OFF", "UNPLANNED_ABSENCE"]),
  reason: z.string().max(300).optional(),
});

export const leaveReviewSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["APPROVED", "REJECTED"]),
});

export const rosterGenerateSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM format"),
});

export const rosterEntryEditSchema = z.object({
  action: z.literal("EDIT_ENTRY"),
  entryId: z.string().min(1),
  status: z.enum([
    "WORKING",
    "WEEKLY_OFF",
    "PUBLIC_HOLIDAY",
    "PLANNED_LEAVE",
    "COMP_OFF",
    "UNASSIGNED_GAP",
  ]),
  assignedBrandProcesses: z
    .array(
      z.object({
        brandId: z.string(),
        brandCode: z.string(),
        brandName: z.string(),
        processId: z.string(),
        processCode: z.string(),
        processName: z.string(),
      })
    )
    .optional(),
  notes: z.string().max(300).nullable().optional(),
});

export const rosterPublishSchema = z.object({
  action: z.literal("PUBLISH"),
  rosterId: z.string().min(1),
});
