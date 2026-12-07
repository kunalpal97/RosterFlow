import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth, canManagePod } from "@/lib/auth/rbac";
import { employeeSchema } from "@/lib/validations/schemas";
import { recordAuditLog } from "@/lib/audit/audit";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error || !user) return error;

  const where =
    user.role === "EMPLOYEE" && user.employeeId
      ? { id: user.employeeId }
      : user.role === "POD_LEAD" && user.podId
        ? { podId: user.podId }
        : {};

  const employees = await prisma.employee.findMany({
    where,
    include: {
      pod: { select: { id: true, name: true } },
      assignments: {
        where: { isActive: true },
        include: {
          brand: { select: { id: true, code: true, name: true } },
          process: { select: { id: true, code: true, name: true } },
        },
      },
    },
    orderBy: [{ pod: { name: "asc" } }, { name: "asc" }],
  });

  return NextResponse.json({ employees });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER", "POD_LEAD"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = employeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  if (!canManagePod(user, parsed.data.podId)) {
    return NextResponse.json({ error: "Forbidden for this Pod" }, { status: 403 });
  }

  const employee = await prisma.employee.create({ data: parsed.data });
  await recordAuditLog({
    actor: user,
    action: "EMPLOYEE_CREATED",
    entityType: "Employee",
    entityId: employee.id,
    summary: `Added employee ${employee.name} (${employee.email})`,
    metadata: { after: employee },
  });

  return NextResponse.json({ employee }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER", "POD_LEAD", "EMPLOYEE"]);
  if (error || !user) return error;

  const body = await req.json();
  const {
    id,
    name,
    preferredWeeklyOffDay,
    defaultWeeklyOffDay,
    maxHoursPerWeek,
    joiningDate,
    leavingDate,
    isActive,
    podId,
    isPodLead,
  } = body as {
    id: string;
    name?: string;
    preferredWeeklyOffDay?: number | null;
    defaultWeeklyOffDay?: number;
    maxHoursPerWeek?: number;
    joiningDate?: string | null;
    leavingDate?: string | null;
    isActive?: boolean;
    podId?: string;
    isPodLead?: boolean;
  };

  if (!id) return NextResponse.json({ error: "Missing employee id" }, { status: 400 });

  const existing = await prisma.employee.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

  if (user.role === "EMPLOYEE") {
    if (user.employeeId !== id) {
      return NextResponse.json({ error: "Employees can only update their own preference" }, { status: 403 });
    }
    const updated = await prisma.employee.update({
      where: { id },
      data: { preferredWeeklyOffDay: preferredWeeklyOffDay ?? null },
    });
    await recordAuditLog({
      actor: user,
      action: "EMPLOYEE_PREFERENCE_UPDATED",
      entityType: "Employee",
      entityId: id,
      summary: `${existing.name} updated preferred weekly-off day`,
    });
    return NextResponse.json({ employee: updated });
  }

  if (!canManagePod(user, existing.podId)) {
    return NextResponse.json({ error: "Forbidden for this Pod" }, { status: 403 });
  }

  const updated = await prisma.employee.update({
    where: { id },
    data: {
      ...(name ? { name } : {}),
      ...(typeof preferredWeeklyOffDay !== "undefined" ? { preferredWeeklyOffDay } : {}),
      ...(typeof defaultWeeklyOffDay === "number" ? { defaultWeeklyOffDay } : {}),
      ...(typeof maxHoursPerWeek === "number" ? { maxHoursPerWeek } : {}),
      ...(typeof joiningDate !== "undefined" ? { joiningDate } : {}),
      ...(typeof leavingDate !== "undefined" ? { leavingDate } : {}),
      ...(typeof isActive === "boolean" ? { isActive } : {}),
      ...(typeof isPodLead === "boolean" && user.role === "OPS_MANAGER" ? { isPodLead } : {}),
      ...(podId && user.role === "OPS_MANAGER" ? { podId } : {}),
    },
  });

  await recordAuditLog({
    actor: user,
    action: isActive === false && existing.isActive ? "EMPLOYEE_DEACTIVATED" : "EMPLOYEE_UPDATED",
    entityType: "Employee",
    entityId: id,
    summary: `${isActive === false && existing.isActive ? "Deactivated" : "Updated"} employee ${existing.name}`,
    metadata: { before: existing, after: updated },
  });

  return NextResponse.json({ employee: updated });
}

export async function DELETE(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const historyCount = await prisma.rosterEntry.count({ where: { employeeId: id } });
  if (historyCount > 0) {
    return NextResponse.json(
      { error: "Employee has historical roster records. Deactivate instead of deleting." },
      { status: 409 }
    );
  }

  const emp = await prisma.employee.delete({ where: { id } });
  await recordAuditLog({
    actor: user,
    action: "EMPLOYEE_DELETED",
    entityType: "Employee",
    entityId: id,
    summary: `Removed employee ${emp.name}`,
  });

  return NextResponse.json({ deleted: true });
}
