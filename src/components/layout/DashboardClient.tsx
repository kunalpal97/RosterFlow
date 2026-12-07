"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  CalendarRange,
  ShieldAlert,
  Users,
  Layers,
  CalendarOff,
  Building2,
  Cpu,
  SlidersHorizontal,
  CalendarDays,
  History,
  UserCog,
  Settings,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Bell,
  ChevronRight,
  CalendarCheck2,
} from "lucide-react";
import { OverviewDashboard } from "@/components/dashboard/OverviewDashboard";
import { RosterWorkspace } from "@/components/roster/RosterWorkspace";
import { ConflictCenter } from "@/components/conflicts/ConflictCenter";
import { ManagementHub } from "@/components/management/ManagementHub";
import { AuditLogPanel } from "@/components/audit/AuditLogPanel";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { SessionUser } from "@/types";

type SectionId =
  | "overview"
  | "roster"
  | "conflicts"
  | "employees"
  | "pods"
  | "leaves"
  | "brands"
  | "processes"
  | "rules"
  | "holidays"
  | "audit"
  | "users"
  | "settings";

interface NavItem {
  id: SectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: SessionUser["role"][];
}

interface NavGroup {
  group: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: "MAIN",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard, roles: ["OPS_MANAGER", "POD_LEAD", "EMPLOYEE"] },
      { id: "roster", label: "Roster Management", icon: CalendarRange, roles: ["OPS_MANAGER", "POD_LEAD", "EMPLOYEE"] },
      { id: "conflicts", label: "Conflict Center", icon: ShieldAlert, roles: ["OPS_MANAGER", "POD_LEAD"] },
    ],
  },
  {
    group: "WORKFORCE",
    items: [
      { id: "employees", label: "Employees", icon: Users, roles: ["OPS_MANAGER", "POD_LEAD"] },
      { id: "pods", label: "Pods & Teams", icon: Layers, roles: ["OPS_MANAGER", "POD_LEAD"] },
      { id: "leaves", label: "Availability & Leaves", icon: CalendarOff, roles: ["OPS_MANAGER", "POD_LEAD", "EMPLOYEE"] },
    ],
  },
  {
    group: "OPERATIONS",
    items: [
      { id: "brands", label: "Brands", icon: Building2, roles: ["OPS_MANAGER", "POD_LEAD"] },
      { id: "processes", label: "Processes", icon: Cpu, roles: ["OPS_MANAGER", "POD_LEAD"] },
      { id: "rules", label: "Working Rules", icon: SlidersHorizontal, roles: ["OPS_MANAGER"] },
      { id: "holidays", label: "Holidays", icon: CalendarDays, roles: ["OPS_MANAGER", "POD_LEAD"] },
    ],
  },
  {
    group: "ADMINISTRATION",
    items: [
      { id: "audit", label: "Audit Logs", icon: History, roles: ["OPS_MANAGER", "POD_LEAD", "EMPLOYEE"] },
      { id: "users", label: "User Management", icon: UserCog, roles: ["OPS_MANAGER"] },
      { id: "settings", label: "Settings", icon: Settings, roles: ["OPS_MANAGER"] },
    ],
  },
];

export function DashboardClient({ user }: { user: SessionUser }) {
  const [activeSection, setActiveSection] = useState<SectionId>("overview");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const initials = user.name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? "")
    .join("");

  const activeMeta = NAV_GROUPS.flatMap((g) =>
    g.items.map((item) => ({ ...item, group: g.group }))
  ).find((i) => i.id === activeSection) ?? { group: "MAIN", label: "Overview" };

  function handleNavigate(section: string) {
    setActiveSection(section as SectionId);
    setMobileOpen(false);
  }

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand Header */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shrink-0">
            <CalendarCheck2 className="h-4 w-4" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="truncate">
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                RosterFlow
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Workforce Scheduling
              </div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((i) => i.roles.includes(user.role));
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.group}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.group}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition cursor-pointer ${
                        active
                          ? "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400"}`} />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom User Profile */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-bold shrink-0">
            {initials}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.name}</div>
              <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                {user.role.replace("_", " ")}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 transition-colors">
      {/* Desktop Persistent Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? "w-16" : "w-60"}`}>
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent(true)}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="hidden sm:inline font-medium">RosterFlow</span>
              <ChevronRight className="hidden sm:inline h-3.5 w-3.5" />
              <span className="hidden md:inline uppercase text-[10px] font-semibold tracking-wider">
                {activeMeta.group}
              </span>
              <ChevronRight className="hidden md:inline h-3.5 w-3.5" />
              <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                {activeMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user.role !== "EMPLOYEE" && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setActiveSection("conflicts")}
                title="View Conflict Center"
              >
                <Bell className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              </Button>
            )}
            <ThemeToggle />
            <Badge variant="outline" className="hidden sm:inline-flex">
              {user.role.replace("_", " ")}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => signOut({ callbackUrl: "/login" })}
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
          {activeSection === "overview" && <OverviewDashboard onNavigate={handleNavigate} />}
          {activeSection === "roster" && <RosterWorkspace user={user} />}
          {activeSection === "conflicts" && <ConflictCenter user={user} />}
          {(activeSection === "employees" ||
            activeSection === "pods" ||
            activeSection === "leaves" ||
            activeSection === "brands" ||
            activeSection === "processes" ||
            activeSection === "rules" ||
            activeSection === "holidays") && (
            <ManagementHub key={activeSection} user={user} activeSection={activeSection} />
          )}
          {activeSection === "audit" && <AuditLogPanel />}
          {activeSection === "users" && <AdminPanel mode="users" />}
          {activeSection === "settings" && <AdminPanel mode="settings" />}
        </main>
      </div>
    </div>
  );
}
