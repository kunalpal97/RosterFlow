import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireAuth, canManagePod } from "@/lib/auth/rbac";
import { recordAuditLog } from "@/lib/audit/audit";

const availabilitySchema = z.object({
  employeeId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  status: z.enum(["AVAILABLE", "UNAVAILABLE", "PREFERRED_OFF"]),
  reason: z.string().max(200).optional(),
});

export async function GET() {
  const { user, error } = await requireAuth();
  if (error || !user) return error;

  const where =
    user.role === "EMPLOYEE" && user.employeeId
      ? { employeeId: user.employeeId }
      : user.role === "POD_LEAD" && user.podId
        ? { employee: { podId: user.podId } }
        : {};

  const availabilities = await prisma.employeeAvailability.findMany({
    where,
    include: {
      employee: { select: { id: true, name: true, podId: true, pod: { select: { name: true } } } },
    },
    orderBy: { date: "asc" },
  });

  return NextResponse.json({ availabilities });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error || !user) return error;

  const body = await req.json();
  const parsed = availabilitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  if (user.role === "EMPLOYEE" && user.employeeId !== parsed.data.employeeId) {
    return NextResponse.json({ error: "Employees can only update their own availability" }, { status: 403 });
  }

  const emp = await prisma.employee.findUnique({ where: { id: parsed.data.employeeId } });
  if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

  if (user.role === "POD_LEAD" && !canManagePod(user, emp.podId)) {
    return NextResponse.json({ error: "Forbidden for this Pod" }, { status: 403 });
  }

  const record = await prisma.employeeAvailability.upsert({
    where: {
      employeeId_date: {
        employeeId: parsed.data.employeeId,
        date: parsed.data.date,
      },
    },
    update: { status: parsed.data.status, reason: parsed.data.reason ?? null },
    create: parsed.data,
    include: { employee: { select: { name: true } } },
  });

  await recordAuditLog({
    actor: user,
    action: "AVAILABILITY_UPDATED",
    entityType: "EmployeeAvailability",
    entityId: record.id,
    summary: `Set ${record.employee.name} availability on ${record.date} to ${record.status}`,
  });

  return NextResponse.json({ availability: record }, { status: 201 });
}

export async function DELETE(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER", "POD_LEAD"]);
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const existing = await prisma.employeeAvailability.findUnique({
    where: { id },
    include: { employee: true },
  });
  if (!existing) return NextResponse.json({ error: "Record not found" }, { status: 404 });

  if (!canManagePod(user, existing.employee.podId)) {
    return NextResponse.json({ error: "Forbidden for this Pod" }, { status: 403 });
  }

  await prisma.employeeAvailability.delete({ where: { id } });
  await recordAuditLog({
    actor: user,
    action: "AVAILABILITY_DELETED",
    entityType: "EmployeeAvailability",
    entityId: id,
    summary: `Removed availability override for ${existing.employee.name} on ${existing.date}`,
  });

  return NextResponse.json({ deleted: true });
}
