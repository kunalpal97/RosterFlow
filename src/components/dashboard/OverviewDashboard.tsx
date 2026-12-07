"use client";

import { useEffect, useState } from "react";
import {
  Users,
  Building2,
  Cpu,
  CalendarCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Clock,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MonthPicker } from "@/components/ui/date-picker";
import { Skeleton } from "@/components/ui/skeleton";

interface DashboardData {
  kpis: {
    totalEmployees: number;
    activeBrands: number;
    activeProcesses: number;
    workingShiftDays: number;
    coveragePercentage: number | null;
    criticalGaps: number;
    openConflicts: number;
  };
  rosterSummary: {
    id: string;
    month: string;
    version: number;
    status: string;
    conflictCount: number;
  } | null;
  staffingDistribution: {
    singleResourceBrands: number;
    multiResourceBrands: number;
    totalBrands: number;
  };
  criticalConflicts: {
    id: string;
    date: string;
    message: string;
    shortage: number;
    brand: { code: string; name: string };
    process: { code: string };
  }[];
  upcomingLeaves: {
    id: string;
    date: string;
    type: string;
    status: string;
    employee: { name: string; pod: { name: string } };
  }[];
  recentAudits: {
    id: string;
    action: string;
    summary: string;
    actorEmail: string;
    createdAt: string;
  }[];
}

export function OverviewDashboard({
  onNavigate,
}: {
  onNavigate: (section: string) => void;
}) {
  const [month, setMonth] = useState("2026-12");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/dashboard?month=${month}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && !d.error) setData(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month]);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-9 w-44" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  const { kpis, rosterSummary, staffingDistribution } = data;
  const singlePct =
    staffingDistribution.totalBrands > 0
      ? Math.round((staffingDistribution.singleResourceBrands / staffingDistribution.totalBrands) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Operations Overview</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live workforce metrics, coverage health, and roster status (Asia/Kolkata).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <MonthPicker value={month} onChange={setMonth} />
          <Button size="sm" onClick={() => onNavigate("roster")}>
            Open Roster <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* 7 Real DB-Calculated KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <Card onClick={() => onNavigate("employees")} className="cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700 transition">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-[11px] font-medium">Employees</span>
              <Users className="h-3.5 w-3.5" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1.5">{kpis.totalEmployees}</p>
          </CardContent>
        </Card>
        <Card onClick={() => onNavigate("brands")} className="cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700 transition">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-[11px] font-medium">Active Brands</span>
              <Building2 className="h-3.5 w-3.5" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1.5">{kpis.activeBrands}</p>
          </CardContent>
        </Card>
        <Card onClick={() => onNavigate("processes")} className="cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700 transition">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-[11px] font-medium">Processes</span>
              <Cpu className="h-3.5 w-3.5" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1.5">{kpis.activeProcesses}</p>
          </CardContent>
        </Card>
        <Card onClick={() => onNavigate("roster")} className="cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700 transition">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-[11px] font-medium">Shift-Days</span>
              <CalendarCheck className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-1.5">{kpis.workingShiftDays}</p>
          </CardContent>
        </Card>
        <Card onClick={() => onNavigate("roster")} className="cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700 transition">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-[11px] font-medium">Coverage %</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-indigo-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1.5">
              {kpis.coveragePercentage !== null ? `${kpis.coveragePercentage}%` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card onClick={() => onNavigate("conflicts")} className="cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700 transition">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-[11px] font-medium">Critical Gaps</span>
              <ShieldAlert className="h-3.5 w-3.5 text-red-500" />
            </div>
            <p className={`text-xl font-bold mt-1.5 ${kpis.criticalGaps > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
              {kpis.criticalGaps}
            </p>
          </CardContent>
        </Card>
        <Card onClick={() => onNavigate("conflicts")} className="cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700 transition">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-[11px] font-medium">Open Conflicts</span>
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
            </div>
            <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1.5">{kpis.openConflicts}</p>
          </CardContent>
        </Card>
      </div>

      {/* Middle Row: Roster Status & Brand Staffing Distribution */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Monthly Roster Status ({month})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {rosterSummary ? (
              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      Version v{rosterSummary.version}
                    </span>
                    <Badge variant={rosterSummary.status === "PUBLISHED" ? "success" : "warning"}>
                      {rosterSummary.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {rosterSummary.conflictCount} total conflicts tracked
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => onNavigate("roster")}>
                  Manage
                </Button>
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                No roster generated yet for {month}. Open Roster Management to generate v1.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Brand Staffing Distribution</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300">
                Single-Resource Brands ({staffingDistribution.singleResourceBrands})
              </span>
              <span className="font-semibold text-slate-900 dark:text-white">{singlePct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${singlePct}%` }} />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Multi-Resource Brands (2–3+ staff): {staffingDistribution.multiResourceBrands}</span>
              <span>Total: {staffingDistribution.totalBrands}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Critical Conflicts, Upcoming Leaves, Recent Audit */}
      <div className="grid lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Critical Conflicts</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => onNavigate("conflicts")}>
              View all
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.criticalConflicts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No critical gaps detected.</p>
            ) : (
              data.criticalConflicts.map((c) => (
                <div key={c.id} className="text-xs p-2.5 rounded-lg bg-red-50/70 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20">
                  <div className="flex items-center justify-between font-semibold text-red-700 dark:text-red-300 mb-0.5">
                    <span>{c.brand.code}:{c.process.code}</span>
                    <span className="font-mono">{c.date}</span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 line-clamp-2">{c.message}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Upcoming Leaves</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => onNavigate("leaves")}>
              Manage
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.upcomingLeaves.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No leave requests.</p>
            ) : (
              data.upcomingLeaves.map((l) => (
                <div key={l.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{l.employee.name}</div>
                    <div className="text-[11px] text-slate-400">{l.date} • {l.type.replace("_", " ")}</div>
                  </div>
                  <Badge variant={l.status === "APPROVED" ? "success" : l.status === "REJECTED" ? "destructive" : "warning"}>
                    {l.status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Recent Activity</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => onNavigate("audit")}>
              Audit Log
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.recentAudits.map((a) => (
              <div key={a.id} className="text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <div className="flex items-center gap-1.5 text-slate-400 mb-0.5">
                  <Clock className="h-3 w-3" />
                  <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">{a.action}</span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 line-clamp-2">{a.summary}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
