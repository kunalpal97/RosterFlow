import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";
import { recordAuditLog } from "@/lib/audit/audit";

const resolveSchema = z.object({
  id: z.string().min(1),
  isResolved: z.boolean(),
  resolutionNotes: z.string().max(300).optional(),
});

export async function GET(req: Request) {
  const { user, error } = await requireAuth();
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const month = searchParams.get("month") ?? "2026-12";

  const activeRoster = await prisma.roster.findFirst({
    where: { month, status: { not: "SUPERSEDED" } },
    orderBy: { version: "desc" },
    select: { id: true, month: true, version: true, status: true },
  });

  if (!activeRoster) {
    return NextResponse.json({ roster: null, conflicts: [] });
  }

  const conflicts = await prisma.rosterConflict.findMany({
    where: {
      rosterId: activeRoster.id,
      ...(user.role === "EMPLOYEE" && user.employeeId ? { employeeId: user.employeeId } : {}),
    },
    include: {
      brand: { select: { id: true, code: true, name: true } },
      process: { select: { id: true, code: true, name: true } },
      employee: { select: { id: true, name: true } },
      resolvedBy: { select: { id: true, name: true } },
    },
    orderBy: [{ isResolved: "asc" }, { severity: "asc" }, { date: "asc" }],
  });

  return NextResponse.json({ roster: activeRoster, conflicts });
}

export async function PATCH(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER", "POD_LEAD"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.rosterConflict.findUnique({
    where: { id: parsed.data.id },
    include: { brand: true, process: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Conflict not found" }, { status: 404 });
  }

  const updated = await prisma.rosterConflict.update({
    where: { id: existing.id },
    data: {
      isResolved: parsed.data.isResolved,
      resolvedById: parsed.data.isResolved ? user.id : null,
      resolvedAt: parsed.data.isResolved ? new Date() : null,
      resolutionNotes: parsed.data.resolutionNotes ?? null,
    },
  });

  await recordAuditLog({
    actor: user,
    action: parsed.data.isResolved ? "CONFLICT_RESOLVED" : "CONFLICT_REOPENED",
    entityType: "RosterConflict",
    entityId: updated.id,
    summary: `${parsed.data.isResolved ? "Resolved" : "Reopened"} ${existing.brand.code}:${existing.process.code} conflict on ${existing.date}`,
    metadata: { resolutionNotes: parsed.data.resolutionNotes },
  });

  return NextResponse.json({ conflict: updated });
}
