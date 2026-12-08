"use client";

import * as React from "react";
import {
  Users,
  Plus,
  CheckCircle2,
  Circle,
  MapPin,
  Video,
  ListTodo,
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

interface MeetingRecord {
  id: string;
  title: string;
  type: string;
  startTime: string;
  endTime: string;
  location: string | null;
  meetingLink: string | null;
  notes: string | null;
  agendaItems: Array<{ id: string; title: string; isCompleted: boolean }>;
  decisions: Array<{ id: string; summary: string; owner: string | null }>;
  followUpTasks: Array<{ id: string; title: string; status: string }>;
}

export default function MeetingsPage() {
  const [meetings, setMeetings] = React.useState<MeetingRecord[]>([]);
  const [selected, setSelected] = React.useState<MeetingRecord | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);

  // Create form
  const [title, setTitle] = React.useState("");
  const [type, setType] = React.useState("PROFESSIONAL");
  const [startTime, setStartTime] = React.useState("");
  const [endTime, setEndTime] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [meetingLink, setMeetingLink] = React.useState("");

  // Detail inputs
  const [agendaInput, setAgendaInput] = React.useState("");
  const [decisionInput, setDecisionInput] = React.useState("");
  const [followUpInput, setFollowUpInput] = React.useState("");
  const [notesInput, setNotesInput] = React.useState("");

  const load = React.useCallback(async () => {
    const res = await fetch("/api/meetings");
    if (res.ok) {
      const json = await res.json();
      const list = (json.meetings ?? []) as MeetingRecord[];
      setMeetings(list);
      if (selected) {
        const found = list.find((m) => m.id === selected.id);
        if (found) setSelected(found);
      }
    }
  }, [selected]);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createMeeting(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        type,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        location: location || undefined,
        meetingLink: meetingLink || undefined,
      }),
    });
    if (res.ok) {
      setTitle("");
      setCreateOpen(false);
      await load();
    }
  }

  async function patchMeeting(id: string, body: Record<string, unknown>) {
    await fetch(`/api/meetings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Users className="h-5 w-5 text-[var(--accent)]" />
            Meetings & Events
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Agendas, decisions, meeting notes, and direct follow-up task creation.
          </p>
        </div>

        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          New Meeting
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Scheduled Meetings</CardTitle>
            <Badge>{meetings.length}</Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {meetings.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                No meetings recorded yet.
              </p>
            ) : (
              meetings.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelected(m);
                    setNotesInput(m.notes ?? "");
                  }}
                  className={`w-full rounded-lg border p-3 text-left cursor-pointer ${
                    selected?.id === m.id
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{m.title}</span>
                    <Badge>{m.type}</Badge>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    {new Date(m.startTime).toLocaleString()}
                  </p>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          {selected ? (
            <CardContent className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">{selected.title}</h2>
                  <div className="flex flex-wrap gap-3 text-xs text-[var(--text-muted)] mt-1">
                    {selected.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {selected.location}
                      </span>
                    )}
                    {selected.meetingLink && (
                      <a
                        href={selected.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[var(--accent)] hover:underline"
                      >
                        <Video className="h-3.5 w-3.5" />
                        Join Link
                      </a>
                    )}
                  </div>
                </div>
                <Badge variant="accent">{selected.type}</Badge>
              </div>

              {/* Agenda */}
              <div className="space-y-2">
                <Label>Agenda</Label>
                {selected.agendaItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      patchMeeting(selected.id, { toggleAgendaId: item.id })
                    }
                    className="w-full flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-left cursor-pointer"
                  >
                    {item.isCompleted ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    )}
                    <span className={item.isCompleted ? "line-through opacity-60" : ""}>
                      {item.title}
                    </span>
                  </button>
                ))}
                <div className="flex gap-2">
                  <Input
                    value={agendaInput}
                    onChange={(e) => setAgendaInput(e.target.value)}
                    placeholder="Add agenda item..."
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      if (!agendaInput.trim()) return;
                      await patchMeeting(selected.id, {
                        addAgendaTitle: agendaInput.trim(),
                      });
                      setAgendaInput("");
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>

              {/* Decisions & Action Items */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Decisions</Label>
                  {selected.decisions.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-lg bg-[var(--bg-subtle)] p-2 text-xs"
                    >
                      {d.summary}
                    </div>
                  ))}
                  <div className="flex gap-1.5">
                    <Input
                      value={decisionInput}
                      onChange={(e) => setDecisionInput(e.target.value)}
                      placeholder="Log decision..."
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        if (!decisionInput.trim()) return;
                        await patchMeeting(selected.id, {
                          addDecision: { summary: decisionInput.trim() },
                        });
                        setDecisionInput("");
                      }}
                    >
                      Log
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-1">
                    <ListTodo className="h-3.5 w-3.5" />
                    Follow-up Tasks
                  </Label>
                  {selected.followUpTasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] p-2 text-xs"
                    >
                      <span>{t.title}</span>
                      <Badge>{t.status}</Badge>
                    </div>
                  ))}
                  <div className="flex gap-1.5">
                    <Input
                      value={followUpInput}
                      onChange={(e) => setFollowUpInput(e.target.value)}
                      placeholder="Create follow-up task..."
                    />
                    <Button
                      size="sm"
                      onClick={async () => {
                        if (!followUpInput.trim()) return;
                        await patchMeeting(selected.id, {
                          addFollowUpTaskTitle: followUpInput.trim(),
                        });
                        setFollowUpInput("");
                      }}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-2">
                <Label>Meeting Notes</Label>
                <Textarea
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  rows={4}
                />
                <Button
                  size="sm"
                  onClick={() => patchMeeting(selected.id, { notes: notesInput })}
                >
                  Save Notes
                </Button>
              </div>
            </CardContent>
          ) : (
            <CardContent className="py-20 text-center text-xs text-[var(--text-muted)]">
              Select a meeting to manage its agenda, decisions, and follow-up tasks.
            </CardContent>
          )}
        </Card>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Meeting or Event</DialogTitle>
          </DialogHeader>
          <form onSubmit={createMeeting} className="space-y-3">
            <div>
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="PROFESSIONAL">Professional</option>
                <option value="UNIVERSITY">University</option>
                <option value="MEETUP">Meetup</option>
                <option value="CONFERENCE">Conference</option>
                <option value="HACKATHON">Hackathon</option>
                <option value="APPOINTMENT">Appointment</option>
                <option value="SOCIAL">Social</option>
                <option value="DEADLINE">Deadline</option>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Start</Label>
                <Input
                  type="datetime-local"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>End</Label>
                <Input
                  type="datetime-local"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
            </div>
            <div>
              <Label>Location</Label>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div>
              <Label>Meeting Link</Label>
              <Input
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="https://meet.google.com/..."
              />
            </div>
            <Button type="submit" className="w-full">
              Create & Sync to Calendar
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
