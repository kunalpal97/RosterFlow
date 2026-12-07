import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";

export async function GET(req: Request) {
  const { user, error } = await requireAuth();
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit") ?? "100"), 250);

  const where =
    user.role === "OPS_MANAGER"
      ? {}
      : user.role === "POD_LEAD"
        ? {
            OR: [
              { actorId: user.id },
              { actorRole: "EMPLOYEE" },
            ],
          }
        : { actorId: user.id };

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return NextResponse.json({ logs });
}
