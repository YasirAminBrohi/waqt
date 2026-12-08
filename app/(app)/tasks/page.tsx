"use client";

import * as React from "react";
import {
  CheckSquare,
  Plus,
  Search,
  Circle,
  CheckCircle2,
  Trash2,
  CalendarClock,
  ListChecks,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type TaskViewFilter = "all" | "inbox" | "today" | "upcoming" | "overdue" | "completed";
type TaskLayout = "list" | "kanban" | "scheduled";

interface TaskRecord {
  id: string;
  title: string;
  description: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "INBOX" | "TODO" | "IN_PROGRESS" | "DONE" | "CANCELLED";
  dueDate: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  estimatedMinutes: number | null;
  project: { id: string; title: string; color: string } | null;
  course: { id: string; name: string; code: string; color: string } | null;
  subtasks: Array<{ id: string; title: string; isCompleted: boolean }>;
  tags: Array<{ tag: { id: string; name: string; color: string } }>;
}

const KANBAN_COLS: Array<{ status: TaskRecord["status"]; label: string }> = [
  { status: "INBOX", label: "Inbox" },
  { status: "TODO", label: "To Do" },
  { status: "IN_PROGRESS", label: "In Progress" },
  { status: "DONE", label: "Done" },
];

export default function TasksPage() {
  const [view, setView] = React.useState<TaskViewFilter>("all");
  const [layout, setLayout] = React.useState<TaskLayout>("list");
  const [query, setQuery] = React.useState("");
  const [priorityFilter, setPriorityFilter] = React.useState("");
  const [tasks, setTasks] = React.useState<TaskRecord[]>([]);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [dragTaskId, setDragTaskId] = React.useState<string | null>(null);

  // Create form
  const [newTitle, setNewTitle] = React.useState("");
  const [newPriority, setNewPriority] = React.useState("MEDIUM");
  const [newStatus, setNewStatus] = React.useState("TODO");
  const [newDue, setNewDue] = React.useState("");

  // Detail modal
  const [activeTask, setActiveTask] = React.useState<TaskRecord | null>(null);
  const [subtaskInput, setSubtaskInput] = React.useState("");
  const [scheduleDateTime, setScheduleDateTime] = React.useState("");

  const load = React.useCallback(async () => {
    const params = new URLSearchParams({ view });
    if (query.trim()) params.set("q", query.trim());
    if (priorityFilter) params.set("priority", priorityFilter);
    const res = await fetch(`/api/tasks?${params.toString()}`);
    if (res.ok) {
      const json = await res.json();
      setTasks(json.tasks ?? []);
    }
  }, [view, query, priorityFilter]);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  async function createTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle.trim(),
        priority: newPriority,
        status: newStatus,
        dueDate: newDue ? new Date(newDue).toISOString() : null,
      }),
    });
    setNewTitle("");
    setNewDue("");
    window.dispatchEvent(new Event("waqt:refresh-notifications"));
    await load();
  }

  async function updateTask(id: string, patch: Record<string, unknown>) {
    const res = await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const json = await res.json();
      if (activeTask?.id === id) setActiveTask(json.task);
      await load();
    }
  }

  async function deleteTask(id: string) {
    await fetch(`/api/tasks/${id}`, { method: "DELETE" });
    setActiveTask(null);
    await load();
  }

  async function runBulk(action: "COMPLETE" | "DELETE") {
    if (selectedIds.size === 0) return;
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: Array.from(selectedIds), action }),
    });
    setSelectedIds(new Set());
    await load();
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <CheckSquare className="h-5 w-5 text-[var(--accent)]" />
            Tasks
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Organize, prioritize, break into subtasks, and schedule onto your calendar.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            {(["list", "kanban", "scheduled"] as TaskLayout[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLayout(l)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                  layout === l
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Views + Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {(["all", "inbox", "today", "upcoming", "overdue", "completed"] as TaskViewFilter[]).map(
            (v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize cursor-pointer transition-colors ${
                  view === v
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {v}
              </button>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-[var(--text-muted)]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter tasks..."
              className="pl-8 w-44"
            />
          </div>
          <Select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="w-32"
          >
            <option value="">All priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </Select>

          {selectedIds.size > 0 && (
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => runBulk("COMPLETE")}>
                Complete ({selectedIds.size})
              </Button>
              <Button size="sm" variant="destructive" onClick={() => runBulk("DELETE")}>
                Delete
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Quick Create Bar */}
      <Card>
        <CardContent className="p-3">
          <form onSubmit={createTask} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Add a new task..."
              className="sm:col-span-5"
              required
            />
            <Select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
              className="sm:col-span-2"
            >
              <option value="INBOX">Inbox</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
            </Select>
            <Select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value)}
              className="sm:col-span-2"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
            <Input
              type="datetime-local"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              title="Due date & time (reminder defaults to 2h before)"
              className="sm:col-span-2"
            />
            <Button type="submit" className="sm:col-span-1">
              <Plus className="h-4 w-4" />
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Layouts */}
      {layout === "list" && (
        <Card>
          <CardContent className="p-0 divide-y divide-[var(--border-subtle)]">
            {tasks.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                No tasks match this view.
              </p>
            ) : (
              tasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--bg-subtle)]/50"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(t.id)}
                      onChange={() => toggleSelect(t.id)}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateTask(t.id, {
                          status: t.status === "DONE" ? "TODO" : "DONE",
                        })
                      }
                      className="cursor-pointer"
                    >
                      {t.status === "DONE" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Circle className="h-4 w-4 text-[var(--text-muted)]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTask(t)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <p
                        className={`text-xs font-medium truncate ${
                          t.status === "DONE" ? "line-through text-[var(--text-muted)]" : ""
                        }`}
                      >
                        {t.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {t.project && <span>{t.project.title}</span>}
                        {t.course && <span>{t.course.code}</span>}
                        {t.subtasks.length > 0 && (
                          <span>
                            {t.subtasks.filter((s) => s.isCompleted).length}/
                            {t.subtasks.length} subtasks
                          </span>
                        )}
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {t.dueDate && (
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {new Date(t.dueDate).toLocaleDateString("en-GB")}
                      </span>
                    )}
                    <Badge
                      variant={
                        t.priority === "URGENT"
                          ? "danger"
                          : t.priority === "HIGH"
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
          </CardContent>
        </Card>
      )}

      {layout === "kanban" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {KANBAN_COLS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.status);
            return (
              <Card
                key={col.status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragTaskId) {
                    updateTask(dragTaskId, { status: col.status });
                    setDragTaskId(null);
                  }
                }}
              >
                <CardHeader className="py-3">
                  <CardTitle className="text-xs">{col.label}</CardTitle>
                  <Badge>{colTasks.length}</Badge>
                </CardHeader>
                <CardContent className="p-3 space-y-2 min-h-[240px]">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={() => setDragTaskId(t.id)}
                      onClick={() => setActiveTask(t)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 cursor-grab hover:border-[var(--accent)]/50 space-y-1.5"
                    >
                      <p className="text-xs font-medium">{t.title}</p>
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <Badge>{t.priority}</Badge>
                        {t.dueDate && (
                          <span>{new Date(t.dueDate).toLocaleDateString("en-GB")}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {layout === "scheduled" && (
        <Card>
          <CardHeader>
            <CardTitle>Scheduled Time Blocks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {tasks.filter((t) => t.scheduledStart).length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                No time-blocked tasks yet. Click any task to schedule a time block.
              </p>
            ) : (
              tasks
                .filter((t) => t.scheduledStart)
                .map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setActiveTask(t)}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-3 text-xs cursor-pointer hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="font-medium">{t.title}</span>
                    <span className="text-[var(--text-muted)] tabular-nums">
                      {new Date(t.scheduledStart!).toLocaleString()}
                    </span>
                  </div>
                ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Task Detail Modal */}
      <Dialog
        open={Boolean(activeTask)}
        onOpenChange={(o) => {
          if (!o) setActiveTask(null);
        }}
      >
        <DialogContent className="max-w-lg">
          {activeTask && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle>{activeTask.title}</DialogTitle>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label>Status</Label>
                  <Select
                    value={activeTask.status}
                    onChange={(e) =>
                      updateTask(activeTask.id, { status: e.target.value })
                    }
                  >
                    <option value="INBOX">Inbox</option>
                    <option value="TODO">To Do</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="DONE">Done</option>
                    <option value="CANCELLED">Cancelled</option>
                  </Select>
                </div>
                <div>
                  <Label>Priority</Label>
                  <Select
                    value={activeTask.priority}
                    onChange={(e) =>
                      updateTask(activeTask.id, { priority: e.target.value })
                    }
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </Select>
                </div>
              </div>

              {/* Subtasks */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <ListChecks className="h-3.5 w-3.5" />
                  Subtasks
                </Label>
                <div className="space-y-1.5">
                  {activeTask.subtasks.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        updateTask(activeTask.id, { toggleSubtaskId: s.id })
                      }
                      className="w-full flex items-center gap-2 rounded-md border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-left cursor-pointer"
                    >
                      {s.isCompleted ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      )}
                      <span className={s.isCompleted ? "line-through opacity-60" : ""}>
                        {s.title}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={subtaskInput}
                    onChange={(e) => setSubtaskInput(e.target.value)}
                    placeholder="Add subtask..."
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      if (!subtaskInput.trim()) return;
                      await updateTask(activeTask.id, {
                        addSubtaskTitle: subtaskInput.trim(),
                      });
                      setSubtaskInput("");
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>

              {/* Schedule onto Calendar */}
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <Label className="flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Schedule Time Block
                </Label>
                <div className="flex gap-2">
                  <Input
                    type="datetime-local"
                    value={scheduleDateTime}
                    onChange={(e) => setScheduleDateTime(e.target.value)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      if (!scheduleDateTime) return;
                      const start = new Date(scheduleDateTime);
                      const end = new Date(
                        start.getTime() + (activeTask.estimatedMinutes ?? 60) * 60_000
                      );
                      updateTask(activeTask.id, {
                        scheduledStart: start.toISOString(),
                        scheduledEnd: end.toISOString(),
                      });
                    }}
                  >
                    Block Time
                  </Button>
                </div>
              </div>

              <div className="flex justify-between pt-2 border-t border-[var(--border-subtle)]">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => deleteTask(activeTask.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Task
                </Button>
                <Button type="button" onClick={() => setActiveTask(null)}>
                  Done
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
