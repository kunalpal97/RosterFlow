import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";
import { podSchema } from "@/lib/validations/schemas";
import { recordAuditLog } from "@/lib/audit/audit";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const pods = await prisma.pod.findMany({
    include: {
      employees: {
        select: { id: true, name: true, email: true, isPodLead: true, isActive: true },
      },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ pods });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = podSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const pod = await prisma.pod.create({ data: parsed.data });
  await recordAuditLog({
    actor: user,
    action: "POD_CREATED",
    entityType: "Pod",
    entityId: pod.id,
    summary: `Created pod "${pod.name}"`,
    metadata: { after: pod },
  });

  return NextResponse.json({ pod }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const body = await req.json();
  const { id, name, description, isActive } = body as {
    id: string;
    name?: string;
    description?: string;
    isActive?: boolean;
  };
  if (!id) return NextResponse.json({ error: "Missing pod id" }, { status: 400 });

  const existing = await prisma.pod.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Pod not found" }, { status: 404 });

  const pod = await prisma.pod.update({
    where: { id },
    data: {
      ...(name ? { name } : {}),
      ...(typeof description !== "undefined" ? { description } : {}),
      ...(typeof isActive === "boolean" ? { isActive } : {}),
    },
  });

  await recordAuditLog({
    actor: user,
    action: "POD_UPDATED",
    entityType: "Pod",
    entityId: id,
    summary: `Updated pod "${pod.name}"`,
    metadata: { before: existing, after: pod },
  });

  return NextResponse.json({ pod });
}

export async function DELETE(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const empCount = await prisma.employee.count({ where: { podId: id } });
  if (empCount > 0) {
    return NextResponse.json(
      { error: "Cannot delete a Pod that still has assigned employees." },
      { status: 409 }
    );
  }

  const pod = await prisma.pod.delete({ where: { id } });
  await recordAuditLog({
    actor: user,
    action: "POD_DELETED",
    entityType: "Pod",
    entityId: id,
    summary: `Deleted pod "${pod.name}"`,
  });

  return NextResponse.json({ deleted: true });
}
