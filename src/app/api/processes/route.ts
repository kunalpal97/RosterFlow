import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";
import { processSchema } from "@/lib/validations/schemas";
import { recordAuditLog } from "@/lib/audit/audit";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const processes = await prisma.process.findMany({ orderBy: { code: "asc" } });
  return NextResponse.json({ processes });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = processSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const proc = await prisma.process.create({ data: parsed.data });
  await recordAuditLog({
    actor: user,
    action: "PROCESS_CREATED",
    entityType: "Process",
    entityId: proc.id,
    summary: `Created process ${proc.name} (${proc.code})`,
  });

  return NextResponse.json({ process: proc }, { status: 201 });
}
