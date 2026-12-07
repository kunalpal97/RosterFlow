"use client";

import { ShieldAlert, Lightbulb, CheckCircle2 } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export interface ConflictItem {
  id: string;
  date: string;
  severity: "CRITICAL" | "WARNING";
  type: string;
  message: string;
  suggestedResolution: string | null;
  brand: { id: string; code: string; name: string };
  process: { id: string; code: string; name: string };
  employee: { id: string; name: string } | null;
}

export function ConflictPanel({ conflicts }: { conflicts: ConflictItem[] }) {
  const criticals = conflicts.filter((c) => c.severity === "CRITICAL");
  const warnings = conflicts.filter((c) => c.severity === "WARNING");

  if (conflicts.length === 0) {
    return (
      <Card className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30">
        <CardContent className="p-4 flex items-center gap-3 text-emerald-900 dark:text-emerald-200 text-sm">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-medium">
            All mandatory brand coverage and scheduling constraints are satisfied with zero conflicts.
          </span>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden border-slate-200 dark:border-slate-800">
      <CardHeader className="py-3 px-4 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
          Conflict Detection & Resolution
        </CardTitle>
        <div className="flex items-center gap-2">
          <Badge variant="destructive">{criticals.length} Critical</Badge>
          <Badge variant="warning">{warnings.length} Warnings</Badge>
        </div>
      </CardHeader>
      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
        {conflicts.map((c) => (
          <div key={c.id} className="p-3.5 text-sm flex flex-col gap-1.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={c.severity === "CRITICAL" ? "destructive" : "warning"}>
                {c.severity}
              </Badge>
              <Badge variant="secondary" className="font-mono">{c.date}</Badge>
              <Badge variant="default">
                {c.brand.code}:{c.process.code}
              </Badge>
              <span className="text-xs text-slate-500 dark:text-slate-400">{c.type.replaceAll("_", " ")}</span>
            </div>
            <p className="text-slate-800 dark:text-slate-200 font-medium">{c.message}</p>
            {c.suggestedResolution && (
              <p className="text-xs text-slate-600 dark:text-amber-200/90 flex items-center gap-1.5 bg-amber-50/70 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20 rounded-md px-2.5 py-1.5">
                <Lightbulb className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span>{c.suggestedResolution}</span>
              </p>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
