"use client";

import * as React from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  GraduationCap,
  FolderKanban,
  Flame,
  Wallet,
  Sparkles,
  SlidersHorizontal,
  AlertCircle,
  Users,
  ArrowUpRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { formatDate, formatTime, getGreeting } from "@/lib/utils/date";
import { formatMoney } from "@/lib/utils/money";

interface DashboardData {
  preferences: {
    timezone: string;
    currency: string;
    dateFormat: string;
    timeFormat: string;
    dashboardLayout?: { hiddenWidgets?: string[] } | null;
  };
  todayEvents: Array<{
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    location: string | null;
    calendar: { name: string; color: string };
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    startTime: string;
    calendar: { name: string; color: string };
  }>;
  todayTasks: Array<{
    id: string;
    title: string;
    priority: string;
    status: string;
    dueDate: string | null;
    estimatedMinutes: number | null;
  }>;
  overdueTasks: Array<{
    id: string;
    title: string;
    priority: string;
    dueDate: string | null;
  }>;
  upcomingAssignments: Array<{
    id: string;
    title: string;
    dueDate: string | null;
    course: { code: string; name: string; color: string };
  }>;
  academicSummary: Array<{
    id: string;
    name: string;
    code: string;
    color: string;
    totalChapters: number;
    completedChapters: number;
    percent: number;
  }>;
  projectSummary: Array<{
    id: string;
    title: string;
    color: string;
    totalTasks: number;
    completedTasks: number;
    percent: number;
  }>;
  habits: Array<{
    id: string;
    name: string;
    currentStreak: number;
    completedToday: boolean;
  }>;
  finance: {
    currency: string;
    monthlyIncome: string;
    monthlyExpense: string;
    netBalance: string;
  };
  upcomingMeetings: Array<{
    id: string;
    title: string;
    startTime: string;
    type: string;
    location: string | null;
  }>;
  pendingAIActions: Array<{
    id: string;
    actionName: string;
    category: string;
    createdAt: string;
  }>;
}

const WIDGET_LIST = [
  { id: "briefing", label: "AI Daily Briefing" },
  { id: "timeline", label: "Today's Timeline & Events" },
  { id: "tasks", label: "Today's Tasks & Overdue" },
  { id: "academic", label: "Academic Progress & Deadlines" },
  { id: "projects", label: "Active Projects" },
  { id: "habits", label: "Daily Habits" },
  { id: "finance", label: "Monthly Finance Overview" },
  { id: "meetings", label: "Upcoming Meetings" },
];

export function DashboardClient({
  userName,
  initialData,
}: {
  userName: string;
  initialData: DashboardData;
}) {
  const [data, setData] = React.useState<DashboardData>(initialData);
  const [customizeOpen, setCustomizeOpen] = React.useState(false);
  const [briefing, setBriefing] = React.useState<string | null>(null);
  const [loadingBriefing, setLoadingBriefing] = React.useState(false);

  const hiddenSet = new Set(data.preferences.dashboardLayout?.hiddenWidgets ?? []);
  const show = (id: string) => !hiddenSet.has(id);

  async function refresh() {
    const res = await fetch("/api/dashboard");
    if (res.ok) setData(await res.json());
  }

  async function toggleTaskDone(taskId: string) {
    await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "DONE" }),
    });
    await refresh();
  }

  async function toggleHabit(habitId: string) {
    await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "toggle_habit", habitId }),
    });
    await refresh();
  }

  async function toggleWidget(widgetId: string) {
    const next = new Set(hiddenSet);
    if (next.has(widgetId)) next.delete(widgetId);
    else next.add(widgetId);
    const hiddenWidgets = Array.from(next);
    setData((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        dashboardLayout: { hiddenWidgets },
      },
    }));
    await fetch("/api/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dashboardLayout: { hiddenWidgets } }),
    });
  }

  async function generateBriefing() {
    setLoadingBriefing(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "chat",
          message: "Give me my concise morning briefing and top priorities for today.",
          contextModule: "dashboard",
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setBriefing(json.message?.content ?? "Briefing ready.");
      }
    } finally {
      setLoadingBriefing(false);
    }
  }

  const localePrefs = {
    timezone: data.preferences.timezone,
    dateFormat: data.preferences.dateFormat,
    timeFormat: data.preferences.timeFormat,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            {getGreeting(data.preferences.timezone)}, {userName.split(" ")[0] || "there"}
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {formatDate(new Date(), localePrefs)} · {data.preferences.timezone} · Make every moment count.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setCustomizeOpen(true)}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Customize
          </Button>
          <Button size="sm" asChild>
            <Link href="/my-day">
              Plan My Day
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* AI Daily Briefing */}
      {show("briefing") && (
        <Card>
          <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  WAQT Daily Intelligence
                </span>
                {data.pendingAIActions.length > 0 && (
                  <Badge variant="accent">
                    {data.pendingAIActions.length} pending approval
                  </Badge>
                )}
              </div>
              {briefing ? (
                <div className="text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">
                  {briefing}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">
                  You have{" "}
                  <strong className="text-[var(--text-primary)]">
                    {data.todayEvents.length}
                  </strong>{" "}
                  event(s),{" "}
                  <strong className="text-[var(--text-primary)]">
                    {data.todayTasks.length}
                  </strong>{" "}
                  active task(s), and{" "}
                  <strong className="text-[var(--text-primary)]">
                    {data.overdueTasks.length}
                  </strong>{" "}
                  overdue item(s) today.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={generateBriefing}
                disabled={loadingBriefing}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {loadingBriefing ? "Analyzing..." : "Generate Briefing"}
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/ai">Open AI</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Today's Timeline */}
        {show("timeline") && (
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[var(--accent)]" />
                Today&apos;s Timeline
              </CardTitle>
              <Link
                href="/calendar"
                className="text-xs text-[var(--accent)] hover:underline"
              >
                Calendar
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {data.todayEvents.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-[var(--text-muted)]">
                    No events scheduled for today.
                  </p>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/calendar">Schedule Event</Link>
                  </Button>
                </div>
              ) : (
                data.todayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start gap-3 rounded-lg border border-[var(--border-subtle)] p-2.5"
                  >
                    <div
                      className="mt-1 h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: ev.calendar.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {ev.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {formatTime(ev.startTime, localePrefs)} –{" "}
                        {formatTime(ev.endTime, localePrefs)}
                        {ev.location ? ` · ${ev.location}` : ""}
                      </p>
                    </div>
                  </div>
                ))
              )}

              {data.upcomingEvents.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)]">
                  <p className="text-[11px] font-medium text-[var(--text-muted)] mb-1.5">
                    Coming up this week
                  </p>
                  <div className="space-y-1">
                    {data.upcomingEvents.slice(0, 3).map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between text-xs text-[var(--text-secondary)]"
                      >
                        <span className="truncate">{ev.title}</span>
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums ml-2 shrink-0">
                          {formatDate(ev.startTime, localePrefs)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Today's & Overdue Tasks */}
        {show("tasks") && (
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
                Tasks & Overdue
              </CardTitle>
              <Link
                href="/tasks"
                className="text-xs text-[var(--accent)] hover:underline"
              >
                All tasks
              </Link>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.overdueTasks.length > 0 && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Overdue ({data.overdueTasks.length})
                  </div>
                  {data.overdueTasks.slice(0, 4).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => toggleTaskDone(t.id)}
                        className="flex items-center gap-2 text-left hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Circle className="h-3.5 w-3.5 text-red-500 shrink-0" />
                        <span className="truncate">{t.title}</span>
                      </button>
                      {t.dueDate && (
                        <span className="text-[11px] text-red-500 tabular-nums shrink-0">
                          {formatDate(t.dueDate, localePrefs)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                {data.todayTasks.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                    No tasks due today. Use Quick Add or My Day to prioritize.
                  </p>
                ) : (
                  data.todayTasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => toggleTaskDone(t.id)}
                        className="flex items-center gap-2.5 text-left min-w-0 flex-1 hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Circle className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                        <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {t.title}
                        </span>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        {t.estimatedMinutes && (
                          <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                            <Clock className="h-3 w-3" />
                            {t.estimatedMinutes}m
                          </span>
                        )}
                        <Badge
                          variant={
                            t.priority === "URGENT" || t.priority === "HIGH"
                              ? "warning"
                              : "default"
                          }
                        >
                          {t.priority}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Academic Progress & Deadlines */}
        {show("academic") && (
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[var(--accent)]" />
                Academic Progress & Deadlines
              </CardTitle>
              <Link href="/study" className="text-xs text-[var(--accent)] hover:underline">
                Study
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.academicSummary.length === 0 && data.upcomingAssignments.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  Add courses and chapters in Study to track academic progress.
                </p>
              ) : (
                <>
                  {data.academicSummary.map((c) => (
                    <div key={c.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-primary)]">
                          {c.code} · {c.name}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {c.completedChapters}/{c.totalChapters} chapters ({c.percent}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${c.percent}%`,
                            backgroundColor: c.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  {data.upcomingAssignments.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                      <p className="text-[11px] font-medium text-[var(--text-muted)]">
                        Upcoming Assignments
                      </p>
                      {data.upcomingAssignments.map((a) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="truncate">
                            <span className="font-medium">{a.course.code}</span> — {a.title}
                          </span>
                          {a.dueDate && (
                            <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0 ml-2">
                              {formatDate(a.dueDate, localePrefs)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* Active Projects */}
        {show("projects") && (
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-[var(--accent)]" />
                Project Progress
              </CardTitle>
              <Link href="/projects" className="text-xs text-[var(--accent)] hover:underline">
                Projects
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.projectSummary.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  No active projects yet.
                </p>
              ) : (
                data.projectSummary.map((p) => (
                  <div key={p.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)] truncate">
                        {p.title}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0 ml-2">
                        {p.completedTasks}/{p.totalTasks} tasks ({p.percent}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${p.percent}%`, backgroundColor: p.color }}
                      />
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {/* Habits */}
        {show("habits") && (
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-[var(--accent)]" />
                Habits
              </CardTitle>
              <Link href="/goals" className="text-xs text-[var(--accent)] hover:underline">
                Goals
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.habits.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  No active habits configured.
                </p>
              ) : (
                data.habits.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => toggleHabit(h.id)}
                    className="w-full flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          h.completedToday
                            ? "text-emerald-600"
                            : "text-[var(--text-muted)]"
                        }`}
                      />
                      <span className={h.completedToday ? "line-through text-[var(--text-muted)]" : ""}>
                        {h.name}
                      </span>
                    </span>
                    <Badge variant="default" className="tabular-nums">
                      {h.currentStreak}d
                    </Badge>
                  </button>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {/* Finance Overview */}
        {show("finance") && (
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[var(--accent)]" />
                Finance (This Month)
              </CardTitle>
              <Link href="/finance" className="text-xs text-[var(--accent)] hover:underline">
                Finance
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">Income</p>
                  <p className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatMoney(data.finance.monthlyIncome, data.finance.currency)}
                  </p>
                </div>
                <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">Expenses</p>
                  <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatMoney(data.finance.monthlyExpense, data.finance.currency)}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs">
                <span className="text-[var(--text-secondary)]">Net Cashflow</span>
                <span className="font-semibold tabular-nums">
                  {formatMoney(data.finance.netBalance, data.finance.currency)}
                </span>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Upcoming Meetings */}
        {show("meetings") && (
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--accent)]" />
                Upcoming Meetings
              </CardTitle>
              <Link href="/meetings" className="text-xs text-[var(--accent)] hover:underline">
                Meetings
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.upcomingMeetings.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  No upcoming meetings scheduled.
                </p>
              ) : (
                data.upcomingMeetings.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{m.title}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {formatDate(m.startTime, localePrefs)} ·{" "}
                        {formatTime(m.startTime, localePrefs)}
                      </p>
                    </div>
                    <Badge>{m.type}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Customize Widgets Modal */}
      <Dialog open={customizeOpen} onOpenChange={setCustomizeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Customize Dashboard Widgets</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {WIDGET_LIST.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2.5"
              >
                <span className="text-xs font-medium">{w.label}</span>
                <Switch
                  checked={show(w.id)}
                  onCheckedChange={() => toggleWidget(w.id)}
                />
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
