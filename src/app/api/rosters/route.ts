import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth, canManagePod } from "@/lib/auth/rbac";
import {
  rosterGenerateSchema,
  rosterEntryEditSchema,
  rosterPublishSchema,
} from "@/lib/validations/schemas";
import {
  generateMonthlyRoster,
  regenerateWithOverrides,
  type GeneratedRosterEntry,
} from "@/lib/scheduler/engine";
import { loadSchedulerContext, revalidateAndSyncConflicts } from "@/lib/scheduler/db-helpers";
import { recordAuditLog } from "@/lib/audit/audit";
import type { AssignedBrandProcess, RosterEntryStatus } from "@/types";

export async function GET(req: Request) {
  const { user, error } = await requireAuth();
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const month = searchParams.get("month") ?? "2026-12";
  const versionParam = searchParams.get("version");

  const versions = await prisma.roster.findMany({
    where: { month },
    select: {
      id: true,
      month: true,
      version: true,
      lockVersion: true,
      status: true,
      conflictCount: true,
      createdAt: true,
      publishedAt: true,
    },
    orderBy: { version: "desc" },
  });

  const roster = await prisma.roster.findFirst({
    where: versionParam
      ? { month, version: Number(versionParam) }
      : { month, status: { not: "SUPERSEDED" } },
    orderBy: { version: "desc" },
    include: {
      generatedBy: { select: { id: true, name: true, email: true } },
      entries: {
        include: {
          employee: {
            select: {
              id: true,
              name: true,
              email: true,
              podId: true,
              isPodLead: true,
              pod: { select: { name: true } },
            },
          },
        },
        orderBy: [{ employee: { name: "asc" } }, { date: "asc" }],
      },
      conflicts: {
        include: {
          brand: { select: { id: true, code: true, name: true } },
          process: { select: { id: true, code: true, name: true } },
          employee: { select: { id: true, name: true } },
        },
        orderBy: [{ isResolved: "asc" }, { severity: "asc" }, { date: "asc" }],
      },
    },
  });

  if (!roster) {
    return NextResponse.json({ roster: null, versions });
  }

  if (user.role === "EMPLOYEE" && user.employeeId) {
    return NextResponse.json({
      roster: {
        ...roster,
        entries: roster.entries.filter((e) => e.employeeId === user.employeeId),
        conflicts: roster.conflicts.filter((c) => c.employeeId === user.employeeId),
      },
      versions,
    });
  }

  if (user.role === "POD_LEAD" && user.podId) {
    return NextResponse.json({
      roster: {
        ...roster,
        entries: roster.entries.filter((e) => e.employee.podId === user.podId),
      },
      versions,
    });
  }

  return NextResponse.json({ roster, versions });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = rosterGenerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { month } = parsed.data;
  const preserveOverrides = body.preserveOverrides !== false;
  const confirmOverwritePublished = body.confirmOverwritePublished === true;

  const latestExisting = await prisma.roster.findFirst({
    where: { month, status: { not: "SUPERSEDED" } },
    orderBy: { version: "desc" },
    include: { entries: { where: { isManualOverride: true } } },
  });

  if (latestExisting?.status === "PUBLISHED" && !confirmOverwritePublished) {
    return NextResponse.json(
      {
        error: "A PUBLISHED roster exists for this month. Confirm regeneration to create a new version.",
        requiresConfirmation: true,
      },
      { status: 409 }
    );
  }

  const ctx = await loadSchedulerContext(month);
  let generatedEntries: GeneratedRosterEntry[];
  let generatedConflicts;
  let preservedOverridesCount = 0;
  let droppedOverrides: { employeeId: string; date: string; reason: string }[] = [];

  if (latestExisting && preserveOverrides && latestExisting.entries.length > 0) {
    const manualOverrides: GeneratedRosterEntry[] = latestExisting.entries.map((e) => ({
      employeeId: e.employeeId,
      date: e.date,
      status: e.status as RosterEntryStatus,
      assignedBrandProcesses: JSON.parse(e.assignedBrandProcesses) as AssignedBrandProcess[],
      scheduledHours: e.scheduledHours,
      isManualOverride: true,
      notes: e.notes,
    }));

    const regen = regenerateWithOverrides(
      {
        month,
        employees: ctx.employees,
        rules: ctx.rules,
        assignments: ctx.assignments,
        leaves: ctx.leaves,
        availabilities: ctx.availabilities,
        holidays: ctx.holidays,
        standardShiftHours: ctx.standardShiftHours,
      },
      manualOverrides
    );

    generatedEntries = regen.entries;
    generatedConflicts = regen.conflicts;
    preservedOverridesCount = regen.preservedOverridesCount;
    droppedOverrides = regen.droppedOverrides;
  } else {
    const gen = generateMonthlyRoster({
      month,
      employees: ctx.employees,
      rules: ctx.rules,
      assignments: ctx.assignments,
      leaves: ctx.leaves,
      availabilities: ctx.availabilities,
      holidays: ctx.holidays,
      standardShiftHours: ctx.standardShiftHours,
    });
    generatedEntries = gen.entries;
    generatedConflicts = gen.conflicts;
  }

  const nextVersion = (latestExisting?.version ?? 0) + 1;
  const criticalCount = generatedConflicts.filter((c) => c.severity === "CRITICAL").length;

  const roster = await prisma.$transaction(async (tx) => {
    if (latestExisting) {
      await tx.roster.update({
        where: { id: latestExisting.id },
        data: { status: "SUPERSEDED" },
      });
    }

    const created = await tx.roster.create({
      data: {
        month,
        version: nextVersion,
        lockVersion: 1,
        status: criticalCount > 0 ? "NEEDS_REVIEW" : "GENERATED",
        parentRosterId: latestExisting?.id ?? null,
        generatedById: user.id,
        conflictCount: generatedConflicts.length,
      },
    });

    if (generatedEntries.length > 0) {
      await tx.rosterEntry.createMany({
        data: generatedEntries.map((e) => ({
          rosterId: created.id,
          employeeId: e.employeeId,
          date: e.date,
          status: e.status,
          assignedBrandProcesses: JSON.stringify(e.assignedBrandProcesses),
          scheduledHours: e.scheduledHours,
          isManualOverride: e.isManualOverride,
          notes: e.notes,
        })),
      });
    }

    if (generatedConflicts.length > 0) {
      await tx.rosterConflict.createMany({
        data: generatedConflicts.map((c) => ({
          rosterId: created.id,
          date: c.date,
          brandId: c.brandId,
          processId: c.processId,
          employeeId: c.employeeId,
          severity: c.severity,
          type: c.type,
          requiredStaff: c.requiredStaff,
          availableStaff: c.availableStaff,
          shortage: c.shortage,
          message: c.message,
          suggestedResolution: c.suggestedResolution,
          isResolved: false,
        })),
      });
    }

    return created;
  });

  await recordAuditLog({
    actor: user,
    action: latestExisting ? "ROSTER_REGENERATED" : "ROSTER_GENERATED",
    entityType: "Roster",
    entityId: roster.id,
    summary: `${latestExisting ? "Regenerated" : "Generated"} ${month} v${nextVersion} (${generatedEntries.length} entries, ${generatedConflicts.length} conflicts, ${preservedOverridesCount} overrides preserved)`,
    metadata: { version: nextVersion, preservedOverridesCount, droppedOverrides },
  });

  return NextResponse.json(
    {
      rosterId: roster.id,
      version: nextVersion,
      entriesCount: generatedEntries.length,
      conflictCount: generatedConflicts.length,
      preservedOverridesCount,
      droppedOverrides,
    },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER", "POD_LEAD"]);
  if (error || !user) return error;

  const body = await req.json();

  if (body?.action === "PUBLISH") {
    if (user.role !== "OPS_MANAGER") {
      return NextResponse.json({ error: "Only Ops Manager can publish rosters" }, { status: 403 });
    }
    const parsed = rosterPublishSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const target = await prisma.roster.findUnique({ where: { id: parsed.data.rosterId } });
    if (!target) return NextResponse.json({ error: "Roster not found" }, { status: 404 });

    const criticalOpen = await prisma.rosterConflict.count({
      where: { rosterId: target.id, severity: "CRITICAL", isResolved: false },
    });
    if (criticalOpen > 0 && body.allowPublishWithConflicts !== true) {
      return NextResponse.json(
        { error: `Cannot publish: ${criticalOpen} unresolved CRITICAL coverage gaps remain.` },
        { status: 409 }
      );
    }

    const updated = await prisma.roster.update({
      where: { id: target.id },
      data: { status: "PUBLISHED", publishedAt: new Date(), lockVersion: { increment: 1 } },
    });
    await recordAuditLog({
      actor: user,
      action: "ROSTER_PUBLISHED",
      entityType: "Roster",
      entityId: updated.id,
      summary: `Published roster ${updated.month} v${updated.version}`,
    });
    return NextResponse.json({ roster: updated });
  }

  const parsed = rosterEntryEditSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const entry = await prisma.rosterEntry.findUnique({
    where: { id: parsed.data.entryId },
    include: { employee: true, roster: true },
  });
  if (!entry) return NextResponse.json({ error: "Roster entry not found" }, { status: 404 });

  if (!canManagePod(user, entry.employee.podId)) {
    return NextResponse.json({ error: "Forbidden for this Pod" }, { status: 403 });
  }

  // Optimistic Concurrency Check
  const expectedLockVersion = body.expectedLockVersion as number | undefined;
  if (
    typeof expectedLockVersion === "number" &&
    expectedLockVersion !== entry.roster.lockVersion
  ) {
    return NextResponse.json(
      {
        error: "Concurrent modification detected. Another manager updated this roster. Please refresh.",
      },
      { status: 409 }
    );
  }

  let bpJson = parsed.data.assignedBrandProcesses
    ? JSON.stringify(parsed.data.assignedBrandProcesses)
    : entry.assignedBrandProcesses;

  if (
    parsed.data.status === "WORKING" &&
    (!parsed.data.assignedBrandProcesses || parsed.data.assignedBrandProcesses.length === 0)
  ) {
    const empAssigns = await prisma.employeeAssignment.findMany({
      where: { employeeId: entry.employeeId, isActive: true },
      include: { brand: true, process: true },
    });
    bpJson = JSON.stringify(
      empAssigns.map((a) => ({
        brandId: a.brandId,
        brandCode: a.brand.code,
        brandName: a.brand.name,
        processId: a.processId,
        processCode: a.process.code,
        processName: a.process.name,
      }))
    );
  } else if (parsed.data.status !== "WORKING") {
    bpJson = "[]";
  }

  await prisma.$transaction(async (tx) => {
    await tx.rosterEntry.update({
      where: { id: entry.id },
      data: {
        status: parsed.data.status,
        assignedBrandProcesses: bpJson,
        scheduledHours: parsed.data.status === "WORKING" ? 8 : 0,
        isManualOverride: true,
        notes: parsed.data.notes ?? `Manual edit by ${user.name}`,
      },
    });
    await tx.roster.update({
      where: { id: entry.rosterId },
      data: { lockVersion: { increment: 1 } },
    });
  });

  const conflicts = await revalidateAndSyncConflicts(entry.rosterId, entry.roster.month);

  await recordAuditLog({
    actor: user,
    action: "ROSTER_ENTRY_EDITED",
    entityType: "RosterEntry",
    entityId: entry.id,
    summary: `Updated ${entry.employee.name} on ${entry.date}: ${entry.status} -> ${parsed.data.status}`,
    metadata: { before: entry.status, after: parsed.data.status, conflictsRemaining: conflicts.length },
  });

  return NextResponse.json({ updated: true, conflictCount: conflicts.length });
}
