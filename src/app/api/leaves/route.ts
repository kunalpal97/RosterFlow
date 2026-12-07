import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth, canManagePod } from "@/lib/auth/rbac";
import { leaveCreateSchema, leaveReviewSchema } from "@/lib/validations/schemas";
import { recordAuditLog } from "@/lib/audit/audit";
import { revalidateAndSyncConflicts } from "@/lib/scheduler/db-helpers";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error || !user) return error;

  const where =
    user.role === "EMPLOYEE" && user.employeeId
      ? { employeeId: user.employeeId }
      : user.role === "POD_LEAD" && user.podId
        ? { employee: { podId: user.podId } }
        : {};

  const leaves = await prisma.leaveRequest.findMany({
    where,
    include: {
      employee: { select: { id: true, name: true, podId: true, pod: { select: { name: true } } } },
      reviewedBy: { select: { id: true, name: true } },
    },
    orderBy: [{ status: "asc" }, { date: "asc" }],
  });

  return NextResponse.json({ leaves });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error || !user) return error;

  const body = await req.json();
  const parsed = leaveCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  if (user.role === "EMPLOYEE" && user.employeeId !== parsed.data.employeeId) {
    return NextResponse.json({ error: "Employees can only submit leaves for themselves" }, { status: 403 });
  }

  const emp = await prisma.employee.findUnique({ where: { id: parsed.data.employeeId } });
  if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

  if (user.role === "POD_LEAD" && !canManagePod(user, emp.podId)) {
    return NextResponse.json({ error: "Forbidden for this Pod" }, { status: 403 });
  }

  const leave = await prisma.leaveRequest.create({
    data: parsed.data,
    include: { employee: true },
  });

  await recordAuditLog({
    actor: user,
    action: "LEAVE_REQUESTED",
    entityType: "LeaveRequest",
    entityId: leave.id,
    summary: `${leave.employee.name} requested ${leave.type} on ${leave.date}`,
  });

  return NextResponse.json({ leave }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER", "POD_LEAD"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = leaveReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.leaveRequest.findUnique({
    where: { id: parsed.data.id },
    include: { employee: true },
  });
  if (!existing) return NextResponse.json({ error: "Leave request not found" }, { status: 404 });

  if (!canManagePod(user, existing.employee.podId)) {
    return NextResponse.json({ error: "Forbidden for this Pod" }, { status: 403 });
  }

  const updated = await prisma.leaveRequest.update({
    where: { id: existing.id },
    data: {
      status: parsed.data.status,
      reviewedById: user.id,
    },
  });

  let newConflictsCount = 0;
  if (parsed.data.status === "APPROVED") {
    const month = existing.date.slice(0, 7);
    const activeRoster = await prisma.roster.findFirst({
      where: { month, status: { not: "SUPERSEDED" } },
      orderBy: { version: "desc" },
    });

    if (activeRoster) {
      const entryStatus =
        existing.type === "COMP_OFF"
          ? "COMP_OFF"
          : existing.type === "UNPLANNED_ABSENCE"
            ? "UNASSIGNED_GAP"
            : "PLANNED_LEAVE";

      await prisma.rosterEntry.updateMany({
        where: {
          rosterId: activeRoster.id,
          employeeId: existing.employeeId,
          date: existing.date,
        },
        data: {
          status: entryStatus,
          assignedBrandProcesses: "[]",
          scheduledHours: 0,
          notes: `Approved ${existing.type} (post-generation update)`,
        },
      });

      const conflicts = await revalidateAndSyncConflicts(activeRoster.id, month);
      newConflictsCount = conflicts.length;
    }
  }

  await recordAuditLog({
    actor: user,
    action: `LEAVE_${parsed.data.status}`,
    entityType: "LeaveRequest",
    entityId: existing.id,
    summary: `${parsed.data.status} ${existing.type} for ${existing.employee.name} on ${existing.date}`,
    metadata: { newConflictsCount },
  });

  return NextResponse.json({ leave: updated, newConflictsCount });
}
