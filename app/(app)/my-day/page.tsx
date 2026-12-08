"use client";

import * as React from "react";
import {
  Sun,
  Clock,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Star,
  Plus,
  Minus,
  Sparkles,
  Save,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { formatDate, formatTime } from "@/lib/utils/date";

interface MyDayPayload {
  dateKey: string;
  preferences: { timezone: string; dateFormat: string; timeFormat: string };
  events: Array<{
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    location: string | null;
    calendar: { name: string; color: string };
  }>;
  scheduledTasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    scheduledStart: string;
    scheduledEnd: string;
    estimatedMinutes: number | null;
    actualMinutes: number | null;
    isDailyPriority: boolean;
  }>;
  unscheduledTasks: Array<{
    id: string;
    title: string;
    priority: string;
    estimatedMinutes: number | null;
    isDailyPriority: boolean;
  }>;
  studySessions: Array<{
    id: string;
    title: string;
    plannedStart: string;
    plannedEnd: string;
    course: { name: string; code: string; color: string };
  }>;
  routines: Array<{ id: string; name: string; timeOfDay: string }>;
  dailyNote: { content: string; reflection: string | null; energy: number | null } | null;
  conflicts: Record<string, string[]>;
}

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 to 22:00

export default function MyDayPage() {
  const [data, setData] = React.useState<MyDayPayload | null>(null);
  const [noteContent, setNoteContent] = React.useState("");
  const [newTaskTitle, setNewTaskTitle] = React.useState("");
  const [draggedTaskId, setDraggedTaskId] = React.useState<string | null>(null);
  const [savingNote, setSavingNote] = React.useState(false);

  const load = React.useCallback(async () => {
    const res = await fetch("/api/my-day");
    if (res.ok) {
      const json = (await res.json()) as MyDayPayload;
      setData(json);
      setNoteContent(json.dailyNote?.content ?? "");
    }
  }, []);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  async function scheduleTaskAtHour(taskId: string, hour: number, durationMin = 60) {
    const base = new Date();
    base.setHours(hour, 0, 0, 0);
    const end = new Date(base.getTime() + durationMin * 60_000);
    await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scheduledStart: base.toISOString(),
        scheduledEnd: end.toISOString(),
      }),
    });
    await load();
  }

  async function adjustDuration(
    task: MyDayPayload["scheduledTasks"][number],
    deltaMin: number
  ) {
    const start = new Date(task.scheduledStart);
    const end = new Date(task.scheduledEnd);
    const nextEnd = new Date(Math.max(start.getTime() + 15 * 60_000, end.getTime() + deltaMin * 60_000));
    await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scheduledEnd: nextEnd.toISOString() }),
    });
    await load();
  }

  async function toggleTaskStatus(id: string, currentStatus: string) {
    await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: currentStatus === "DONE" ? "TODO" : "DONE" }),
    });
    await load();
  }

  async function togglePriority(id: string, current: boolean) {
    await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDailyPriority: !current }),
    });
    await load();
  }

  async function addQuickTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTaskTitle.trim(),
        isDailyPriority: true,
        estimatedMinutes: 45,
      }),
    });
    setNewTaskTitle("");
    await load();
  }

  async function saveDailyNote() {
    if (!data) return;
    setSavingNote(true);
    try {
      await fetch("/api/my-day", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateKey: data.dateKey,
          content: noteContent,
        }),
      });
    } finally {
      setSavingNote(false);
    }
  }

  if (!data) {
    return (
      <div className="py-12 text-center text-xs text-[var(--text-muted)]">
        Loading My Day workspace...
      </div>
    );
  }

  const localePrefs = {
    timezone: data.preferences.timezone,
    dateFormat: data.preferences.dateFormat,
    timeFormat: data.preferences.timeFormat,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Sun className="h-5 w-5 text-[var(--accent)]" />
            My Day
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {formatDate(new Date(), localePrefs)} · Drag unscheduled tasks onto any hour slot to time-block.
          </p>
        </div>

        <form onSubmit={addQuickTask} className="flex items-center gap-2">
          <Input
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="Add daily priority task..."
            className="w-56 sm:w-64"
          />
          <Button type="submit" size="sm">
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Unscheduled Tasks & Routines */}
        <div className="lg:col-span-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Unscheduled & Priorities</CardTitle>
              <Badge>{data.unscheduledTasks.length}</Badge>
            </CardHeader>
            <CardContent className="space-y-2 max-h-[420px] overflow-y-auto">
              {data.unscheduledTasks.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  All tasks are scheduled or completed.
                </p>
              ) : (
                data.unscheduledTasks.map((t) => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDraggedTaskId(t.id)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 cursor-grab active:cursor-grabbing hover:border-[var(--accent)]/50 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        {t.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => togglePriority(t.id, t.isDailyPriority)}
                        className="text-[var(--text-muted)] hover:text-amber-500 cursor-pointer"
                        title="Toggle daily priority"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            t.isDailyPriority ? "fill-amber-400 text-amber-500" : ""
                          }`}
                        />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>{t.estimatedMinutes ? `${t.estimatedMinutes}m` : "60m"}</span>
                      <button
                        type="button"
                        onClick={() => scheduleTaskAtHour(t.id, 10, t.estimatedMinutes ?? 60)}
                        className="text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Block 10:00 AM
                      </button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Daily Notes & Reflection</CardTitle>
              <Button
                variant="secondary"
                size="sm"
                onClick={saveDailyNote}
                disabled={savingNote}
              >
                <Save className="h-3.5 w-3.5" />
                {savingNote ? "Saving..." : "Save"}
              </Button>
            </CardHeader>
            <CardContent>
              <Textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write today's intentions, blockers, or evening reflection..."
                rows={6}
              />
            </CardContent>
          </Card>

          {data.routines.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Personal Routines</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.routines.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                  >
                    <span className="font-medium">{r.name}</span>
                    <Badge>{r.timeOfDay}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Chronological Timeline */}
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--accent)]" />
              Chronological Timeline
            </CardTitle>
            <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-[var(--accent)]" />
              Drop task onto an hour to schedule
            </span>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)]">
            {HOURS.map((hour) => {
              const hourLabel =
                data.preferences.timeFormat === "24h"
                  ? `${String(hour).padStart(2, "0")}:00`
                  : `${hour > 12 ? hour - 12 : hour === 0 ? 12 : hour}:00 ${
                      hour >= 12 ? "PM" : "AM"
                    }`;

              const hourEvents = data.events.filter(
                (e) => new Date(e.startTime).getHours() === hour
              );
              const hourTasks = data.scheduledTasks.filter(
                (t) => new Date(t.scheduledStart).getHours() === hour
              );
              const hourStudy = data.studySessions.filter(
                (s) => new Date(s.plannedStart).getHours() === hour
              );

              return (
                <div
                  key={hour}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggedTaskId) {
                      const task = data.unscheduledTasks.find(
                        (u) => u.id === draggedTaskId
                      );
                      scheduleTaskAtHour(
                        draggedTaskId,
                        hour,
                        task?.estimatedMinutes ?? 60
                      );
                      setDraggedTaskId(null);
                    }
                  }}
                  className="flex gap-3 py-2.5 min-h-[52px] hover:bg-[var(--bg-subtle)]/40 px-2 rounded transition-colors"
                >
                  <div className="w-16 shrink-0 text-[11px] font-mono text-[var(--text-muted)] pt-0.5 tabular-nums">
                    {hourLabel}
                  </div>
                  <div className="flex-1 space-y-1.5">
                    {hourEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-lg border-l-4 bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                        style={{ borderLeftColor: ev.calendar.color }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{ev.title}</span>
                          <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {formatTime(ev.startTime, localePrefs)} –{" "}
                            {formatTime(ev.endTime, localePrefs)}
                          </span>
                        </div>
                      </div>
                    ))}

                    {hourStudy.map((st) => (
                      <div
                        key={st.id}
                        className="rounded-lg border-l-4 border-teal-500 bg-teal-500/10 px-3 py-2 text-xs"
                      >
                        <span className="font-medium">
                          Study ({st.course.code}): {st.title}
                        </span>
                      </div>
                    ))}

                    {hourTasks.map((t) => {
                      const conflictList = data.conflicts[t.id] ?? [];
                      return (
                        <div
                          key={t.id}
                          className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-2 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleTaskStatus(t.id, t.status)}
                              className="flex items-center gap-2 text-left cursor-pointer"
                            >
                              {t.status === "DONE" ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Circle className="h-3.5 w-3.5 text-[var(--accent)]" />
                              )}
                              <span
                                className={`font-medium ${
                                  t.status === "DONE" ? "line-through opacity-60" : ""
                                }`}
                              >
                                {t.title}
                              </span>
                            </button>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => adjustDuration(t, -15)}
                                className="rounded p-0.5 hover:bg-black/10 cursor-pointer"
                                title="Decrease 15m"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="text-[11px] tabular-nums">
                                {Math.round(
                                  (new Date(t.scheduledEnd).getTime() -
                                    new Date(t.scheduledStart).getTime()) /
                                    60_000
                                )}
                                m
                              </span>
                              <button
                                type="button"
                                onClick={() => adjustDuration(t, 15)}
                                className="rounded p-0.5 hover:bg-black/10 cursor-pointer"
                                title="Increase 15m"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          {conflictList.length > 0 && (
                            <p className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="h-3 w-3" />
                              Overlaps with: {conflictList.join(", ")}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
