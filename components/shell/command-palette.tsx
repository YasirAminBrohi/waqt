"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Calendar,
  CheckSquare,
  FolderKanban,
  GraduationCap,
  FileText,
  Wallet,
  Sparkles,
  Sun,
  Compass,
  BookOpen,
  HeartPulse,
  Users,
  Target,
  Mail,
  Settings,
  ArrowRight,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";

const NAV_COMMANDS = [
  { label: "Dashboard", href: "/", icon: Compass },
  { label: "My Day", href: "/my-day", icon: Sun },
  { label: "Calendar", href: "/calendar", icon: Calendar },
  { label: "Tasks", href: "/tasks", icon: CheckSquare },
  { label: "Projects", href: "/projects", icon: FolderKanban },
  { label: "Study & Academics", href: "/study", icon: GraduationCap },
  { label: "Notes & Knowledge", href: "/notes", icon: FileText },
  { label: "Meetings", href: "/meetings", icon: Users },
  { label: "Goals & Habits", href: "/goals", icon: Target },
  { label: "Finance (PKR)", href: "/finance", icon: Wallet },
  { label: "Health & Wellness", href: "/health", icon: HeartPulse },
  { label: "Reading Library", href: "/reading", icon: BookOpen },
  { label: "Travel Planner", href: "/travel", icon: Compass },
  { label: "Smart Gmail", href: "/email", icon: Mail },
  { label: "WAQT AI Assistant", href: "/ai", icon: Sparkles },
  { label: "Settings", href: "/settings", icon: Settings },
];

interface SearchResult {
  type: string;
  id: string;
  title: string;
  href: string;
}

export function CommandPalette({
  open,
  onOpenChange,
  onOpenQuickCapture,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenQuickCapture: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchResult[]>([]);
  const [searching, setSearching] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    const q = query.trim();
    if (!q) {
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setResults(data.results ?? []);
        }
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  const filteredNav = NAV_COMMANDS.filter((n) =>
    n.label.toLowerCase().includes(query.toLowerCase())
  );

  function go(href: string) {
    onOpenChange(false);
    setQuery("");
    router.push(href);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 max-w-xl overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              const next = e.target.value;
              setQuery(next);
              if (!next.trim()) setResults([]);
            }}
            placeholder="Search tasks, events, courses, notes, finances — or jump to module..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-3">
          <div>
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onOpenQuickCapture();
              }}
              className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[var(--accent)] bg-[var(--accent-soft)] hover:opacity-90 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5" />
                Quick Capture (Form or Natural Language AI)
              </span>
              <span className="text-[11px] opacity-80">Create</span>
            </button>
          </div>

          {query.trim() && (
            <div>
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {searching ? "Searching..." : `Records (${results.length})`}
              </p>
              {results.map((r) => (
                <button
                  key={`${r.type}-${r.id}`}
                  type="button"
                  onClick={() => go(r.href)}
                  className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {r.title}
                  </span>
                  <span className="ml-2 shrink-0 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                    {r.type}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div>
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Navigation
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              {filteredNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => go(item.href)}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </span>
                    <ArrowRight className="h-3 w-3 opacity-50" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
