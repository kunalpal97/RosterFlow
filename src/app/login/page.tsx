"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { CalendarCheck2, ShieldCheck, UserCheck, Users, AlertCircle, Eye, EyeOff, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const DEMO_ACCOUNTS = [
  {
    role: "Ops Manager",
    email: "ops@shiftcraft.io",
    description: "Full access: manage all pods, brands, rules, generate/publish rosters & view audit logs",
    icon: ShieldCheck,
    badge: "bg-indigo-500/20 text-indigo-200 border border-indigo-400/30",
  },
  {
    role: "Pod Lead",
    email: "podlead@shiftcraft.io",
    description: "Manage Pod Alpha, approve pod leaves & review pod schedules",
    icon: Users,
    badge: "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30",
  },
  {
    role: "Employee",
    email: "employee@shiftcraft.io",
    description: "View personal schedule, weekly offs & submit leave requests",
    icon: UserCheck,
    badge: "bg-amber-500/20 text-amber-200 border border-amber-400/30",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("ops@shiftcraft.io");
  const [password, setPassword] = useState("password123");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(targetEmail: string, targetPassword: string) {
    setError("");
    setLoading(true);
    try {
      const res = await signIn("credentials", {
        email: targetEmail,
        password: targetPassword,
        redirect: false,
      });

      if (res?.error) {
        setError("Invalid email or password.");
      } else {
        router.push("/");
        router.refresh();
      }
    } catch {
      setError("Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-indigo-50/40 to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex items-center justify-center p-4 transition-colors">
      <div className="max-w-4xl w-full grid md:grid-cols-2 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
        {/* Left: Standard Credentials Login */}
        <div className="p-8 sm:p-10 flex flex-col justify-center">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-sm">
                <CalendarCheck2 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900 dark:text-white leading-none">ShiftCraft</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Smart Roster & Pod Operations</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline">v1.0</Badge>
            </div>
          </div>

          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white mb-1">Welcome back</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
            Sign in with your workspace credentials to manage rosters.
          </p>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 p-3 text-sm text-red-700 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLogin(email, password);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                Work Email
              </label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@shiftcraft.io"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" size="lg" disabled={loading} className="w-full">
              {loading ? "Signing in..." : "Sign In"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            New to ShiftCraft?{" "}
            <Link href="/signup" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
              Create an account
            </Link>
          </p>
        </div>

        {/* Right: Quick Demo Role Switcher */}
        <div className="bg-slate-900 dark:bg-slate-950 text-white p-8 sm:p-10 flex flex-col justify-center border-t md:border-t-0 md:border-l border-slate-800">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300 mb-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Quick Demo Access
          </div>
          <p className="text-xs text-slate-300 mb-5 leading-relaxed">
            One-click sign-in to test RBAC permissions & audit logging across roles (password:{" "}
            <code className="text-indigo-200 bg-slate-800 px-1.5 py-0.5 rounded">password123</code>).
          </p>

          <div className="space-y-3">
            {DEMO_ACCOUNTS.map((acc) => {
              const Icon = acc.icon;
              return (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleLogin(acc.email, "password123")}
                  className="w-full text-left rounded-xl border border-slate-700/80 bg-slate-800/60 hover:bg-slate-800 hover:border-indigo-400/70 p-3.5 transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="flex items-center gap-2 font-semibold text-sm group-hover:text-indigo-300 transition">
                      <Icon className="h-4 w-4 text-indigo-400" />
                      {acc.role}
                    </span>
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${acc.badge}`}>
                      {acc.email}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{acc.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
