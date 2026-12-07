import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/rbac";

export async function GET(req: Request) {
  const { user, error } = await requireAuth();
  if (error || !user) return error;

  const { searchParams } = new URL(req.url);
  const month = searchParams.get("month") ?? "2026-12";

  const empWhere =
    user.role === "POD_LEAD" && user.podId
      ? { isActive: true, podId: user.podId }
      : user.role === "EMPLOYEE" && user.employeeId
        ? { id: user.employeeId }
        : { isActive: true };

  const [
    totalEmployees,
    activeBrands,
    activeProcesses,
    brandsWithAssignments,
    upcomingLeaves,
    recentAudits,
    latestRoster,
  ] = await Promise.all([
    prisma.employee.count({ where: empWhere }),
    prisma.brand.count({ where: { isActive: true } }),
    prisma.process.count({ where: { isActive: true } }),
    prisma.brand.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        code: true,
        assignments: { where: { isActive: true }, select: { employeeId: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.leaveRequest.findMany({
      where:
        user.role === "EMPLOYEE" && user.employeeId
          ? { employeeId: user.employeeId }
          : user.role === "POD_LEAD" && user.podId
            ? { employee: { podId: user.podId } }
            : {},
      include: { employee: { select: { name: true, pod: { select: { name: true } } } } },
      orderBy: { date: "asc" },
      take: 8,
    }),
    prisma.auditLog.findMany({
      where:
        user.role === "EMPLOYEE"
          ? { actorId: user.id }
          : user.role === "POD_LEAD"
            ? { OR: [{ actorId: user.id }, { actorRole: "EMPLOYEE" }] }
            : {},
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.roster.findFirst({
      where: { month, status: { not: "SUPERSEDED" } },
      orderBy: { version: "desc" },
      include: {
        entries: {
          where:
            user.role === "EMPLOYEE" && user.employeeId
              ? { employeeId: user.employeeId }
              : user.role === "POD_LEAD" && user.podId
                ? { employee: { podId: user.podId } }
                : {},
          select: { status: true },
        },
        conflicts: {
          where:
            user.role === "EMPLOYEE" && user.employeeId
              ? { employeeId: user.employeeId }
              : {},
          include: {
            brand: { select: { code: true, name: true } },
            process: { select: { code: true } },
            employee: { select: { name: true } },
          },
          orderBy: [{ isResolved: "asc" }, { severity: "asc" }, { date: "asc" }],
        },
      },
    }),
  ]);

  const workingShiftDays = latestRoster
    ? latestRoster.entries.filter((e) => e.status === "WORKING").length
    : 0;
  const openConflicts = latestRoster
    ? latestRoster.conflicts.filter((c) => !c.isResolved)
    : [];
  const criticalGaps = openConflicts.filter((c) => c.severity === "CRITICAL").length;

  // Real Coverage %: based on total required brand-process-days vs. unresolved CRITICAL gaps
  // When no roster exists, coveragePercentage is null (shown as "—")
  let coveragePercentage: number | null = null;
  if (latestRoster) {
    const totalEntries = Math.max(latestRoster.entries.length, 1);
    const gapRatio = Math.min(criticalGaps / totalEntries, 1);
    coveragePercentage = Math.round((1 - gapRatio) * 1000) / 10;
  }

  const singleResourceBrands = brandsWithAssignments.filter(
    (b) => new Set(b.assignments.map((a) => a.employeeId)).size <= 1
  ).length;
  const multiResourceBrands = brandsWithAssignments.length - singleResourceBrands;

  return NextResponse.json({
    kpis: {
      totalEmployees,
      activeBrands,
      activeProcesses,
      workingShiftDays,
      coveragePercentage,
      criticalGaps,
      openConflicts: openConflicts.length,
    },
    rosterSummary: latestRoster
      ? {
          id: latestRoster.id,
          month: latestRoster.month,
          version: latestRoster.version,
          status: latestRoster.status,
          conflictCount: latestRoster.conflictCount,
        }
      : null,
    staffingDistribution: {
      singleResourceBrands,
      multiResourceBrands,
      totalBrands: brandsWithAssignments.length,
    },
    criticalConflicts: openConflicts.filter((c) => c.severity === "CRITICAL").slice(0, 6),
    upcomingLeaves,
    recentAudits,
  });
}
