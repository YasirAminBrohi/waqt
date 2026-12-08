import { History } from "lucide-react";
import { prisma } from "@/lib/database/prisma";
import { getUserPreferences, requireSessionUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/utils/date";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default async function TimelinePage() {
  const user = await requireSessionUser();
  const prefs = await getUserPreferences(user.id);
  const localePrefs = {
    timezone: prefs.timezone,
    dateFormat: prefs.dateFormat,
    timeFormat: prefs.timeFormat,
  };

  const [events, tasks, sessions, transactions, aiActions] = await Promise.all([
    prisma.calendarEvent.findMany({
      where: { userId: user.id },
      orderBy: { startTime: "desc" },
      take: 15,
    }),
    prisma.task.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      take: 15,
    }),
    prisma.studySession.findMany({
      where: { userId: user.id },
      orderBy: { plannedStart: "desc" },
      take: 10,
    }),
    prisma.transaction.findMany({
      where: { userId: user.id },
      orderBy: { date: "desc" },
      take: 10,
    }),
    prisma.aIAction.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const items = [
    ...events.map((e) => ({
      id: `ev-${e.id}`,
      kind: "Calendar",
      title: e.title,
      timestamp: e.startTime,
    })),
    ...tasks.map((t) => ({
      id: `task-${t.id}`,
      kind: `Task · ${t.status}`,
      title: t.title,
      timestamp: t.updatedAt,
    })),
    ...sessions.map((s) => ({
      id: `study-${s.id}`,
      kind: "Study Session",
      title: s.title,
      timestamp: s.plannedStart,
    })),
    ...transactions.map((tx) => ({
      id: `tx-${tx.id}`,
      kind: `Finance · ${tx.type}`,
      title: `${tx.description} (${tx.currency} ${tx.amount})`,
      timestamp: tx.date,
    })),
    ...aiActions.map((a) => ({
      id: `ai-${a.id}`,
      kind: `AI · ${a.status}`,
      title: a.actionName,
      timestamp: a.createdAt,
    })),
  ].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <History className="h-5 w-5 text-[var(--accent)]" />
          Global Timeline
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Unified chronological stream of activity across every module in WAQT.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent & Upcoming Activity</CardTitle>
          <Badge>{items.length}</Badge>
        </CardHeader>
        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          {items.length === 0 ? (
            <p className="py-12 text-center text-xs text-[var(--text-muted)]">
              Your timeline will populate as you add events, tasks, study sessions, and records.
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Badge>{item.kind}</Badge>
                  <span className="font-medium truncate">{item.title}</span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                  {formatDateTime(item.timestamp, localePrefs)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
