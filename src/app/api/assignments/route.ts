import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth, canManagePod } from "@/lib/auth/rbac";
import { assignmentSchema } from "@/lib/validations/schemas";
import { recordAuditLog } from "@/lib/audit/audit";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const assignments = await prisma.employeeAssignment.findMany({
    include: {
      employee: { select: { id: true, name: true, podId: true } },
      brand: { select: { id: true, code: true, name: true } },
      process: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ brand: { name: "asc" } }, { process: { code: "asc" } }],
  });

  return NextResponse.json({ assignments });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER", "POD_LEAD"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = assignmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const emp = await prisma.employee.findUnique({ where: { id: parsed.data.employeeId } });
  if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

  if (!canManagePod(user, emp.podId)) {
    return NextResponse.json({ error: "Forbidden for this Pod" }, { status: 403 });
  }

  const assignment = await prisma.employeeAssignment.create({
    data: parsed.data,
    include: { brand: true, process: true, employee: true },
  });

  await recordAuditLog({
    actor: user,
    action: "ASSIGNMENT_CREATED",
    entityType: "EmployeeAssignment",
    entityId: assignment.id,
    summary: `Assigned ${assignment.employee.name} to ${assignment.brand.name} (${assignment.process.code})`,
  });

  return NextResponse.json({ assignment }, { status: 201 });
}

export async function DELETE(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER", "POD_LEAD"]);
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const existing = await prisma.employeeAssignment.findUnique({
    where: { id },
    include: { employee: true, brand: true, process: true },
  });
  if (!existing) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });

  if (!canManagePod(user, existing.employee.podId)) {
    return NextResponse.json({ error: "Forbidden for this Pod" }, { status: 403 });
  }

  await prisma.employeeAssignment.delete({ where: { id } });
  await recordAuditLog({
    actor: user,
    action: "ASSIGNMENT_DELETED",
    entityType: "EmployeeAssignment",
    entityId: id,
    summary: `Unassigned ${existing.employee.name} from ${existing.brand.name} (${existing.process.code})`,
  });

  return NextResponse.json({ deleted: true });
}
