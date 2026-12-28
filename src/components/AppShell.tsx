"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  Dumbbell,
  HeartPulse,
  Home,
  LayoutList,
  Moon,
  Settings,
  Sparkles,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Today", icon: Home },
  { href: "/workout", label: "Workout", icon: Dumbbell },
  { href: "/routines", label: "Routines", icon: LayoutList },
  { href: "/exercises", label: "Exercises", icon: Activity },
  { href: "/sleep", label: "Sleep", icon: Moon },
  { href: "/health", label: "Health", icon: HeartPulse },
  { href: "/coach", label: "Coach", icon: Bot },
  { href: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_TABS = [
  { href: "/", label: "Today", icon: Home },
  { href: "/workout", label: "Workout", icon: Dumbbell },
  { href: "/routines", label: "Routines", icon: LayoutList },
  { href: "/health", label: "Health", icon: HeartPulse },
  { href: "/coach", label: "Coach", icon: Bot },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#090d16] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-slate-800/80 bg-[#0d1320]">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800/80">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/20">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight text-white">PulseLift</div>
            <div className="text-xs text-slate-400">Personal Fitness &amp; Health</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80">
          <Link
            href="/workout/active"
            className="flex items-center justify-center gap-2 w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 px-4 text-sm transition-colors"
          >
            <Dumbbell className="h-4 w-4" />
            <span>Start Workout</span>
          </Link>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[#0d1320]/95 backdrop-blur border-b border-slate-800">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="font-bold text-white">PulseLift</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/exercises"
            className={`p-2 rounded-lg text-xs ${isActive("/exercises") ? "bg-emerald-500/15 text-emerald-300" : "text-slate-400"}`}
            aria-label="Exercises"
          >
            <Activity className="h-4 w-4" />
          </Link>
          <Link
            href="/sleep"
            className={`p-2 rounded-lg text-xs ${isActive("/sleep") ? "bg-emerald-500/15 text-emerald-300" : "text-slate-400"}`}
            aria-label="Sleep"
          >
            <Moon className="h-4 w-4" />
          </Link>
          <Link
            href="/settings"
            className={`p-2 rounded-lg text-xs ${isActive("/settings") ? "bg-emerald-500/15 text-emerald-300" : "text-slate-400"}`}
            aria-label="Settings"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">{children}</div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 flex items-center justify-around bg-[#0d1320]/95 backdrop-blur border-t border-slate-800 py-1.5">
        {MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[11px] font-medium ${
                active ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
