import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";
import { brandSchema } from "@/lib/validations/schemas";
import { recordAuditLog } from "@/lib/audit/audit";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const brands = await prisma.brand.findMany({
    include: {
      rules: { include: { process: true } },
      assignments: {
        where: { isActive: true },
        include: {
          employee: { select: { id: true, name: true, podId: true } },
          process: { select: { id: true, code: true, name: true } },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ brands });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = brandSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const brand = await prisma.brand.create({ data: parsed.data });
  await recordAuditLog({
    actor: user,
    action: "BRAND_CREATED",
    entityType: "Brand",
    entityId: brand.id,
    summary: `Added brand ${brand.name} (${brand.code})`,
    metadata: { after: brand },
  });

  return NextResponse.json({ brand }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const body = await req.json();
  const { id, name, code, isActive } = body as {
    id: string;
    name?: string;
    code?: string;
    isActive?: boolean;
  };
  if (!id) return NextResponse.json({ error: "Missing brand id" }, { status: 400 });

  const existing = await prisma.brand.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Brand not found" }, { status: 404 });

  const brand = await prisma.brand.update({
    where: { id },
    data: {
      ...(name ? { name } : {}),
      ...(code ? { code: code.toUpperCase() } : {}),
      ...(typeof isActive === "boolean" ? { isActive } : {}),
    },
  });

  await recordAuditLog({
    actor: user,
    action: "BRAND_UPDATED",
    entityType: "Brand",
    entityId: id,
    summary: `Updated brand ${brand.name} (${brand.code}, active=${brand.isActive})`,
    metadata: { before: existing, after: brand },
  });

  return NextResponse.json({ brand });
}

export async function DELETE(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const conflictHistory = await prisma.rosterConflict.count({ where: { brandId: id } });
  if (conflictHistory > 0) {
    return NextResponse.json(
      { error: "Brand is referenced by historical roster conflicts. Deactivate instead of deleting." },
      { status: 409 }
    );
  }

  const brand = await prisma.brand.delete({ where: { id } });
  await recordAuditLog({
    actor: user,
    action: "BRAND_DELETED",
    entityType: "Brand",
    entityId: id,
    summary: `Deleted brand ${brand.name} (${brand.code})`,
  });

  return NextResponse.json({ deleted: true });
}
