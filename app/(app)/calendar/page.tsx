"use client";

import * as React from "react";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Trash2,
  MapPin,
  Clock,
  AlertTriangle,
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

type CalendarView = "day" | "week" | "month" | "agenda" | "year";

interface CalendarItem {
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  isVisible: boolean;
  externalCalendarId: string | null;
}

interface EventItem {
  id: string;
  calendarId: string;
  title: string;
  description: string | null;
  startTime: string;
  endTime: string;
  occurrenceStart?: string;
  occurrenceEnd?: string;
  isAllDay: boolean;
  location: string | null;
  meetingLink: string | null;
  recurrenceRule: string | null;
  color: string | null;
  notes: string | null;
  source: string;
  calendar: { id: string; name: string; color: string; isVisible: boolean };
}

const HOURS = Array.from({ length: 16 }, (_, i) => i + 7); // 7am-10pm

export default function CalendarPage() {
  const [view, setView] = React.useState<CalendarView>("week");
  const [cursorDate, setCursorDate] = React.useState(new Date());
  const [calendars, setCalendars] = React.useState<CalendarItem[]>([]);
  const [events, setEvents] = React.useState<EventItem[]>([]);
  const [syncing, setSyncing] = React.useState(false);
  const [syncMsg, setSyncMsg] = React.useState("");

  // Event modal state
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [calendarId, setCalendarId] = React.useState("");
  const [startLocal, setStartLocal] = React.useState("");
  const [endLocal, setEndLocal] = React.useState("");
  const [isAllDay, setIsAllDay] = React.useState(false);
  const [location, setLocation] = React.useState("");
  const [recurrence, setRecurrence] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [reminderMin, setReminderMin] = React.useState("120");
  const [conflicts, setConflicts] = React.useState<string[]>([]);
  const [dragEventId, setDragEventId] = React.useState<string | null>(null);

  // New calendar modal
  const [newCalName, setNewCalName] = React.useState("");
  const [newCalColor, setNewCalColor] = React.useState("#0D9488");

  const load = React.useCallback(async () => {
    const start = subMonths(startOfMonth(cursorDate), 1).toISOString();
    const end = addMonths(endOfMonth(cursorDate), 2).toISOString();
    const [calRes, evRes] = await Promise.all([
      fetch("/api/calendars"),
      fetch(`/api/events?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`),
    ]);
    if (calRes.ok) {
      const c = await calRes.json();
      setCalendars(c.calendars ?? []);
      if (!calendarId && c.calendars?.length > 0) {
        setCalendarId(c.calendars[0].id);
      }
    }
    if (evRes.ok) {
      const e = await evRes.json();
      setEvents(e.events ?? []);
    }
  }, [cursorDate, calendarId]);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  function openNewEvent(date: Date, hour = 10) {
    const s = new Date(date);
    s.setHours(hour, 0, 0, 0);
    const e = new Date(s.getTime() + 60 * 60_000);
    setEditingId(null);
    setTitle("");
    setStartLocal(toDateTimeLocal(s));
    setEndLocal(toDateTimeLocal(e));
    setIsAllDay(false);
    setLocation("");
    setRecurrence("");
    setNotes("");
    setReminderMin("120");
    setConflicts([]);
    setModalOpen(true);
  }

  function openEditEvent(ev: EventItem) {
    setEditingId(ev.id);
    setTitle(ev.title);
    setCalendarId(ev.calendarId);
    setStartLocal(toDateTimeLocal(new Date(ev.startTime)));
    setEndLocal(toDateTimeLocal(new Date(ev.endTime)));
    setIsAllDay(ev.isAllDay);
    setLocation(ev.location ?? "");
    setRecurrence(ev.recurrenceRule ?? "");
    setNotes(ev.notes ?? "");
    setReminderMin("120");
    setConflicts([]);
    setModalOpen(true);
  }

  async function saveEvent(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      calendarId: calendarId || undefined,
      title,
      startTime: new Date(startLocal).toISOString(),
      endTime: new Date(endLocal).toISOString(),
      isAllDay,
      location: location || undefined,
      recurrenceRule: recurrence || undefined,
      notes: notes || undefined,
      reminderMinutesBefore: Number(reminderMin),
    };

    const res = await fetch(editingId ? `/api/events/${editingId}` : "/api/events", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.conflicts?.length > 0) {
        setConflicts(json.conflicts.map((c: { title: string }) => c.title));
      } else {
        setModalOpen(false);
      }
      window.dispatchEvent(new Event("waqt:refresh-notifications"));
      await load();
    }
  }

  async function deleteEvent() {
    if (!editingId) return;
    await fetch(`/api/events/${editingId}`, { method: "DELETE" });
    setModalOpen(false);
    window.dispatchEvent(new Event("waqt:refresh-notifications"));
    await load();
  }

  async function rescheduleEventToDate(eventId: string, targetDate: Date, hour?: number) {
    const ev = events.find((item) => item.id === eventId);
    if (!ev) return;
    const oldStart = new Date(ev.startTime);
    const duration = new Date(ev.endTime).getTime() - oldStart.getTime();
    const nextStart = new Date(targetDate);
    nextStart.setHours(hour ?? oldStart.getHours(), oldStart.getMinutes(), 0, 0);
    const nextEnd = new Date(nextStart.getTime() + duration);
    await fetch(`/api/events/${eventId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        startTime: nextStart.toISOString(),
        endTime: nextEnd.toISOString(),
      }),
    });
    await load();
  }

  async function toggleCalendarVisibility(cal: CalendarItem) {
    await fetch("/api/calendars", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cal.id, isVisible: !cal.isVisible }),
    });
    await load();
  }

  async function createCalendar(e: React.FormEvent) {
    e.preventDefault();
    if (!newCalName.trim()) return;
    await fetch("/api/calendars", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCalName.trim(), color: newCalColor }),
    });
    setNewCalName("");
    await load();
  }

  async function syncGoogle() {
    setSyncing(true);
    setSyncMsg("");
    try {
      const res = await fetch("/api/integrations/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_calendar" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSyncMsg(json.error || "Connect Google in Settings first.");
      } else {
        setSyncMsg(
          `Synced: ${json.summary.imported} imported, ${json.summary.pushed} pushed`
        );
        await load();
      }
    } finally {
      setSyncing(false);
    }
  }

  function stepCursor(dir: -1 | 1) {
    if (view === "day") setCursorDate((d) => (dir === 1 ? addDays(d, 1) : subDays(d, 1)));
    else if (view === "week")
      setCursorDate((d) => (dir === 1 ? addDays(d, 7) : subDays(d, 7)));
    else if (view === "year")
      setCursorDate((d) => (dir === 1 ? addMonths(d, 12) : subMonths(d, 12)));
    else setCursorDate((d) => (dir === 1 ? addMonths(d, 1) : subMonths(d, 1)));
  }

  const weekStart = startOfWeek(cursorDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const monthStart = startOfMonth(cursorDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 1 });
  const monthDays: Date[] = [];
  let cur = gridStart;
  while (cur <= gridEnd) {
    monthDays.push(cur);
    cur = addDays(cur, 1);
  }

  const getEventsForDay = (day: Date) =>
    events.filter((ev) =>
      isSameDay(new Date(ev.occurrenceStart || ev.startTime), day)
    );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-[var(--accent)]" />
            Calendar
          </h1>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" onClick={() => stepCursor(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCursorDate(new Date())}
            >
              Today
            </Button>
            <Button variant="outline" size="icon-sm" onClick={() => stepCursor(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <span className="text-sm font-medium">
            {view === "year"
              ? format(cursorDate, "yyyy")
              : format(cursorDate, "MMMM yyyy")}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            {(["day", "week", "month", "agenda", "year"] as CalendarView[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                  view === v
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <Button variant="outline" size="sm" onClick={syncGoogle} disabled={syncing}>
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync Google
          </Button>
          <Button size="sm" onClick={() => openNewEvent(cursorDate, 10)}>
            <Plus className="h-3.5 w-3.5" />
            New Event
          </Button>
        </div>
      </div>

      {syncMsg && (
        <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          {syncMsg}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Calendars Sidebar */}
        <Card className="lg:col-span-3 h-fit">
          <CardHeader>
            <CardTitle>Calendars</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              {calendars.map((cal) => (
                <label
                  key={cal.id}
                  className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={cal.isVisible}
                      onChange={() => toggleCalendarVisibility(cal)}
                      className="rounded"
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: cal.color }}
                    />
                    <span className="font-medium">{cal.name}</span>
                  </span>
                  {cal.externalCalendarId && (
                    <Badge variant="outline" className="text-[10px]">
                      Google
                    </Badge>
                  )}
                </label>
              ))}
            </div>

            <form
              onSubmit={createCalendar}
              className="pt-2 border-t border-[var(--border-subtle)] flex items-center gap-1.5"
            >
              <Input
                value={newCalName}
                onChange={(e) => setNewCalName(e.target.value)}
                placeholder="New calendar..."
                className="h-8 text-xs"
              />
              <input
                type="color"
                value={newCalColor}
                onChange={(e) => setNewCalColor(e.target.value)}
                className="h-8 w-8 rounded border border-[var(--border-subtle)] bg-transparent cursor-pointer"
              />
              <Button type="submit" size="icon-sm" variant="secondary">
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Main Calendar Canvas */}
        <Card className="lg:col-span-9 overflow-hidden">
          {view === "month" && (
            <div>
              <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-center text-[11px] font-medium text-[var(--text-muted)] py-2">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-subtle)]">
                {monthDays.map((day) => {
                  const dayEvents = getEventsForDay(day);
                  const isToday = isSameDay(day, new Date());
                  return (
                    <div
                      key={day.toISOString()}
                      onClick={() => openNewEvent(day, 10)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.stopPropagation();
                        if (dragEventId) {
                          rescheduleEventToDate(dragEventId, day);
                          setDragEventId(null);
                        }
                      }}
                      className={`min-h-[96px] p-1.5 cursor-pointer hover:bg-[var(--bg-subtle)]/40 ${
                        !isSameMonth(day, cursorDate) ? "opacity-45" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] tabular-nums ${
                            isToday
                              ? "bg-[var(--accent)] text-white font-semibold"
                              : "text-[var(--text-secondary)]"
                          }`}
                        >
                          {format(day, "d")}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <div
                            key={`${ev.id}-${ev.occurrenceStart || ev.startTime}`}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              setDragEventId(ev.id);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditEvent(ev);
                            }}
                            className="truncate rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
                            style={{ backgroundColor: ev.color || ev.calendar.color }}
                          >
                            {ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 3 && (
                          <span className="text-[10px] text-[var(--text-muted)]">
                            +{dayEvents.length - 3} more
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(view === "week" || view === "day") && (
            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                <div
                  className={`grid border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-medium py-2 ${
                    view === "day" ? "grid-cols-[64px_1fr]" : "grid-cols-[64px_repeat(7,1fr)]"
                  }`}
                >
                  <div />
                  {(view === "day" ? [cursorDate] : weekDays).map((d) => (
                    <div key={d.toISOString()} className="text-center">
                      <span className="text-[11px] text-[var(--text-muted)] block">
                        {format(d, "EEE")}
                      </span>
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums ${
                          isSameDay(d, new Date())
                            ? "bg-[var(--accent)] text-white"
                            : ""
                        }`}
                      >
                        {format(d, "d")}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      className={`grid min-h-[48px] ${
                        view === "day"
                          ? "grid-cols-[64px_1fr]"
                          : "grid-cols-[64px_repeat(7,1fr)]"
                      }`}
                    >
                      <div className="px-2 py-1 text-[10px] font-mono text-[var(--text-muted)] border-r border-[var(--border-subtle)]">
                        {hour > 12 ? `${hour - 12} PM` : hour === 12 ? "12 PM" : `${hour} AM`}
                      </div>
                      {(view === "day" ? [cursorDate] : weekDays).map((d) => {
                        const slotEvents = getEventsForDay(d).filter(
                          (ev) =>
                            new Date(ev.occurrenceStart || ev.startTime).getHours() ===
                            hour
                        );
                        return (
                          <div
                            key={d.toISOString()}
                            onClick={() => openNewEvent(d, hour)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.stopPropagation();
                              if (dragEventId) {
                                rescheduleEventToDate(dragEventId, d, hour);
                                setDragEventId(null);
                              }
                            }}
                            className="border-r border-[var(--border-subtle)] p-1 space-y-1 hover:bg-[var(--bg-subtle)]/50 cursor-pointer"
                          >
                            {slotEvents.map((ev) => (
                              <div
                                key={`${ev.id}-${ev.occurrenceStart || ev.startTime}`}
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  setDragEventId(ev.id);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditEvent(ev);
                                }}
                                className="rounded px-1.5 py-1 text-[11px] font-medium text-white truncate shadow-xs"
                                style={{ backgroundColor: ev.color || ev.calendar.color }}
                              >
                                {ev.title}
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {view === "agenda" && (
            <CardContent className="space-y-2.5">
              {events.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                  No events in this period.
                </p>
              ) : (
                events.map((ev) => (
                  <div
                    key={`${ev.id}-${ev.occurrenceStart || ev.startTime}`}
                    onClick={() => openEditEvent(ev)}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-3 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: ev.color || ev.calendar.color }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{ev.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-2">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {format(
                              new Date(ev.occurrenceStart || ev.startTime),
                              "dd/MM/yyyy h:mm a"
                            )}
                          </span>
                          {ev.location && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {ev.location}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <Badge>{ev.calendar.name}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          )}

          {view === "year" && (
            <CardContent className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {Array.from({ length: 12 }, (_, m) => {
                const mDate = new Date(cursorDate.getFullYear(), m, 1);
                const count = events.filter((ev) =>
                  isSameMonth(new Date(ev.occurrenceStart || ev.startTime), mDate)
                ).length;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setCursorDate(mDate);
                      setView("month");
                    }}
                    className="rounded-lg border border-[var(--border-subtle)] p-3 text-left hover:border-[var(--accent)] cursor-pointer"
                  >
                    <p className="text-xs font-semibold">{format(mDate, "MMMM")}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      {count} event(s)
                    </p>
                  </button>
                );
              })}
            </CardContent>
          )}
        </Card>
      </div>

      {/* Create / Edit Event Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Event" : "New Event"}</DialogTitle>
          </DialogHeader>

          {conflicts.length > 0 && (
            <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Event saved, but overlaps with: {conflicts.join(", ")}
            </div>
          )}

          <form onSubmit={saveEvent} className="space-y-3">
            <div>
              <Label>Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event title"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label>Start</Label>
                <Input
                  type="datetime-local"
                  value={startLocal}
                  onChange={(e) => setStartLocal(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>End</Label>
                <Input
                  type="datetime-local"
                  value={endLocal}
                  onChange={(e) => setEndLocal(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label>Calendar</Label>
                <Select
                  value={calendarId}
                  onChange={(e) => setCalendarId(e.target.value)}
                >
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Recurrence</Label>
                <Select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value)}
                >
                  <option value="">Does not repeat</option>
                  <option value="FREQ=DAILY">Daily</option>
                  <option value="FREQ=WEEKLY">Weekly</option>
                  <option value="FREQ=MONTHLY">Monthly</option>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="all-day"
                type="checkbox"
                checked={isAllDay}
                onChange={(e) => setIsAllDay(e.target.checked)}
              />
              <label htmlFor="all-day" className="text-xs text-[var(--text-secondary)]">
                All-day event
              </label>
            </div>

            <div>
              <Label>Location</Label>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Room, address, or meeting link"
              />
            </div>

            <div>
              <Label>Notification Reminder</Label>
              <Select
                value={reminderMin}
                onChange={(e) => setReminderMin(e.target.value)}
              >
                <option value="120">2 hours before (Default)</option>
                <option value="60">1 hour before</option>
                <option value="30">30 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="0">At start time</option>
                <option value="1440">1 day before</option>
              </Select>
            </div>

            <div>
              <Label>Event Notes</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {editingId ? (
                <Button type="button" variant="destructive" size="sm" onClick={deleteEvent}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              ) : (
                <div />
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">Save Event</Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function toDateTimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}
