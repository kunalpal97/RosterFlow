import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";
import { recordAuditLog } from "@/lib/audit/audit";

const settingsSchema = z.object({
  organizationName: z.string().min(2).max(100).optional(),
  timezone: z.string().min(3).max(60).optional(),
  defaultMaxHoursPerWk: z.number().int().min(8).max(84).optional(),
  standardShiftHours: z.number().int().min(4).max(16).optional(),
});

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const settings = await prisma.organizationSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      organizationName: "RosterFlow Operations",
      timezone: "Asia/Kolkata",
      defaultMaxHoursPerWk: 48,
      standardShiftHours: 8,
    },
  });

  return NextResponse.json({ settings });
}

export async function PATCH(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const before = await prisma.organizationSettings.findUnique({ where: { id: "default" } });
  const settings = await prisma.organizationSettings.upsert({
    where: { id: "default" },
    update: parsed.data,
    create: { id: "default", ...parsed.data },
  });

  await recordAuditLog({
    actor: user,
    action: "SETTINGS_UPDATED",
    entityType: "OrganizationSettings",
    entityId: "default",
    summary: `Updated organization settings (timezone: ${settings.timezone}, maxHours/wk: ${settings.defaultMaxHoursPerWk})`,
    metadata: { before, after: settings },
  });

  return NextResponse.json({ settings });
}
