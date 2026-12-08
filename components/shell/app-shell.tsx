"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  Sun,
  Calendar,
  CheckSquare,
  FolderKanban,
  GraduationCap,
  FileText,
  Users,
  Target,
  Wallet,
  HeartPulse,
  BookOpen,
  Plane,
  Mail,
  Sparkles,
  History,
  Settings,
  Search,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  Moon,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/providers/theme-provider";
import { PoweredByZavni, WaqtLogo } from "@/components/brand/brand-mark";
import { CommandPalette } from "./command-palette";
import { QuickCaptureModal } from "./quick-capture";
import { NotificationBell } from "./notification-bell";

const NAV_GROUPS = [
  {
    label: "Core",
    items: [
      { label: "Dashboard", href: "/", icon: LayoutDashboard },
      { label: "My Day", href: "/my-day", icon: Sun },
      { label: "Calendar", href: "/calendar", icon: Calendar },
      { label: "Tasks", href: "/tasks", icon: CheckSquare },
    ],
  },
  {
    label: "Work & Study",
    items: [
      { label: "Projects", href: "/projects", icon: FolderKanban },
      { label: "Study", href: "/study", icon: GraduationCap },
      { label: "Notes", href: "/notes", icon: FileText },
      { label: "Meetings", href: "/meetings", icon: Users },
    ],
  },
  {
    label: "Personal",
    items: [
      { label: "Goals & Habits", href: "/goals", icon: Target },
      { label: "Finance", href: "/finance", icon: Wallet },
      { label: "Health", href: "/health", icon: HeartPulse },
      { label: "Reading", href: "/reading", icon: BookOpen },
      { label: "Travel", href: "/travel", icon: Plane },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { label: "Email", href: "/email", icon: Mail },
      { label: "WAQT AI", href: "/ai", icon: Sparkles },
      { label: "Timeline", href: "/timeline", icon: History },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

export function AppShell({
  user,
  children,
}: {
  user: { name?: string | null; email?: string | null };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const [captureOpen, setCaptureOpen] = React.useState(false);

  return (
    <div className="h-dvh overflow-hidden flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Persistent Collapsible Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-full shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all duration-200 lg:static",
          collapsed ? "lg:w-16" : "lg:w-60",
          mobileOpen ? "w-64 translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="shrink-0 flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
          <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
            <WaqtLogo size={32} priority />
            {!collapsed && (
              <div className="leading-none">
                <span className="text-sm font-semibold tracking-tight">WAQT</span>
                <p className="text-[10px] text-[var(--text-muted)]">Personal OS</p>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Toggle sidebar"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-md p-1.5 text-[var(--text-muted)]"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 py-3 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
                        collapsed && "justify-center px-0"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-[var(--border-subtle)] p-2.5">
          <div
            className={cn(
              "flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-2",
              collapsed && "justify-center px-0"
            )}
          >
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                  {user.name || "WAQT User"}
                </p>
                <p className="truncate text-[10px] text-[var(--text-muted)]">
                  {user.email}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/auth/signin" })}
              title="Sign out"
              className="rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
          {!collapsed && (
            <div className="mt-2 flex justify-center">
              <PoweredByZavni compact />
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="shrink-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 lg:px-6 backdrop-blur-xs">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </Button>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors w-48 sm:w-72 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="truncate flex-1 text-left">Search or command...</span>
              <kbd className="hidden sm:inline rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-mono">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button size="sm" onClick={() => setCaptureOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Quick Add</span>
            </Button>

            <NotificationBell />

            <Button
              variant="ghost"
              size="icon"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              aria-label="Toggle theme"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <main className="p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      <CommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        onOpenQuickCapture={() => setCaptureOpen(true)}
      />
      <QuickCaptureModal open={captureOpen} onOpenChange={setCaptureOpen} />
    </div>
  );
}
