import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";
import { recordAuditLog } from "@/lib/audit/audit";

const updateUserSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["OPS_MANAGER", "POD_LEAD", "EMPLOYEE"]).optional(),
  isActive: z.boolean().optional(),
  employeeId: z.string().nullable().optional(),
});

export async function GET() {
  const { error } = await requireAuth(["OPS_MANAGER"]);
  if (error) return error;

  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      employeeId: true,
      createdAt: true,
      employee: { select: { id: true, name: true, pod: { select: { name: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ users });
}

export async function PATCH(req: Request) {
  const { user: actor, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !actor) return error;

  const body = await req.json();
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({
    where: { id: parsed.data.id },
    select: { id: true, email: true, name: true, role: true, isActive: true, employeeId: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const updated = await prisma.user.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.role ? { role: parsed.data.role } : {}),
      ...(typeof parsed.data.isActive === "boolean" ? { isActive: parsed.data.isActive } : {}),
      ...(typeof parsed.data.employeeId !== "undefined" ? { employeeId: parsed.data.employeeId } : {}),
    },
    select: { id: true, email: true, name: true, role: true, isActive: true, employeeId: true },
  });

  await recordAuditLog({
    actor,
    action: "USER_ROLE_UPDATED",
    entityType: "User",
    entityId: updated.id,
    summary: `Updated user ${updated.email} (role: ${existing.role} -> ${updated.role}, active: ${updated.isActive})`,
    metadata: { before: existing, after: updated },
  });

  return NextResponse.json({ user: updated });
}
