"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Sparkles, CheckCircle2, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

interface NLPreview {
  intent: string;
  actionName: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
}

export function QuickCaptureModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [nlInput, setNlInput] = React.useState("");
  const [preview, setPreview] = React.useState<NLPreview | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [feedback, setFeedback] = React.useState("");

  // Structured quick task form
  const [taskTitle, setTaskTitle] = React.useState("");
  const [taskPriority, setTaskPriority] = React.useState("MEDIUM");
  const [taskDueDate, setTaskDueDate] = React.useState("");
  const [taskDuration, setTaskDuration] = React.useState("30");

  // Structured quick note form
  const [noteTitle, setNoteTitle] = React.useState("");
  const [noteContent, setNoteContent] = React.useState("");

  async function handleParseNL(e: React.FormEvent) {
    e.preventDefault();
    if (!nlInput.trim()) return;
    setLoading(true);
    setFeedback("");
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "parse_nl", input: nlInput }),
      });
      const data = await res.json();
      setPreview(data.preview);
    } finally {
      setLoading(false);
    }
  }

  async function handleCommitNL() {
    if (!preview) return;
    setLoading(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "commit_nl",
          toolName: preview.actionName,
          payload: preview.payload,
          forceApprove: true,
        }),
      });
      if (res.ok) {
        setNlInput("");
        setPreview(null);
        onOpenChange(false);
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle,
          priority: taskPriority,
          dueDate: taskDueDate ? new Date(taskDueDate).toISOString() : null,
          estimatedMinutes: taskDuration ? Number(taskDuration) : null,
        }),
      });
      if (res.ok) {
        setTaskTitle("");
        setTaskDueDate("");
        onOpenChange(false);
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateNote(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: noteTitle,
          content: noteContent,
        }),
      });
      if (res.ok) {
        setNoteTitle("");
        setNoteContent("");
        onOpenChange(false);
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Quick Capture</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="ai">
          <TabsList className="w-full grid grid-cols-3 mb-4">
            <TabsTrigger value="ai">Natural Language</TabsTrigger>
            <TabsTrigger value="task">Task</TabsTrigger>
            <TabsTrigger value="note">Note</TabsTrigger>
          </TabsList>

          <TabsContent value="ai" className="space-y-3">
            <form onSubmit={handleParseNL} className="space-y-3">
              <div>
                <Label>Type naturally across any WAQT module</Label>
                <Input
                  value={nlInput}
                  onChange={(e) => setNlInput(e.target.value)}
                  placeholder='e.g. "Study AVL trees for two hours tomorrow" or "Record an expense of Rs. 850"'
                />
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] text-[var(--text-muted)]">
                {[
                  "Study AVL trees for two hours tomorrow",
                  "Record an expense of Rs. 850 for lunch",
                  "Add Atomic Habits to my reading list",
                ].map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setNlInput(example)}
                    className="rounded-md border border-[var(--border-subtle)] px-2 py-0.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    {example}
                  </button>
                ))}
              </div>
              <Button type="submit" disabled={loading || !nlInput.trim()} className="w-full">
                <Sparkles className="h-4 w-4" />
                Parse Preview
              </Button>
            </form>

            {preview && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                    Detected: {preview.intent}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {preview.actionName}
                  </span>
                </div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {preview.title}
                </p>
                <pre className="rounded-lg bg-[var(--bg-surface)] p-2 text-[11px] text-[var(--text-secondary)] overflow-x-auto">
                  {JSON.stringify(preview.payload, null, 2)}
                </pre>
                <Button onClick={handleCommitNL} disabled={loading} className="w-full">
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm & Save to WAQT
                </Button>
              </div>
            )}
            {feedback && <p className="text-xs text-[var(--text-secondary)]">{feedback}</p>}
          </TabsContent>

          <TabsContent value="task">
            <form onSubmit={handleCreateTask} className="space-y-3">
              <div>
                <Label>Task Title</Label>
                <Input
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Complete assignment or review PR"
                  required
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <Label>Priority</Label>
                  <Select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value)}
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </Select>
                </div>
                <div>
                  <Label>Due Date</Label>
                  <Input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Est. Mins</Label>
                  <Input
                    type="number"
                    min={5}
                    value={taskDuration}
                    onChange={(e) => setTaskDuration(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" disabled={loading} className="w-full">
                <Plus className="h-4 w-4" />
                Add Task
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="note">
            <form onSubmit={handleCreateNote} className="space-y-3">
              <div>
                <Label>Note Title</Label>
                <Input
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Idea, summary, or reference"
                  required
                />
              </div>
              <div>
                <Label>Content</Label>
                <Textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write your note..."
                  rows={4}
                />
              </div>
              <Button type="submit" disabled={loading} className="w-full">
                <Plus className="h-4 w-4" />
                Save Note
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
