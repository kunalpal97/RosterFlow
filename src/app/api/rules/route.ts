import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";
import { ruleSchema } from "@/lib/validations/schemas";
import { recordAuditLog } from "@/lib/audit/audit";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const rules = await prisma.brandProcessRule.findMany({
    include: {
      brand: { select: { id: true, code: true, name: true } },
      process: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ brand: { name: "asc" } }, { process: { code: "asc" } }],
  });

  return NextResponse.json({ rules });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = ruleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const rule = await prisma.brandProcessRule.upsert({
    where: {
      brandId_processId: {
        brandId: parsed.data.brandId,
        processId: parsed.data.processId,
      },
    },
    update: {
      operatingMode: parsed.data.operatingMode,
      minStaffPerDay: parsed.data.minStaffPerDay,
      effectiveFrom: body.effectiveFrom ?? null,
      effectiveTo: body.effectiveTo ?? null,
      isActive: true,
    },
    create: {
      ...parsed.data,
      effectiveFrom: body.effectiveFrom ?? null,
      effectiveTo: body.effectiveTo ?? null,
    },
    include: { brand: true, process: true },
  });

  await recordAuditLog({
    actor: user,
    action: "RULE_UPSERTED",
    entityType: "BrandProcessRule",
    entityId: rule.id,
    summary: `Set ${rule.brand.name} (${rule.process.code}) rule: ${rule.operatingMode}, minStaff=${rule.minStaffPerDay}`,
  });

  return NextResponse.json({ rule }, { status: 201 });
}

export async function DELETE(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const rule = await prisma.brandProcessRule.delete({
    where: { id },
    include: { brand: true, process: true },
  });
  await recordAuditLog({
    actor: user,
    action: "RULE_DELETED",
    entityType: "BrandProcessRule",
    entityId: id,
    summary: `Removed rule for ${rule.brand.name} (${rule.process.code})`,
  });

  return NextResponse.json({ deleted: true });
}
