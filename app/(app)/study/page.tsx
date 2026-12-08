"use client";

import * as React from "react";
import {
  GraduationCap,
  Plus,
  BookOpen,
  Clock,
  Sparkles,
  Upload,
  CheckCircle2,
  CalendarPlus,
  RefreshCw,
  ExternalLink,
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

interface ChapterItem {
  id: string;
  title: string;
  description: string | null;
  status: string;
  estimatedMinutes: number;
  actualMinutes: number;
  notes: string | null;
  attachments: Array<{ id: string; fileName: string; mimeType: string }>;
}

interface CourseItem {
  id: string;
  name: string;
  code: string;
  instructor: string | null;
  color: string;
  resources?: Array<{ title: string; url: string; type: string }> | null;
  semester: { academicYear: string; name: string };
  chapters: ChapterItem[];
  assignments: Array<{
    id: string;
    title: string;
    dueDate: string | null;
    status: string;
    score?: string | null;
    externalUrl?: string | null;
  }>;
  studySessions: Array<{
    id: string;
    title: string;
    plannedStart: string;
    status: string;
  }>;
}

export default function StudyPage() {
  const [courses, setCourses] = React.useState<CourseItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = React.useState<string>("");
  const [activeChapter, setActiveChapter] = React.useState<ChapterItem | null>(null);
  const [courseModal, setCourseModal] = React.useState(false);

  // Course form
  const [cName, setCName] = React.useState("");
  const [cCode, setCCode] = React.useState("");
  const [cInstructor, setCInstructor] = React.useState("");
  const [cColor, setCColor] = React.useState("#4F46E5");

  // Chapter & Assignment inline inputs
  const [newChapterTitle, setNewChapterTitle] = React.useState("");
  const [newAssignTitle, setNewAssignTitle] = React.useState("");
  const [newAssignDue, setNewAssignDue] = React.useState("");
  const [chapterNotes, setChapterNotes] = React.useState("");
  const [statusMsg, setStatusMsg] = React.useState("");
  const [syncingClassroom, setSyncingClassroom] = React.useState(false);
  const [needsGoogleConnect, setNeedsGoogleConnect] = React.useState(false);

  const load = React.useCallback(async () => {
    const res = await fetch("/api/study");
    if (res.ok) {
      const json = await res.json();
      const list = (json.courses ?? []) as CourseItem[];
      setCourses(list);
      if (!selectedCourseId && list.length > 0) {
        setSelectedCourseId(list[0].id);
      }
      if (activeChapter) {
        for (const c of list) {
          const found = c.chapters.find((ch) => ch.id === activeChapter.id);
          if (found) setActiveChapter(found);
        }
      }
    }
  }, [selectedCourseId, activeChapter]);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentCourse = courses.find((c) => c.id === selectedCourseId) ?? courses[0];

  async function createCourse(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "course",
        name: cName,
        code: cCode,
        instructor: cInstructor || undefined,
        color: cColor,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setCName("");
      setCCode("");
      setCInstructor("");
      setCourseModal(false);
      setSelectedCourseId(json.course.id);
      await load();
    }
  }

  async function addChapter(e: React.FormEvent) {
    e.preventDefault();
    if (!currentCourse || !newChapterTitle.trim()) return;
    await fetch("/api/study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "chapter",
        courseId: currentCourse.id,
        title: newChapterTitle.trim(),
      }),
    });
    setNewChapterTitle("");
    await load();
  }

  async function addAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!currentCourse || !newAssignTitle.trim()) return;
    await fetch("/api/study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "assignment",
        courseId: currentCourse.id,
        title: newAssignTitle.trim(),
        dueDate: newAssignDue ? new Date(newAssignDue).toISOString() : undefined,
      }),
    });
    setNewAssignTitle("");
    setNewAssignDue("");
    await load();
  }

  async function scheduleChapterSession(chapter: ChapterItem) {
    if (!currentCourse) return;
    const start = new Date(Date.now() + 2 * 3600_000);
    const end = new Date(start.getTime() + (chapter.estimatedMinutes || 60) * 60_000);
    await fetch("/api/study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "session",
        courseId: currentCourse.id,
        chapterId: chapter.id,
        title: chapter.title,
        plannedStart: start.toISOString(),
        plannedEnd: end.toISOString(),
        createCalendarEvent: true,
      }),
    });
    setStatusMsg(`Scheduled study session for "${chapter.title}" onto your Calendar.`);
    await load();
  }

  async function generateRevisionPlan() {
    if (!currentCourse) return;
    const res = await fetch("/api/study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "revision_plan",
        courseId: currentCourse.id,
        daysAhead: 5,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setStatusMsg(
        `AI distributed ${json.sessions?.length ?? 0} conflict-free study session(s) across your open slots.`
      );
      await load();
    }
  }

  async function syncClassroom() {
    setSyncingClassroom(true);
    setStatusMsg("");
    setNeedsGoogleConnect(false);
    try {
      const res = await fetch("/api/integrations/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_classroom" }),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json.error || "Unable to sync Google Classroom.";
        setStatusMsg(msg);
        if (/connect|permission|scope|authorize/i.test(msg)) {
          setNeedsGoogleConnect(true);
        }
        return;
      }
      const s = json.summary;
      setStatusMsg(
        `Synced Google Classroom: ${s.coursesSynced} course(s), ${s.assignmentsSynced} assignment(s), ${s.tasksSynced} task(s), and ${s.calendarEventsSynced} calendar deadline(s).`
      );
      await load();
    } finally {
      setSyncingClassroom(false);
    }
  }

  async function connectGoogleForClassroom() {
    const res = await fetch("/api/integrations/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "connect" }),
    });
    const json = await res.json();
    if (json.authUrl) {
      window.location.href = json.authUrl;
    } else if (json.error) {
      setStatusMsg(json.error);
    }
  }

  async function uploadChapterFile(chapterId: string, file: File) {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("chapterId", chapterId);
    fd.append(
      "category",
      file.type.startsWith("image/") ? "HANDWRITTEN_NOTE" : "DOCUMENT"
    );
    const res = await fetch("/api/files", { method: "POST", body: fd });
    if (res.ok) {
      await load();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-[var(--accent)]" />
            Study & Academics
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Academic Year → Semester → Courses → Chapters, Handwritten Notes & Study Sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={syncClassroom}
            disabled={syncingClassroom}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncingClassroom ? "animate-spin" : ""}`}
            />
            {syncingClassroom ? "Syncing GCR..." : "Sync Google Classroom"}
          </Button>
          {currentCourse && (
            <Button variant="secondary" size="sm" onClick={generateRevisionPlan}>
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
              AI Revision Plan
            </Button>
          )}
          <Button size="sm" onClick={() => setCourseModal(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Course
          </Button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent)] flex flex-wrap items-center justify-between gap-2">
          <span>{statusMsg}</span>
          {needsGoogleConnect && (
            <Button size="sm" onClick={connectGoogleForClassroom}>
              Authorize Google Classroom
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Course List */}
        <Card className="lg:col-span-4 h-fit">
          <CardHeader>
            <CardTitle>Courses</CardTitle>
            <Badge>{courses.length}</Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {courses.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                Add your first course to organize chapters, notes, and revision sessions.
              </p>
            ) : (
              courses.map((c) => {
                const done = c.chapters.filter((ch) => ch.status === "COMPLETED").length;
                const total = c.chapters.length;
                const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCourseId(c.id)}
                    className={`w-full rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                      currentCourse?.id === c.id
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        {c.code} · {c.name}
                      </span>
                      <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                        {pct}%
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {c.semester.name}
                      {c.instructor ? ` · ${c.instructor}` : ""}
                    </p>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Course Workspace */}
        <div className="lg:col-span-8 space-y-4">
          {currentCourse ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[var(--accent)]" />
                    {currentCourse.code}: {currentCourse.name} — Chapters
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <form onSubmit={addChapter} className="flex gap-2">
                    <Input
                      value={newChapterTitle}
                      onChange={(e) => setNewChapterTitle(e.target.value)}
                      placeholder="Add chapter or lecture topic..."
                    />
                    <Button type="submit" size="sm">
                      Add Chapter
                    </Button>
                  </form>

                  <div className="space-y-2">
                    {currentCourse.chapters.map((ch) => (
                      <div
                        key={ch.id}
                        className="rounded-lg border border-[var(--border-subtle)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveChapter(ch);
                            setChapterNotes(ch.notes ?? "");
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <p className="text-xs font-medium">{ch.title}</p>
                          <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-2 mt-0.5">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {ch.actualMinutes}/{ch.estimatedMinutes}m
                            </span>
                            <span>{ch.attachments.length} file(s)</span>
                          </p>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <Select
                            value={ch.status}
                            onChange={async (e) => {
                              await fetch("/api/study", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  kind: "chapter",
                                  id: ch.id,
                                  status: e.target.value,
                                }),
                              });
                              await load();
                            }}
                            className="h-7 text-xs w-32"
                          >
                            <option value="NOT_STARTED">Not Started</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="NEEDS_REVISION">Needs Revision</option>
                            <option value="COMPLETED">Completed</option>
                          </Select>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => scheduleChapterSession(ch)}
                            title="Schedule Study Session"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Assignments & Deadlines</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <form onSubmit={addAssignment} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <Input
                      value={newAssignTitle}
                      onChange={(e) => setNewAssignTitle(e.target.value)}
                      placeholder="Assignment or exam title..."
                      className="sm:col-span-7"
                    />
                    <Input
                      type="date"
                      value={newAssignDue}
                      onChange={(e) => setNewAssignDue(e.target.value)}
                      className="sm:col-span-3"
                    />
                    <Button type="submit" size="sm" className="sm:col-span-2">
                      Add
                    </Button>
                  </form>

                  {currentCourse.assignments.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate">{a.title}</span>
                        {a.score && (
                          <Badge variant="default" className="text-[10px]">
                            {a.score}
                          </Badge>
                        )}
                        {a.externalUrl && (
                          <a
                            href={a.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Open in Google Classroom"
                            className="text-[var(--accent)] hover:opacity-80 shrink-0"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {a.dueDate && (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {new Date(a.dueDate).toLocaleDateString("en-GB")}
                          </span>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={async () => {
                            await fetch("/api/study", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                kind: "assignment",
                                id: a.id,
                                status: a.status === "SUBMITTED" ? "PENDING" : "SUBMITTED",
                              }),
                            });
                            await load();
                          }}
                        >
                          <CheckCircle2
                            className={`h-3.5 w-3.5 ${
                              a.status === "SUBMITTED" ? "text-emerald-600" : ""
                            }`}
                          />
                          {a.status}
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardContent className="py-16 text-center text-xs text-[var(--text-muted)]">
                Select or create a course to manage chapters, handwritten note photos, and study sessions.
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Add Course Dialog */}
      <Dialog open={courseModal} onOpenChange={setCourseModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Academic Course</DialogTitle>
          </DialogHeader>
          <form onSubmit={createCourse} className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-1">
                <Label>Code</Label>
                <Input
                  value={cCode}
                  onChange={(e) => setCCode(e.target.value)}
                  placeholder="CS-201"
                  required
                />
              </div>
              <div className="col-span-2">
                <Label>Course Name</Label>
                <Input
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Data Structures"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Instructor</Label>
                <Input
                  value={cInstructor}
                  onChange={(e) => setCInstructor(e.target.value)}
                  placeholder="Dr. Tariq"
                />
              </div>
              <div>
                <Label>Color</Label>
                <Input
                  type="color"
                  value={cColor}
                  onChange={(e) => setCColor(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit" className="w-full">
              Save Course
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Chapter Workspace Modal (Notes + Handwritten Photo / PDF Uploads) */}
      <Dialog
        open={Boolean(activeChapter)}
        onOpenChange={(o) => !o && setActiveChapter(null)}
      >
        <DialogContent className="max-w-xl">
          {activeChapter && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle>{activeChapter.title}</DialogTitle>
              </DialogHeader>

              <div>
                <Label>Chapter Notes</Label>
                <Textarea
                  value={chapterNotes}
                  onChange={(e) => setChapterNotes(e.target.value)}
                  rows={5}
                  placeholder="Key formulas, theorems, lecture takeaways..."
                />
                <Button
                  size="sm"
                  className="mt-2"
                  onClick={async () => {
                    await fetch("/api/study", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        kind: "chapter",
                        id: activeChapter.id,
                        notes: chapterNotes,
                      }),
                    });
                    await load();
                  }}
                >
                  Save Notes
                </Button>
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <Label className="flex items-center gap-1.5">
                  <Upload className="h-3.5 w-3.5" />
                  Handwritten Note Photos, PDFs & Slides
                </Label>
                <input
                  type="file"
                  accept="image/*,.pdf,.ppt,.pptx,.doc,.docx,.txt"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadChapterFile(activeChapter.id, f);
                  }}
                  className="text-xs"
                />
                <div className="space-y-1.5">
                  {activeChapter.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`/api/files/${att.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs hover:bg-[var(--bg-subtle)]"
                    >
                      <span>{att.fileName}</span>
                      <Badge>{att.mimeType.split("/")[1]}</Badge>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
