"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Plus, Trash2, CheckCircle2, XCircle, Building2, Users, Layers, CalendarOff, CalendarDays, Link2, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import type { SessionUser } from "@/types";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface Pod { id: string; name: string; description?: string; employees: { id: string; name: string; isPodLead: boolean }[]; }
interface Process { id: string; code: string; name: string; }
interface Brand {
  id: string; code: string; name: string;
  rules: { id: string; processId: string; operatingMode: string; minStaffPerDay: number; process: Process }[];
  assignments: { id: string; employee: { id: string; name: string }; process: Process }[];
}
interface Employee {
  id: string; name: string; email: string; podId: string; isPodLead: boolean;
  defaultWeeklyOffDay: number; preferredWeeklyOffDay: number | null; isActive: boolean;
  pod: { id: string; name: string };
  assignments: { id: string; brand: { id: string; code: string; name: string }; process: { id: string; code: string; name: string } }[];
}
interface Holiday { id: string; date: string; name: string; isNational: boolean; }
interface Leave {
  id: string; employeeId: string; date: string; type: string; status: string; reason?: string;
  employee: { id: string; name: string; podId: string; pod: { name: string } };
}

export function ManagementHub({
  user,
  activeSection,
  onDataChanged,
}: {
  user: SessionUser;
  activeSection?: "employees" | "pods" | "leaves" | "brands" | "processes" | "rules" | "holidays";
  onDataChanged?: () => void;
}) {
  const mappedSection =
    activeSection === "rules" || activeSection === "processes"
      ? "brands"
      : activeSection;
  const [subTab, setSubTab] = useState<"employees" | "brands" | "pods" | "assignments" | "leaves" | "holidays">(
    mappedSection ?? (user.role === "EMPLOYEE" ? "leaves" : "employees")
  );

  const [pods, setPods] = useState<Pod[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [search, setSearch] = useState("");

  // Form states
  const [empForm, setEmpForm] = useState({ name: "", email: "", podId: "", isPodLead: false, defaultWeeklyOffDay: 0 });
  const [brandForm, setBrandForm] = useState({ name: "", code: "" });
  const [ruleForm, setRuleForm] = useState({ brandId: "", processId: "", operatingMode: "ALL_365", minStaffPerDay: 1 });
  const [podForm, setPodForm] = useState({ name: "", description: "" });
  const [assignForm, setAssignForm] = useState({ employeeId: "", brandId: "", processId: "" });
  const [holidayForm, setHolidayForm] = useState({ date: "2026-12-26", name: "" });
  const [leaveForm, setLeaveForm] = useState({ employeeId: user.employeeId ?? "", date: "2026-12-15", type: "PLANNED_LEAVE", reason: "" });

  const notify = (msg: string, isError = false) => {
    if (isError) toast.error(msg);
    else toast.success(msg);
  };

  const loadAll = useCallback(async () => {
    const [pRes, bRes, prRes, eRes, hRes, lRes] = await Promise.all([
      fetch("/api/pods").then((r) => r.json()),
      fetch("/api/brands").then((r) => r.json()),
      fetch("/api/processes").then((r) => r.json()),
      fetch("/api/employees").then((r) => r.json()),
      fetch("/api/holidays").then((r) => r.json()),
      fetch("/api/leaves").then((r) => r.json()),
    ]);
    setPods(pRes.pods ?? []);
    setBrands(bRes.brands ?? []);
    setProcesses(prRes.processes ?? []);
    setEmployees(eRes.employees ?? []);
    setHolidays(hRes.holidays ?? []);
    setLeaves(lRes.leaves ?? []);

    if (pRes.pods?.[0]) setEmpForm((f) => ({ ...f, podId: f.podId || pRes.pods[0].id }));
    if (bRes.brands?.[0]) {
      setRuleForm((f) => ({ ...f, brandId: f.brandId || bRes.brands[0].id }));
      setAssignForm((f) => ({ ...f, brandId: f.brandId || bRes.brands[0].id }));
    }
    if (prRes.processes?.[0]) {
      setRuleForm((f) => ({ ...f, processId: f.processId || prRes.processes[0].id }));
      setAssignForm((f) => ({ ...f, processId: f.processId || prRes.processes[0].id }));
    }
    if (eRes.employees?.[0]) {
      setAssignForm((f) => ({ ...f, employeeId: f.employeeId || eRes.employees[0].id }));
      if (!user.employeeId) setLeaveForm((f) => ({ ...f, employeeId: eRes.employees[0].id }));
    }
  }, [user.employeeId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/pods").then((r) => r.json()),
      fetch("/api/brands").then((r) => r.json()),
      fetch("/api/processes").then((r) => r.json()),
      fetch("/api/employees").then((r) => r.json()),
      fetch("/api/holidays").then((r) => r.json()),
      fetch("/api/leaves").then((r) => r.json()),
    ]).then(([pRes, bRes, prRes, eRes, hRes, lRes]) => {
      if (!active) return;
      setPods(pRes.pods ?? []);
      setBrands(bRes.brands ?? []);
      setProcesses(prRes.processes ?? []);
      setEmployees(eRes.employees ?? []);
      setHolidays(hRes.holidays ?? []);
      setLeaves(lRes.leaves ?? []);

      if (pRes.pods?.[0]) setEmpForm((f) => ({ ...f, podId: f.podId || pRes.pods[0].id }));
      if (bRes.brands?.[0]) {
        setRuleForm((f) => ({ ...f, brandId: f.brandId || bRes.brands[0].id }));
        setAssignForm((f) => ({ ...f, brandId: f.brandId || bRes.brands[0].id }));
      }
      if (prRes.processes?.[0]) {
        setRuleForm((f) => ({ ...f, processId: f.processId || prRes.processes[0].id }));
        setAssignForm((f) => ({ ...f, processId: f.processId || prRes.processes[0].id }));
      }
      if (eRes.employees?.[0]) {
        setAssignForm((f) => ({ ...f, employeeId: f.employeeId || eRes.employees[0].id }));
        if (!user.employeeId) setLeaveForm((f) => ({ ...f, employeeId: eRes.employees[0].id }));
      }
    });
    return () => {
      active = false;
    };
  }, [user.employeeId]);

  const isOps = user.role === "OPS_MANAGER";
  const isLead = user.role === "POD_LEAD";

  async function postJson(url: string, data: unknown, msg: string) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error?.message || json.error || "Action failed", true);
      return;
    }
    notify(msg);
    await loadAll();
    onDataChanged?.();
  }

  async function deleteItem(url: string, msg: string) {
    const res = await fetch(url, { method: "DELETE" });
    if (!res.ok) {
      const j = await res.json();
      notify(j.error || "Delete failed", true);
      return;
    }
    notify(msg);
    await loadAll();
    onDataChanged?.();
  }

  async function reviewLeave(id: string, status: "APPROVED" | "REJECTED") {
    const res = await fetch("/api/leaves", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const j = await res.json();
    if (!res.ok) {
      notify(j.error || "Failed to update leave", true);
      return;
    }
    notify(
      status === "APPROVED" && j.newConflictsCount > 0
        ? `Leave approved! Roster re-validated (${j.newConflictsCount} conflicts detected).`
        : `Leave ${status.toLowerCase()}.`
    );
    await loadAll();
    onDataChanged?.();
  }

  const tabs = [
    { id: "employees", label: `Employees (${employees.length})`, icon: Users, hide: user.role === "EMPLOYEE" },
    { id: "brands", label: `Brands & Rules (${brands.length})`, icon: Building2, hide: user.role === "EMPLOYEE" },
    { id: "pods", label: `Pods (${pods.length})`, icon: Layers, hide: user.role === "EMPLOYEE" },
    { id: "assignments", label: "Assignments", icon: Link2, hide: user.role === "EMPLOYEE" },
    { id: "leaves", label: `Leaves & Comp-Offs (${leaves.length})`, icon: CalendarOff, hide: false },
    { id: "holidays", label: `Holidays (${holidays.length})`, icon: CalendarDays, hide: user.role === "EMPLOYEE" },
  ] as const;

  const q = search.toLowerCase().trim();
  const filteredEmployees = q
    ? employees.filter((e) => e.name.toLowerCase().includes(q) || e.pod.name.toLowerCase().includes(q))
    : employees;
  const filteredBrands = q
    ? brands.filter((b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q))
    : brands;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {tabs.filter((t) => !t.hide).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <Button
                key={t.id}
                variant={active ? "default" : "outline"}
                size="sm"
                onClick={() => setSubTab(t.id)}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </Button>
            );
          })}
        </div>

        {(subTab === "employees" || subTab === "brands") && (
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${subTab}...`}
              className="pl-8 w-52"
            />
          </div>
        )}
      </div>

      {/* EMPLOYEES */}
      {subTab === "employees" && (
        <div className="space-y-4">
          {(isOps || isLead) && (
            <Card className="p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  postJson("/api/employees", empForm, "Employee added!");
                  setEmpForm((f) => ({ ...f, name: "", email: "" }));
                }}
                className="grid grid-cols-1 md:grid-cols-6 gap-3 items-center"
              >
                <Input required placeholder="Full Name" value={empForm.name} onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })} />
                <Input required type="email" placeholder="Email" value={empForm.email} onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })} />
                <Select value={empForm.podId} onChange={(e) => setEmpForm({ ...empForm, podId: e.target.value })}>
                  {pods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
                <Select value={empForm.defaultWeeklyOffDay} onChange={(e) => setEmpForm({ ...empForm, defaultWeeklyOffDay: Number(e.target.value) })}>
                  {WEEKDAYS.map((d, idx) => <option key={d} value={idx}>Off: {d}</option>)}
                </Select>
                <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 px-2">
                  <input type="checkbox" checked={empForm.isPodLead} onChange={(e) => setEmpForm({ ...empForm, isPodLead: e.target.checked })} />
                  Pod Lead
                </label>
                <Button type="submit">
                  <Plus className="h-4 w-4" /> Add Employee
                </Button>
              </form>
            </Card>
          )}

          <Card className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Pod</th>
                  <th className="px-4 py-3">Default Off</th>
                  <th className="px-4 py-3">Assigned Brands & Processes</th>
                  {isOps && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        {emp.name}
                        {emp.isPodLead && <Badge variant="success">Pod Lead</Badge>}
                      </div>
                      <div className="text-xs text-slate-500">{emp.email}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{emp.pod.name}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{WEEKDAYS[emp.defaultWeeklyOffDay]}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {emp.assignments.length === 0 ? (
                          <span className="text-xs text-slate-400">No assignments</span>
                        ) : (
                          emp.assignments.map((a) => (
                            <Badge key={a.id} variant="secondary">
                              {a.brand.code}:{a.process.code}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    {isOps && (
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="icon" onClick={() => deleteItem(`/api/employees?id=${emp.id}`, "Employee removed")} className="text-red-500 hover:text-red-700">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* BRANDS & RULES */}
      {subTab === "brands" && (
        <div className="space-y-4">
          {isOps && (
            <div className="grid md:grid-cols-2 gap-4">
              <Card className="p-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    postJson("/api/brands", brandForm, "Brand created!");
                    setBrandForm({ name: "", code: "" });
                  }}
                  className="flex flex-wrap gap-2 items-center"
                >
                  <Input required placeholder="Brand Name" value={brandForm.name} onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })} className="flex-1" />
                  <Input required placeholder="Code (AURA)" maxLength={6} value={brandForm.code} onChange={(e) => setBrandForm({ ...brandForm, code: e.target.value.toUpperCase() })} className="w-28" />
                  <Button type="submit">Add Brand</Button>
                </form>
              </Card>

              <Card className="p-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    postJson("/api/rules", ruleForm, "Working-day rule saved!");
                  }}
                  className="flex flex-wrap gap-2 items-center"
                >
                  <Select value={ruleForm.brandId} onChange={(e) => setRuleForm({ ...ruleForm, brandId: e.target.value })}>
                    {brands.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
                  </Select>
                  <Select value={ruleForm.processId} onChange={(e) => setRuleForm({ ...ruleForm, processId: e.target.value })}>
                    {processes.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
                  </Select>
                  <Select value={ruleForm.operatingMode} onChange={(e) => setRuleForm({ ...ruleForm, operatingMode: e.target.value })}>
                    <option value="ALL_365">365 Days</option>
                    <option value="DAILY_EXCEPT_HOLIDAYS">Daily (Excl. Holidays)</option>
                    <option value="NO_SUNDAYS_OR_HOLIDAYS">Mon-Sat (Excl. Holidays)</option>
                  </Select>
                  <Input type="number" min={1} max={20} value={ruleForm.minStaffPerDay} onChange={(e) => setRuleForm({ ...ruleForm, minStaffPerDay: Number(e.target.value) })} className="w-16" title="Min staff/day" />
                  <Button type="submit" variant="success">Set Rule</Button>
                </form>
              </Card>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            {filteredBrands.map((b) => (
              <Card key={b.id} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{b.name}</span>
                    <Badge variant="secondary" className="font-mono">{b.code}</Badge>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{new Set(b.assignments.map((a) => a.employee.id)).size} employee(s)</span>
                </div>
                <div className="space-y-1.5">
                  {b.rules.map((r) => (
                    <div key={r.id} className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 px-3 py-1.5 rounded-lg">
                      <span className="font-medium text-slate-700 dark:text-slate-200">{r.process.code} — {r.operatingMode.replaceAll("_", " ")}</span>
                      <Badge variant="default">Min {r.minStaffPerDay}/day</Badge>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* PODS */}
      {subTab === "pods" && (
        <div className="space-y-4">
          {isOps && (
            <Card className="p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  postJson("/api/pods", podForm, "Pod created!");
                  setPodForm({ name: "", description: "" });
                }}
                className="flex flex-wrap gap-3"
              >
                <Input required placeholder="Pod Name" value={podForm.name} onChange={(e) => setPodForm({ ...podForm, name: e.target.value })} className="w-48" />
                <Input placeholder="Description" value={podForm.description} onChange={(e) => setPodForm({ ...podForm, description: e.target.value })} className="flex-1" />
                <Button type="submit">Add Pod</Button>
              </form>
            </Card>
          )}
          <div className="grid md:grid-cols-2 gap-4">
            {pods.map((p) => (
              <Card key={p.id} className="p-4">
                <h4 className="font-semibold text-slate-900 dark:text-white">{p.name}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">{p.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  {p.employees.map((e) => (
                    <Badge key={e.id} variant={e.isPodLead ? "success" : "secondary"}>
                      {e.name}{e.isPodLead ? " (Lead)" : ""}
                    </Badge>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ASSIGNMENTS */}
      {subTab === "assignments" && (
        <div className="space-y-4">
          {(isOps || isLead) && (
            <Card className="p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  postJson("/api/assignments", assignForm, "Assignment added!");
                }}
                className="flex flex-wrap gap-3 items-center"
              >
                <Select value={assignForm.employeeId} onChange={(e) => setAssignForm({ ...assignForm, employeeId: e.target.value })}>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.pod.name})</option>)}
                </Select>
                <Select value={assignForm.brandId} onChange={(e) => setAssignForm({ ...assignForm, brandId: e.target.value })}>
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                </Select>
                <Select value={assignForm.processId} onChange={(e) => setAssignForm({ ...assignForm, processId: e.target.value })}>
                  {processes.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
                </Select>
                <Button type="submit">Assign Employee</Button>
              </form>
            </Card>
          )}
          <Card className="p-4 grid md:grid-cols-3 gap-3">
            {employees.map((emp) => (
              <div key={emp.id} className="border border-slate-100 dark:border-slate-800 rounded-lg p-3 space-y-1.5 bg-slate-50/40 dark:bg-slate-800/40">
                <div className="font-medium text-sm text-slate-900 dark:text-white">{emp.name}</div>
                <div className="flex flex-wrap gap-1.5">
                  {emp.assignments.map((a) => (
                    <Badge key={a.id} variant="default">
                      {a.brand.code}:{a.process.code}
                      {(isOps || isLead) && (
                        <button onClick={() => deleteItem(`/api/assignments?id=${a.id}`, "Assignment removed")} className="ml-1 text-indigo-500 hover:text-red-600 cursor-pointer">×</button>
                      )}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}

      {/* LEAVES & COMP-OFFS */}
      {subTab === "leaves" && (
        <div className="space-y-4">
          <Card className="p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                postJson("/api/leaves", leaveForm, "Leave request submitted!");
              }}
              className="flex flex-wrap gap-3 items-center"
            >
              {user.role !== "EMPLOYEE" && (
                <Select value={leaveForm.employeeId} onChange={(e) => setLeaveForm({ ...leaveForm, employeeId: e.target.value })}>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </Select>
              )}
              <DatePicker value={leaveForm.date} onChange={(val) => setLeaveForm({ ...leaveForm, date: val })} />
              <Select value={leaveForm.type} onChange={(e) => setLeaveForm({ ...leaveForm, type: e.target.value })}>
                <option value="PLANNED_LEAVE">Planned Leave</option>
                <option value="COMP_OFF">Comp-Off</option>
                <option value="UNPLANNED_ABSENCE">Unplanned Absence</option>
              </Select>
              <Input placeholder="Reason" value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} className="flex-1" />
              <Button type="submit">Submit Leave</Button>
            </form>
          </Card>

          <Card className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  {(isOps || isLead) && <th className="px-4 py-3 text-right">Review</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {leaves.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{l.employee.name} <span className="text-xs text-slate-400">({l.employee.pod.name})</span></td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">{l.date}</td>
                    <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">{l.type.replace("_", " ")}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{l.reason || "—"}</td>
                    <td className="px-4 py-3">
                      <Badge variant={l.status === "APPROVED" ? "success" : l.status === "REJECTED" ? "destructive" : "warning"}>
                        {l.status}
                      </Badge>
                    </td>
                    {(isOps || isLead) && (
                      <td className="px-4 py-3 text-right space-x-1">
                        {l.status === "PENDING" && (
                          <>
                            <Button variant="ghost" size="icon" onClick={() => reviewLeave(l.id, "APPROVED")} className="text-emerald-600 hover:text-emerald-800" title="Approve & Re-validate Roster">
                              <CheckCircle2 className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => reviewLeave(l.id, "REJECTED")} className="text-red-600 hover:text-red-800" title="Reject">
                              <XCircle className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* HOLIDAYS */}
      {subTab === "holidays" && (
        <div className="space-y-4">
          {isOps && (
            <Card className="p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  postJson("/api/holidays", { ...holidayForm, isNational: true }, "Public holiday added!");
                  setHolidayForm({ date: "2026-12-26", name: "" });
                }}
                className="flex flex-wrap gap-3"
              >
                <DatePicker value={holidayForm.date} onChange={(val) => setHolidayForm({ ...holidayForm, date: val })} />
                <Input required placeholder="Holiday Name" value={holidayForm.name} onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })} className="flex-1" />
                <Button type="submit">Add Holiday</Button>
              </form>
            </Card>
          )}
          <Card className="divide-y divide-slate-100 dark:divide-slate-800">
            {holidays.map((h) => (
              <div key={h.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <div className="flex items-center gap-3">
                  <Badge variant="secondary" className="font-mono">{h.date}</Badge>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{h.name}</span>
                </div>
                {isOps && (
                  <Button variant="ghost" size="icon" onClick={() => deleteItem(`/api/holidays?id=${h.id}`, "Holiday deleted")} className="text-red-500 hover:text-red-700">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}
