"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { toast } from "sonner";
import { Search, ShieldAlert, CheckCircle2, Lightbulb, RotateCcw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { MonthPicker } from "@/components/ui/date-picker";
import { Skeleton } from "@/components/ui/skeleton";
import type { SessionUser } from "@/types";

interface ConflictRecord {
  id: string;
  date: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  type: string;
  requiredStaff: number;
  availableStaff: number;
  shortage: number;
  message: string;
  suggestedResolution: string | null;
  isResolved: boolean;
  resolutionNotes: string | null;
  brand: { id: string; code: string; name: string };
  process: { id: string; code: string; name: string };
  employee: { id: string; name: string } | null;
  resolvedBy: { id: string; name: string } | null;
}

export function ConflictCenter({ user }: { user: SessionUser }) {
  const [month, setMonth] = useState("2026-12");
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("OPEN");
  const [brandFilter, setBrandFilter] = useState("ALL");

  const loadConflicts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/conflicts?month=${month}`);
      const data = await res.json();
      setConflicts(data.conflicts ?? []);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    let active = true;
    fetch(`/api/conflicts?month=${month}`)
      .then((r) => r.json())
      .then((data) => {
        if (active) setConflicts(data.conflicts ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month]);

  async function toggleResolve(conflict: ConflictRecord, isResolved: boolean) {
    const notes = isResolved
      ? window.prompt("Resolution notes (optional):", "Assigned backup cover") ?? undefined
      : undefined;

    const res = await fetch("/api/conflicts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: conflict.id, isResolved, resolutionNotes: notes }),
    });
    if (!res.ok) {
      const j = await res.json();
      toast.error(j.error || "Failed to update conflict");
      return;
    }
    toast.success(isResolved ? "Conflict marked resolved" : "Conflict reopened");
    await loadConflicts();
  }

  const uniqueBrands = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of conflicts) map.set(c.brand.code, c.brand.name);
    return Array.from(map.entries());
  }, [conflicts]);

  const filtered = useMemo(() => {
    return conflicts.filter((c) => {
      if (severityFilter !== "ALL" && c.severity !== severityFilter) return false;
      if (statusFilter === "OPEN" && c.isResolved) return false;
      if (statusFilter === "RESOLVED" && !c.isResolved) return false;
      if (brandFilter !== "ALL" && c.brand.code !== brandFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${c.message} ${c.brand.name} ${c.brand.code} ${c.process.code} ${c.employee?.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [conflicts, severityFilter, statusFilter, brandFilter, search]);

  const canResolve = user.role === "OPS_MANAGER" || user.role === "POD_LEAD";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Conflict Center</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inspect staffing shortages, validated backups, and resolution history.
          </p>
        </div>
        <MonthPicker value={month} onChange={setMonth} />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-3.5 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search brand, employee, or message..."
              className="pl-8"
            />
          </div>
          <Select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="WARNING">Warning</option>
            <option value="INFO">Info</option>
          </Select>
          <Select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)}>
            <option value="ALL">All Brands</option>
            {uniqueBrands.map(([code, name]) => (
              <option key={code} value={code}>{name} ({code})</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="OPEN">Open Only</option>
            <option value="RESOLVED">Resolved Only</option>
            <option value="ALL">All Statuses</option>
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <CheckCircle2 className="h-7 w-7 text-emerald-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">No matching conflicts</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Adjust filters or generate a roster for {month}.
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((c) => (
            <Card key={c.id} className="p-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={c.severity === "CRITICAL" ? "destructive" : c.severity === "WARNING" ? "warning" : "default"}>
                      <ShieldAlert className="h-3 w-3" /> {c.severity}
                    </Badge>
                    <Badge variant="secondary" className="font-mono">{c.date}</Badge>
                    <Badge variant="default">{c.brand.code}:{c.process.code}</Badge>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Req: {c.requiredStaff} • Avail: {c.availableStaff} • Shortage: {c.shortage}
                    </span>
                    {c.isResolved && <Badge variant="success">RESOLVED</Badge>}
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{c.message}</p>
                  {c.suggestedResolution && (
                    <p className="text-xs text-slate-600 dark:text-amber-200 flex items-center gap-1.5 bg-amber-50/70 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20 rounded-md px-2.5 py-1.5">
                      <Lightbulb className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span>{c.suggestedResolution}</span>
                    </p>
                  )}
                  {c.isResolved && c.resolutionNotes && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      Resolved by {c.resolvedBy?.name ?? "Manager"}: {c.resolutionNotes}
                    </p>
                  )}
                </div>

                {canResolve && (
                  <div className="shrink-0">
                    {!c.isResolved ? (
                      <Button size="sm" variant="outline" onClick={() => toggleResolve(c, true)}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Mark Resolved
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => toggleResolve(c, false)}>
                        <RotateCcw className="h-3.5 w-3.5" /> Reopen
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
