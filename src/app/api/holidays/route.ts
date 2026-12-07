import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";
import { holidaySchema } from "@/lib/validations/schemas";
import { recordAuditLog } from "@/lib/audit/audit";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const holidays = await prisma.publicHoliday.findMany({ orderBy: { date: "asc" } });
  return NextResponse.json({ holidays });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const body = await req.json();
  const parsed = holidaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const holiday = await prisma.publicHoliday.create({ data: parsed.data });
  await recordAuditLog({
    actor: user,
    action: "HOLIDAY_CREATED",
    entityType: "PublicHoliday",
    entityId: holiday.id,
    summary: `Added public holiday "${holiday.name}" on ${holiday.date}`,
  });

  return NextResponse.json({ holiday }, { status: 201 });
}

export async function DELETE(req: Request) {
  const { user, error } = await requireAuth(["OPS_MANAGER"]);
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const holiday = await prisma.publicHoliday.delete({ where: { id } });
  await recordAuditLog({
    actor: user,
    action: "HOLIDAY_DELETED",
    entityType: "PublicHoliday",
    entityId: id,
    summary: `Removed public holiday "${holiday.name}" (${holiday.date})`,
  });

  return NextResponse.json({ deleted: true });
}
