"use client";

import * as React from "react";
import {
  FolderKanban,
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  Calendar,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ProjectRecord {
  id: string;
  title: string;
  description: string | null;
  status: "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "ARCHIVED";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  color: string;
  deadline: string | null;
  notes: string | null;
  totalTasks: number;
  doneTasks: number;
  progress: number;
  milestones: Array<{ id: string; title: string; isCompleted: boolean }>;
  tasks: Array<{ id: string; title: string; status: string; priority: string }>;
}

export default function ProjectsPage() {
  const [projects, setProjects] = React.useState<ProjectRecord[]>([]);
  const [layout, setLayout] = React.useState<"list" | "kanban">("list");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<ProjectRecord | null>(null);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [priority, setPriority] = React.useState("MEDIUM");
  const [deadline, setDeadline] = React.useState("");
  const [milestoneText, setMilestoneText] = React.useState("");
  const [newTaskTitle, setNewTaskTitle] = React.useState("");

  const load = React.useCallback(async () => {
    const res = await fetch("/api/projects");
    if (res.ok) {
      const json = await res.json();
      setProjects(json.projects ?? []);
      if (selected) {
        const updated = (json.projects ?? []).find(
          (p: ProjectRecord) => p.id === selected.id
        );
        if (updated) setSelected(updated);
      }
    }
  }, [selected]);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        priority,
        deadline: deadline ? new Date(deadline).toISOString() : null,
      }),
    });
    if (res.ok) {
      setTitle("");
      setDescription("");
      setDeadline("");
      setCreateOpen(false);
      await load();
    }
  }

  async function patchProject(id: string, body: Record<string, unknown>) {
    await fetch(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    await load();
  }

  async function addProjectTask(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !newTaskTitle.trim()) return;
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTaskTitle.trim(),
        projectId: selected.id,
      }),
    });
    setNewTaskTitle("");
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <FolderKanban className="h-5 w-5 text-[var(--accent)]" />
            Projects
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Track milestones, deliverables, and progress driven by real task completion.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            {(["list", "kanban"] as const).map((l) => (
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
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New Project
          </Button>
        </div>
      </div>

      {layout === "list" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.length === 0 ? (
            <Card className="col-span-full">
              <CardContent className="py-12 text-center text-xs text-[var(--text-muted)]">
                No projects yet. Create a project to organize milestones and tasks.
              </CardContent>
            </Card>
          ) : (
            projects.map((p) => (
              <Card
                key={p.id}
                onClick={() => setSelected(p)}
                className="cursor-pointer hover:border-[var(--accent)]/50 transition-colors"
              >
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold truncate">{p.title}</h3>
                      {p.description && (
                        <p className="text-xs text-[var(--text-muted)] line-clamp-2 mt-0.5">
                          {p.description}
                        </p>
                      )}
                    </div>
                    <Badge>{p.status}</Badge>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>
                        {p.doneTasks}/{p.totalTasks} tasks
                      </span>
                      <span className="tabular-nums font-medium">{p.progress}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${p.progress}%`, backgroundColor: p.color }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>{p.milestones.length} milestones</span>
                    {p.deadline && (
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {new Date(p.deadline).toLocaleDateString("en-GB")}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED"] as const).map((status) => {
            const list = projects.filter((p) => p.status === status);
            return (
              <Card key={status}>
                <CardHeader className="py-3">
                  <CardTitle className="text-xs">{status}</CardTitle>
                  <Badge>{list.length}</Badge>
                </CardHeader>
                <CardContent className="p-3 space-y-2">
                  {list.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => setSelected(p)}
                      className="rounded-lg border border-[var(--border-subtle)] p-2.5 cursor-pointer hover:bg-[var(--bg-subtle)]"
                    >
                      <p className="text-xs font-medium">{p.title}</p>
                      <p className="text-[11px] text-[var(--text-muted)] mt-1">
                        {p.progress}% complete
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Project</DialogTitle>
          </DialogHeader>
          <form onSubmit={createProject} className="space-y-3">
            <div>
              <Label>Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label>Priority</Label>
                <Select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </Select>
              </div>
              <div>
                <Label>Deadline</Label>
                <Input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit" className="w-full">
              Create Project
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Project Detail Modal */}
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-xl">
          {selected && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle>{selected.title}</DialogTitle>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label>Status</Label>
                  <Select
                    value={selected.status}
                    onChange={(e) =>
                      patchProject(selected.id, { status: e.target.value })
                    }
                  >
                    <option value="PLANNING">Planning</option>
                    <option value="ACTIVE">Active</option>
                    <option value="ON_HOLD">On Hold</option>
                    <option value="COMPLETED">Completed</option>
                  </Select>
                </div>
                <div>
                  <Label>Progress</Label>
                  <div className="h-9 flex items-center text-xs font-semibold tabular-nums">
                    {selected.progress}% ({selected.doneTasks}/{selected.totalTasks} tasks)
                  </div>
                </div>
              </div>

              {/* Milestones */}
              <div className="space-y-2">
                <Label>Milestones</Label>
                {selected.milestones.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      patchProject(selected.id, { toggleMilestoneId: m.id })
                    }
                    className="w-full flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-left cursor-pointer"
                  >
                    {m.isCompleted ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    )}
                    <span className={m.isCompleted ? "line-through opacity-60" : ""}>
                      {m.title}
                    </span>
                  </button>
                ))}
                <div className="flex gap-2">
                  <Input
                    value={milestoneText}
                    onChange={(e) => setMilestoneText(e.target.value)}
                    placeholder="Add milestone..."
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      if (!milestoneText.trim()) return;
                      await patchProject(selected.id, {
                        addMilestoneTitle: milestoneText.trim(),
                      });
                      setMilestoneText("");
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>

              {/* Linked Tasks */}
              <div className="space-y-2">
                <Label>Project Tasks</Label>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {selected.tasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs"
                    >
                      <span>{t.title}</span>
                      <Badge>{t.status}</Badge>
                    </div>
                  ))}
                </div>
                <form onSubmit={addProjectTask} className="flex gap-2">
                  <Input
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add project task..."
                  />
                  <Button type="submit" size="sm">
                    Add Task
                  </Button>
                </form>
              </div>

              <div className="flex justify-between pt-2 border-t border-[var(--border-subtle)]">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={async () => {
                    await fetch(`/api/projects/${selected.id}`, {
                      method: "DELETE",
                    });
                    setSelected(null);
                    await load();
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Project
                </Button>
                <Button type="button" onClick={() => setSelected(null)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
