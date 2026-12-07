"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { Shield, Settings as SettingsIcon } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { UserRole } from "@/types";

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  employee?: { name: string; pod: { name: string } } | null;
}

export function AdminPanel({ mode }: { mode: "users" | "settings" }) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [orgName, setOrgName] = useState("RosterFlow Operations");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [maxHours, setMaxHours] = useState(48);
  const [shiftHours, setShiftHours] = useState(8);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (mode === "users") {
        const res = await fetch("/api/users");
        const data = await res.json();
        setUsers(data.users ?? []);
      } else {
        const res = await fetch("/api/settings");
        const data = await res.json();
        if (data.settings) {
          setOrgName(data.settings.organizationName);
          setTimezone(data.settings.timezone);
          setMaxHours(data.settings.defaultMaxHoursPerWk);
          setShiftHours(data.settings.standardShiftHours);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    let active = true;
    const url = mode === "users" ? "/api/users" : "/api/settings";
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (mode === "users") {
          setUsers(data.users ?? []);
        } else if (data.settings) {
          setOrgName(data.settings.organizationName);
          setTimezone(data.settings.timezone);
          setMaxHours(data.settings.defaultMaxHoursPerWk);
          setShiftHours(data.settings.standardShiftHours);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  async function updateUser(id: string, patch: { role?: UserRole; isActive?: boolean }) {
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (!res.ok) {
      toast.error("Failed to update user");
      return;
    }
    toast.success("User updated & logged");
    await loadData();
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationName: orgName,
        timezone,
        defaultMaxHoursPerWk: Number(maxHours),
        standardShiftHours: Number(shiftHours),
      }),
    });
    if (!res.ok) {
      toast.error("Failed to save settings");
      return;
    }
    toast.success("Organization settings saved");
  }

  if (loading) {
    return <Card className="p-8 text-center text-sm text-slate-500">Loading...</Card>;
  }

  if (mode === "users") {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="py-3 px-4 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Shield className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            User Management ({users.length})
          </CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Linked Employee</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900 dark:text-white">{u.name}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {u.employee ? `${u.employee.name} (${u.employee.pod.name})` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Select
                      value={u.role}
                      onChange={(e) => updateUser(u.id, { role: e.target.value as UserRole })}
                    >
                      <option value="OPS_MANAGER">OPS_MANAGER</option>
                      <option value="POD_LEAD">POD_LEAD</option>
                      <option value="EMPLOYEE">EMPLOYEE</option>
                    </Select>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={u.isActive ? "success" : "destructive"}>
                      {u.isActive ? "Active" : "Disabled"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                    >
                      {u.isActive ? "Disable" : "Enable"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    );
  }

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <SettingsIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          Organization & Scheduling Settings
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={saveSettings} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Organization Name
            </label>
            <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Organization Timezone
            </label>
            <Select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full">
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Default Max Hours / Week
              </label>
              <Input type="number" min={8} max={84} value={maxHours} onChange={(e) => setMaxHours(Number(e.target.value))} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Standard Shift Hours / Day
              </label>
              <Input type="number" min={4} max={16} value={shiftHours} onChange={(e) => setShiftHours(Number(e.target.value))} />
            </div>
          </div>
          <Button type="submit">Save Settings</Button>
        </form>
      </CardContent>
    </Card>
  );
}
