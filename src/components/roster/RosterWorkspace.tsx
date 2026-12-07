"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Play, CheckCheck, AlertTriangle, RefreshCw, Edit3, Building2, Users, Layers, Cpu, User, Search, X, Download } from "lucide-react";
import { ConflictPanel, type ConflictItem } from "@/components/conflicts/ConflictPanel";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { MonthPicker } from "@/components/ui/date-picker";
import type { AssignedBrandProcess, RosterEntryStatus, SessionUser } from "@/types";

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface RosterEntryItem {
  id: string;
  employeeId: string;
  date: string;
  status: RosterEntryStatus;
  assignedBrandProcesses: string;
  isManualOverride: boolean;
  notes: string | null;
  employee: {
    id: string;
    name: string;
    email: string;
    podId: string;
    isPodLead: boolean;
    pod: { name: string };
  };
}

interface RosterVersionItem {
  id: string;
  month: string;
  version: number;
  lockVersion: number;
  status: "DRAFT" | "GENERATED" | "NEEDS_REVIEW" | "PUBLISHED" | "SUPERSEDED";
  conflictCount: number;
}

interface RosterData {
  id: string;
  month: string;
  version: number;
  lockVersion: number;
  status: "DRAFT" | "GENERATED" | "NEEDS_REVIEW" | "PUBLISHED" | "SUPERSEDED";
  conflictCount: number;
  entries: RosterEntryItem[];
  conflicts: ConflictItem[];
}

interface BrandSummary {
  id: string;
  code: string;
  name: string;
  rules: { processId: string; operatingMode: string; minStaffPerDay: number; process: { id: string; code: string; name: string } }[];
}

const STATUS_STYLE: Record<RosterEntryStatus, { short: string; label: string; cls: string }> = {
  WORKING: {
    short: "W",
    label: "Working",
    cls: "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30",
  },
  WEEKLY_OFF: {
    short: "WO",
    label: "Weekly Off",
    cls: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  },
  PUBLIC_HOLIDAY: {
    short: "PH",
    label: "Holiday",
    cls: "bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-500/30",
  },
  PLANNED_LEAVE: {
    short: "PL",
    label: "Planned Leave",
    cls: "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30",
  },
  COMP_OFF: {
    short: "CO",
    label: "Comp-Off",
    cls: "bg-purple-100 dark:bg-purple-500/20 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-500/30",
  },
  UNASSIGNED_GAP: {
    short: "GAP",
    label: "Gap / Absent",
    cls: "bg-red-100 dark:bg-red-500/25 text-red-800 dark:text-red-300 border-red-300 dark:border-red-500/40 font-bold",
  },
};

export function RosterWorkspace({ user }: { user: SessionUser }) {
  const [month, setMonth] = useState("2026-12");
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [versions, setVersions] = useState<RosterVersionItem[]>([]);
  const [roster, setRoster] = useState<RosterData | null>(null);
  const [brands, setBrands] = useState<BrandSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [viewMode, setViewMode] = useState<"company" | "pod" | "brand" | "process" | "employee">(
    user.role === "EMPLOYEE" ? "employee" : "company"
  );
  const [selectedPod, setSelectedPod] = useState<string>("ALL");
  const [selectedBrandId, setSelectedBrandId] = useState<string>("");
  const [selectedProcessCode, setSelectedProcessCode] = useState<string>("CS");
  const [selectedEmpId, setSelectedEmpId] = useState<string>(user.employeeId ?? "");

  // Manual edit modal state
  const [editingEntry, setEditingEntry] = useState<RosterEntryItem | null>(null);
  const [editStatus, setEditStatus] = useState<RosterEntryStatus>("WORKING");
  const [editNotes, setEditNotes] = useState("");

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const url = selectedVersion
        ? `/api/rosters?month=${month}&version=${selectedVersion}`
        : `/api/rosters?month=${month}`;
      const [rRes, bRes] = await Promise.all([
        fetch(url).then((r) => r.json()),
        fetch("/api/brands").then((r) => r.json()),
      ]);
      setRoster(rRes.roster ?? null);
      setVersions(rRes.versions ?? []);
      setBrands(bRes.brands ?? []);
      if (bRes.brands?.[0] && !selectedBrandId) {
        setSelectedBrandId(bRes.brands[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [month, selectedVersion, selectedBrandId]);

  useEffect(() => {
    let active = true;
    const url = selectedVersion
      ? `/api/rosters?month=${month}&version=${selectedVersion}`
      : `/api/rosters?month=${month}`;
    Promise.all([
      fetch(url).then((r) => r.json()),
      fetch("/api/brands").then((r) => r.json()),
    ])
      .then(([rRes, bRes]) => {
        if (!active) return;
        setRoster(rRes.roster ?? null);
        setVersions(rRes.versions ?? []);
        setBrands(bRes.brands ?? []);
        if (bRes.brands?.[0] && !selectedBrandId) {
          setSelectedBrandId(bRes.brands[0].id);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month, selectedVersion, selectedBrandId]);

  async function handleGenerate(confirmOverwritePublished = false) {
    setBusy(true);
    try {
      const res = await fetch("/api/rosters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, preserveOverrides: true, confirmOverwritePublished }),
      });
      const json = await res.json();
      if (res.status === 409 && json.requiresConfirmation) {
        if (window.confirm("A PUBLISHED roster exists for this month. Create a new version while preserving manual overrides?")) {
          await handleGenerate(true);
        }
        return;
      }
      if (!res.ok) {
        toast.error(json.error || "Failed to generate roster");
      } else {
        setSelectedVersion(null);
        toast.success(
          `Generated v${json.version} (${json.entriesCount} shifts, ${json.conflictCount} conflicts, ${json.preservedOverridesCount ?? 0} overrides kept)`
        );
        await loadRoster();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    if (!roster) return;
    setBusy(true);
    try {
      const res = await fetch("/api/rosters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "PUBLISH", rosterId: roster.id }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(`Roster ${month} v${roster.version} published`);
        await loadRoster();
      } else {
        toast.error(json.error || "Failed to publish roster");
      }
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    if (!roster) return;
    const header = ["Employee", "Pod", ...dates];
    const rows = visibleEmployees.map((emp) => [
      emp.name,
      emp.pod.name,
      ...dates.map((d) => entryLookup.get(`${emp.id}:${d}`)?.status ?? "-"),
    ]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rosterflow-${month}-v${roster.version}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported CSV");
  }

  async function saveManualEdit() {
    if (!editingEntry || !roster) return;
    setBusy(true);
    try {
      const res = await fetch("/api/rosters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "EDIT_ENTRY",
          entryId: editingEntry.id,
          status: editStatus,
          notes: editNotes || null,
          expectedLockVersion: roster.lockVersion,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to update entry");
      } else {
        toast.success(`${editingEntry.employee.name} (${editingEntry.date}) updated — ${json.conflictCount} conflicts`);
        setEditingEntry(null);
        await loadRoster();
      }
    } finally {
      setBusy(false);
    }
  }

  const dates = roster
    ? Array.from(new Set(roster.entries.map((e) => e.date))).sort()
    : [];

  const employeesInRoster = (() => {
    if (!roster) return [];
    const map = new Map<string, RosterEntryItem["employee"]>();
    for (const e of roster.entries) {
      map.set(e.employeeId, e.employee);
    }
    return Array.from(map.values());
  })();

  const podsInRoster = Array.from(new Set(employeesInRoster.map((e) => e.pod.name))).sort();

  const effectiveSelectedEmpId = selectedEmpId || employeesInRoster[0]?.id || "";

  const entryLookup = new Map<string, RosterEntryItem>();
  for (const e of roster?.entries ?? []) {
    entryLookup.set(`${e.employeeId}:${e.date}`, e);
  }

  const canEditEntry = (empPodId: string) =>
    user.role === "OPS_MANAGER" || (user.role === "POD_LEAD" && user.podId === empPodId);

  const visibleEmployees = (() => {
    let list = employeesInRoster;
    if (viewMode === "pod" && selectedPod !== "ALL") {
      list = list.filter((e) => e.pod.name === selectedPod);
    } else if (viewMode === "process") {
      list = list.filter((emp) =>
        dates.some((d) => {
          const entry = entryLookup.get(`${emp.id}:${d}`);
          if (!entry) return false;
          const bps = JSON.parse(entry.assignedBrandProcesses) as AssignedBrandProcess[];
          return bps.some((bp) => bp.processCode === selectedProcessCode);
        })
      );
    } else if (viewMode === "employee") {
      const targetId = user.role === "EMPLOYEE" && user.employeeId ? user.employeeId : effectiveSelectedEmpId;
      list = list.filter((e) => e.id === targetId);
    }

    if (searchQuery.trim() && viewMode !== "employee") {
      const q = searchQuery.toLowerCase();
      list = list.filter((e) => e.name.toLowerCase().includes(q) || e.pod.name.toLowerCase().includes(q));
    }
    return list;
  })();

  const criticalCount = roster?.conflicts.filter((c) => c.severity === "CRITICAL").length ?? 0;
  const workingShifts = roster?.entries.filter((e) => e.status === "WORKING").length ?? 0;
  const coveragePct = roster
    ? Math.round((1 - Math.min(criticalCount / Math.max(roster.entries.length, 1), 1)) * 1000) / 10
    : 0;

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Month
              </label>
              <MonthPicker value={month} onChange={(m) => { setSelectedVersion(null); setMonth(m); }} />
            </div>

            {versions.length > 0 && (
              <div className="sm:pt-4 flex items-center gap-2">
                <Select
                  value={String(roster?.version ?? versions[0].version)}
                  onChange={(e) => setSelectedVersion(Number(e.target.value))}
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.version}>
                      v{v.version} ({v.status})
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {roster && (
              <div className="flex items-center gap-2 sm:pt-4">
                <Badge variant={roster.status === "PUBLISHED" ? "success" : roster.status === "NEEDS_REVIEW" ? "destructive" : "warning"}>
                  {roster.status}
                </Badge>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {employeesInRoster.length} specialists • {roster.conflictCount} conflicts
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {roster && (
              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={loadRoster} disabled={busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>

            {user.role === "OPS_MANAGER" && (
              <>
                <Button onClick={() => handleGenerate(false)} disabled={busy} size="sm">
                  <Play className="h-3.5 w-3.5" />
                  {roster ? "Regenerate" : "Generate Roster"}
                </Button>

                {roster && roster.status !== "PUBLISHED" && roster.status !== "SUPERSEDED" && (
                  <Button variant="success" size="sm" onClick={handlePublish} disabled={busy}>
                    <CheckCheck className="h-3.5 w-3.5" /> Publish
                  </Button>
                )}
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <Card className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading roster for {month}...
        </Card>
      ) : !roster ? (
        <Card className="border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No Roster Generated for {month}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {user.role === "OPS_MANAGER"
              ? 'Click "Generate Roster" to schedule all pods, brands, and conflict checks.'
              : "Ask your Ops Manager to generate the roster for this month."}
          </p>
        </Card>
      ) : (
        <>
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Scheduled Specialists</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{employeesInRoster.length}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Brands</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{brands.length}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Working Shift-Days</p>
                <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">{workingShifts}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Critical Coverage Gaps</p>
                <p className={`text-2xl font-bold mt-1 ${criticalCount > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                  {criticalCount}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Post-Generation Roster Summary Banner */}
          <Card className="border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/20">
            <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="default">v{roster.version}</Badge>
                <Badge variant={roster.status === "PUBLISHED" ? "success" : roster.status === "NEEDS_REVIEW" ? "destructive" : "warning"}>
                  {roster.status}
                </Badge>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Coverage Health: {coveragePct}%
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  {criticalCount > 0
                    ? `${criticalCount} critical gap(s) need review before publishing.`
                    : "All mandatory coverage rules satisfied — ready to publish."}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Lock v{roster.lockVersion} • Timezone: Asia/Kolkata
              </span>
            </CardContent>
          </Card>

          {/* Conflict Detection & Resolution Panel */}
          <ConflictPanel conflicts={roster.conflicts} />

          {/* 5 Stakeholder View Tabs */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
              {[
                { id: "company", label: "Company-Wide", icon: Layers, hide: user.role === "EMPLOYEE" },
                { id: "pod", label: "Pod-Wise", icon: Users, hide: user.role === "EMPLOYEE" },
                { id: "brand", label: "Brand-Wise", icon: Building2, hide: user.role === "EMPLOYEE" },
                { id: "process", label: "Process-Wise", icon: Cpu, hide: user.role === "EMPLOYEE" },
                { id: "employee", label: "Employee-Wise", icon: User, hide: false },
              ]
                .filter((t) => !t.hide)
                .map((t) => {
                  const Icon = t.icon;
                  const active = viewMode === t.id;
                  return (
                    <Button
                      key={t.id}
                      variant={active ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setViewMode(t.id as typeof viewMode)}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </Button>
                  );
                })}
            </div>

            {/* Contextual View Filter + Search */}
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {viewMode !== "brand" && viewMode !== "employee" && (
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter employee or pod..."
                    className="pl-8 w-full sm:w-48"
                  />
                </div>
              )}
              {viewMode === "pod" && (
                <Select value={selectedPod} onChange={(e) => setSelectedPod(e.target.value)}>
                  <option value="ALL">All Pods</option>
                  {podsInRoster.map((p) => <option key={p} value={p}>{p}</option>)}
                </Select>
              )}
              {viewMode === "brand" && (
                <Select value={selectedBrandId} onChange={(e) => setSelectedBrandId(e.target.value)}>
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                </Select>
              )}
              {viewMode === "process" && (
                <Select value={selectedProcessCode} onChange={(e) => setSelectedProcessCode(e.target.value)}>
                  {["CS", "ACC", "RET", "NDR"].map((code) => <option key={code} value={code}>{code}</option>)}
                </Select>
              )}
              {viewMode === "employee" && user.role !== "EMPLOYEE" && (
                <Select value={effectiveSelectedEmpId} onChange={(e) => setSelectedEmpId(e.target.value)}>
                  {employeesInRoster.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.pod.name})</option>)}
                </Select>
              )}
            </div>
          </div>

          {/* VIEW 1: BRAND-WISE COVERAGE VIEW */}
          {viewMode === "brand" ? (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                {(() => {
                  const brand = brands.find((b) => b.id === selectedBrandId);
                  if (!brand) return <div className="p-6 text-sm text-slate-500 dark:text-slate-400">Select a brand.</div>;
                  return (
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 text-left font-semibold text-slate-700 dark:text-slate-200 min-w-[155px] sm:min-w-[200px] border-r border-slate-200 dark:border-slate-800 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]">
                            {brand.name} — Process
                          </th>
                          {dates.map((d) => {
                            const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
                            return (
                              <th key={d} className={`px-1 py-1.5 text-center font-mono min-w-[40px] ${dow === 0 ? "bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400" : "text-slate-600 dark:text-slate-400"}`}>
                                <div className="text-[9px] font-sans uppercase">{SHORT_DAYS[dow]}</div>
                                <div>{d.slice(8)}</div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {brand.rules.map((rule) => (
                          <tr key={rule.processId}>
                            <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-3 py-2.5 font-medium text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]">
                              <div>{rule.process.code} ({rule.process.name})</div>
                              <div className="text-[10px] text-slate-400">{rule.operatingMode.replaceAll("_", " ")} • Min {rule.minStaffPerDay}</div>
                            </td>
                            {dates.map((d) => {
                              const hasConflict = roster.conflicts.some(
                                (c) => c.date === d && c.brand.id === brand.id && c.process.id === rule.processId && c.severity === "CRITICAL"
                              );
                              const workingCount = roster.entries.filter((e) => {
                                if (e.date !== d || e.status !== "WORKING") return false;
                                const bps = JSON.parse(e.assignedBrandProcesses) as AssignedBrandProcess[];
                                return bps.some((bp) => bp.brandId === brand.id && bp.processId === rule.processId);
                              }).length;

                              return (
                                <td key={d} className="p-1 text-center">
                                  <div
                                    className={`rounded py-1 font-semibold ${
                                      hasConflict
                                        ? "bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-500/40"
                                        : workingCount > 0
                                          ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                                          : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                                    }`}
                                    title={`${d}: ${workingCount} working`}
                                  >
                                    {workingCount}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </Card>
          ) : viewMode === "employee" && visibleEmployees[0] ? (
            /* VIEW 2: EMPLOYEE-WISE MONTHLY CALENDAR GRID */
            (() => {
              const emp = visibleEmployees[0];
              const empEntries = dates.map((d) => entryLookup.get(`${emp.id}:${d}`)).filter((x): x is RosterEntryItem => Boolean(x));
              const firstDow = dates[0] ? new Date(`${dates[0]}T00:00:00Z`).getUTCDay() : 0;
              const counts = {
                WORKING: empEntries.filter((e) => e.status === "WORKING").length,
                WEEKLY_OFF: empEntries.filter((e) => e.status === "WEEKLY_OFF").length,
                PUBLIC_HOLIDAY: empEntries.filter((e) => e.status === "PUBLIC_HOLIDAY").length,
                LEAVE: empEntries.filter((e) => e.status === "PLANNED_LEAVE" || e.status === "COMP_OFF" || e.status === "UNASSIGNED_GAP").length,
              };

              return (
                <Card className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{emp.name}</h3>
                        {emp.isPodLead && <Badge variant="success">Pod Lead</Badge>}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {emp.pod.name} • {emp.email}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="success">{counts.WORKING} Working</Badge>
                      <Badge variant="secondary">{counts.WEEKLY_OFF} Weekly Off</Badge>
                      <Badge variant="default">{counts.PUBLIC_HOLIDAY} Holidays</Badge>
                      {counts.LEAVE > 0 && <Badge variant="warning">{counts.LEAVE} Leave/Gap</Badge>}
                    </div>
                  </div>

                  {/* Sun - Sat Calendar Grid */}
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {SHORT_DAYS.map((day) => (
                      <div key={day} className="py-1">{day}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                    {Array.from({ length: firstDow }).map((_, idx) => (
                      <div key={`pad-${idx}`} className="min-h-[68px] sm:min-h-[82px] rounded-lg bg-slate-50/50 dark:bg-slate-900/40" />
                    ))}
                    {empEntries.map((entry) => {
                      const st = STATUS_STYLE[entry.status];
                      const bps = JSON.parse(entry.assignedBrandProcesses) as AssignedBrandProcess[];
                      const editable = canEditEntry(emp.podId);
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          disabled={!editable}
                          onClick={() => {
                            if (!editable) return;
                            setEditingEntry(entry);
                            setEditStatus(entry.status);
                            setEditNotes(entry.notes ?? "");
                          }}
                          className={`min-h-[68px] sm:min-h-[82px] rounded-xl border p-1.5 sm:p-2 text-left flex flex-col justify-between transition ${st.cls} ${
                            editable ? "hover:opacity-85 cursor-pointer" : "cursor-default"
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-mono text-xs font-bold">{entry.date.slice(8)}</span>
                            <span className="text-[10px] font-bold">{st.short}</span>
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {bps.slice(0, 2).map((bp) => (
                              <span key={`${bp.brandId}-${bp.processId}`} className="text-[9px] font-semibold bg-white/70 dark:bg-slate-900/60 px-1 rounded truncate max-w-full">
                                {bp.brandCode}:{bp.processCode}
                              </span>
                            ))}
                            {bps.length > 2 && <span className="text-[9px] font-semibold">+{bps.length - 2}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </Card>
              );
            })()
          ) : (
            /* VIEW 3: MATRIX VIEW (Company / Pod / Process) */
            <Card className="overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex flex-wrap gap-3">
                  <span><strong className="text-emerald-700 dark:text-emerald-400">W</strong> Working</span>
                  <span><strong className="text-slate-600 dark:text-slate-300">WO</strong> Weekly Off</span>
                  <span><strong className="text-sky-700 dark:text-sky-400">PH</strong> Public Holiday</span>
                  <span><strong className="text-amber-700 dark:text-amber-400">PL</strong> Planned Leave</span>
                  <span><strong className="text-purple-700 dark:text-purple-400">CO</strong> Comp-Off</span>
                  <span><strong className="text-red-700 dark:text-red-400">GAP</strong> Gap</span>
                </div>
                {(user.role === "OPS_MANAGER" || user.role === "POD_LEAD") && (
                  <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium">
                    <Edit3 className="h-3.5 w-3.5" /> Click cell to edit • Click name for calendar
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-left font-semibold text-slate-700 dark:text-slate-200 min-w-[145px] sm:min-w-[200px] border-r border-slate-200 dark:border-slate-800 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]">
                        Employee / Pod
                      </th>
                      {dates.map((d) => {
                        const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
                        return (
                          <th key={d} className={`px-1 py-1.5 text-center font-mono min-w-[38px] ${dow === 0 ? "bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400" : "text-slate-600 dark:text-slate-400"}`}>
                            <div className="text-[9px] font-sans uppercase">{SHORT_DAYS[dow]}</div>
                            <div>{d.slice(8)}</div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleEmployees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-3 py-2 border-r border-slate-200 dark:border-slate-800 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEmpId(emp.id);
                              setViewMode("employee");
                            }}
                            className="text-left group cursor-pointer"
                          >
                            <div className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                              {emp.name}
                              {emp.isPodLead && <span className="ml-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">(Lead)</span>}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[130px] sm:max-w-[180px]">{emp.pod.name}</div>
                          </button>
                        </td>
                        {dates.map((d) => {
                          const entry = entryLookup.get(`${emp.id}:${d}`);
                          if (!entry) return <td key={d} className="p-1 text-center text-slate-300">-</td>;
                          const st = STATUS_STYLE[entry.status];
                          const editable = canEditEntry(emp.podId);
                          return (
                            <td key={d} className="p-0.5 text-center">
                              <button
                                type="button"
                                disabled={!editable}
                                onClick={() => {
                                  if (!editable) return;
                                  setEditingEntry(entry);
                                  setEditStatus(entry.status);
                                  setEditNotes(entry.notes ?? "");
                                }}
                                title={`${emp.name} on ${d}: ${entry.status}${entry.notes ? ` (${entry.notes})` : ""}`}
                                className={`w-full rounded border py-1 text-[11px] transition ${st.cls} ${
                                  entry.isManualOverride ? "ring-1 ring-indigo-500" : ""
                                } ${editable ? "hover:opacity-80 cursor-pointer" : "cursor-default"}`}
                              >
                                {st.short}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Manual Edit Modal */}
      {editingEntry && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <Card className="max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Shift — {editingEntry.employee.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {editingEntry.employee.pod.name} • <span className="font-mono font-semibold">{editingEntry.date}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const bps = JSON.parse(editingEntry.assignedBrandProcesses) as AssignedBrandProcess[];
              if (bps.length === 0) return null;
              return (
                <div className="flex flex-wrap gap-1.5">
                  {bps.map((bp) => (
                    <Badge key={`${bp.brandId}-${bp.processId}`} variant="default">
                      {bp.brandName} ({bp.processCode})
                    </Badge>
                  ))}
                </div>
              );
            })()}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Status</label>
              <Select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as RosterEntryStatus)}
                className="w-full"
              >
                <option value="WORKING">WORKING</option>
                <option value="WEEKLY_OFF">WEEKLY_OFF</option>
                <option value="PUBLIC_HOLIDAY">PUBLIC_HOLIDAY</option>
                <option value="PLANNED_LEAVE">PLANNED_LEAVE</option>
                <option value="COMP_OFF">COMP_OFF</option>
                <option value="UNASSIGNED_GAP">UNASSIGNED_GAP</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Notes</label>
              <Input
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Reason for manual adjustment"
              />
            </div>

            {editingEntry.status === "WORKING" && editStatus !== "WORKING" && (
              <div className="rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-2.5 text-xs text-amber-800 dark:text-amber-200">
                Changing a WORKING shift to {editStatus} will immediately re-validate brand coverage and flag any new staffing shortages.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditingEntry(null)}>
                Cancel
              </Button>
              <Button onClick={saveManualEdit} disabled={busy}>
                {busy ? "Validating..." : "Save & Re-validate"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
