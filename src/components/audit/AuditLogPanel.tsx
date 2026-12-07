"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface AuditEntry {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  summary: string;
  createdAt: string;
}

export function AuditLogPanel() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/audit-logs?limit=100")
      .then((r) => r.json())
      .then((d) => setLogs(d.logs ?? []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Card className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Loading audit trail...
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="py-3 px-4 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          Activity & Audit Trail
        </CardTitle>
        <Badge variant="secondary">{logs.length} events</Badge>
      </CardHeader>
      <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[620px] overflow-y-auto">
        {logs.map((log) => (
          <div key={log.id} className="px-4 py-3.5 flex items-start justify-between gap-4 text-sm hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge variant="default" className="font-mono">{log.action}</Badge>
                <Badge variant="outline">{log.entityType}</Badge>
              </div>
              <p className="text-slate-800 dark:text-slate-200 font-medium">{log.summary}</p>
              <p className="text-xs text-slate-400 mt-0.5">
                by {log.actorEmail} ({log.actorRole})
              </p>
            </div>
            <span className="text-xs text-slate-400 whitespace-nowrap">
              {new Date(log.createdAt).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
