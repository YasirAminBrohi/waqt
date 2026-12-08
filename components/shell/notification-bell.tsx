"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, Check, Clock, Plus, Trash2, BellRing, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  category: string;
  isRead: boolean;
  linkUrl: string | null;
  createdAt: string;
}

interface ReminderItem {
  id: string;
  targetType: string;
  title: string;
  remindAt: string;
  status: string;
}

export function NotificationBell() {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<NotificationItem[]>([]);
  const [reminders, setReminders] = React.useState<ReminderItem[]>([]);
  const [toasts, setToasts] = React.useState<NotificationItem[]>([]);
  const [tab, setTab] = React.useState<"inbox" | "reminders">("inbox");

  // Custom reminder form (defaults to 2h before deadline)
  const [remTitle, setRemTitle] = React.useState("");
  const [remDueAt, setRemDueAt] = React.useState("");
  const [remLeadMin, setRemLeadMin] = React.useState("120");
  const [supportsNotifications, setSupportsNotifications] = React.useState(false);
  const [browserPerm, setBrowserPerm] = React.useState<string>("default");

  const seenIdsRef = React.useRef<Set<string>>(new Set());
  const initializedRef = React.useRef(false);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) {
        const data = await res.json();
        const nextItems = (data.notifications ?? []) as NotificationItem[];
        setItems(nextItems);
        setReminders((data.reminders ?? []) as ReminderItem[]);

        const newlyArrived = initializedRef.current
          ? nextItems.filter((n) => !n.isRead && !seenIdsRef.current.has(n.id))
          : [];

        if (newlyArrived.length > 0) {
          setToasts((prev) => [...newlyArrived.slice(0, 3), ...prev].slice(0, 3));
          for (const n of newlyArrived) {
            setTimeout(() => {
              setToasts((prev) => prev.filter((t) => t.id !== n.id));
            }, 8000);
          }

          if (
            typeof window !== "undefined" &&
            "Notification" in window &&
            window.Notification.permission === "granted"
          ) {
            for (const n of newlyArrived) {
              new window.Notification(`WAQT · ${n.title}`, {
                body: n.body || "Upcoming reminder",
              });
            }
          }
        }
        seenIdsRef.current = new Set(nextItems.map((n) => n.id));
        initializedRef.current = true;
      }
    } catch {
      // Ignore network hiccup
    }
  }, []);

  React.useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      void Promise.resolve().then(() => {
        setSupportsNotifications(true);
        setBrowserPerm(window.Notification.permission);
      });
    }
    void Promise.resolve().then(() => load());
    const interval = setInterval(() => {
      void load();
    }, 15_000);
    const onRefresh = () => {
      void load();
    };
    window.addEventListener("focus", onRefresh);
    window.addEventListener("waqt:refresh-notifications", onRefresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onRefresh);
      window.removeEventListener("waqt:refresh-notifications", onRefresh);
    };
  }, [load]);

  const unreadCount = items.filter((i) => !i.isRead).length;

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    setItems((prev) => prev.map((i) => ({ ...i, isRead: true })));
  }

  async function enableBrowserNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await window.Notification.requestPermission();
    setBrowserPerm(perm);
  }

  async function addCustomReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!remTitle.trim() || !remDueAt) return;
    const res = await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: remTitle.trim(),
        dueAt: new Date(remDueAt).toISOString(),
        reminderMinutesBefore: Number(remLeadMin),
      }),
    });
    if (res.ok) {
      setRemTitle("");
      setRemDueAt("");
      setRemLeadMin("120");
      await load();
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => {
          setOpen(true);
          void load();
        }}
        className="relative"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--accent)]" />
        )}
      </Button>

      {/* In-app live reminder toast stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-surface)] p-3 shadow-lg flex items-start justify-between gap-2"
            >
              <Link
                href={t.linkUrl || "/"}
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                className="min-w-0 flex-1"
              >
                <p className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <BellRing className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
                  <span className="truncate">{t.title}</span>
                </p>
                {t.body && (
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    {t.body}
                  </p>
                )}
              </Link>
              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                aria-label="Dismiss alert"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader className="flex flex-row items-center justify-between pr-6 gap-2">
            <DialogTitle>Notifications &amp; Reminders</DialogTitle>
            <div className="flex items-center gap-1.5">
              {supportsNotifications && browserPerm !== "granted" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={enableBrowserNotifications}
                >
                  <BellRing className="h-3.5 w-3.5" />
                  Enable Alerts
                </Button>
              )}
              {unreadCount > 0 && (
                <Button variant="ghost" size="sm" onClick={markAllRead}>
                  <Check className="h-3.5 w-3.5" />
                  Mark all read
                </Button>
              )}
            </div>
          </DialogHeader>

          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("inbox")}
              className={`flex-1 rounded-md py-1.5 font-medium cursor-pointer ${
                tab === "inbox"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Notifications ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("reminders")}
              className={`flex-1 rounded-md py-1.5 font-medium cursor-pointer ${
                tab === "reminders"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Scheduled Reminders ({reminders.length})
            </button>
          </div>

          {tab === "inbox" ? (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {items.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  You are completely caught up.
                </p>
              ) : (
                items.map((n) => (
                  <Link
                    key={n.id}
                    href={n.linkUrl || "/"}
                    onClick={() => setOpen(false)}
                    className={`block rounded-lg border p-3 transition-colors ${
                      n.isRead
                        ? "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                        : "border-[var(--accent)]/30 bg-[var(--accent-soft)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        {n.title}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {n.category}
                      </span>
                    </div>
                    {n.body && (
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {n.body}
                      </p>
                    )}
                  </Link>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <form
                onSubmit={addCustomReminder}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5"
              >
                <Input
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="Deadline or reminder title..."
                  className="sm:col-span-12"
                  required
                />
                <Input
                  type="datetime-local"
                  value={remDueAt}
                  onChange={(e) => setRemDueAt(e.target.value)}
                  className="sm:col-span-6"
                  required
                />
                <Select
                  value={remLeadMin}
                  onChange={(e) => setRemLeadMin(e.target.value)}
                  className="sm:col-span-4"
                >
                  <option value="120">2h before (Default)</option>
                  <option value="60">1h before</option>
                  <option value="30">30m before</option>
                  <option value="15">15m before</option>
                  <option value="0">At deadline</option>
                  <option value="1440">1 day before</option>
                </Select>
                <Button type="submit" size="sm" className="sm:col-span-2">
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </form>

              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {reminders.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                    No upcoming reminders scheduled. All new events, tasks, assignments, meetings, and deadlines default to 2h before due time.
                  </p>
                ) : (
                  reminders.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate">{r.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                          <Clock className="h-3 w-3" />
                          Alerts at{" "}
                          {new Date(r.remindAt).toLocaleString("en-GB", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: true,
                          })}{" "}
                          · {r.targetType}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/notifications?reminderId=${r.id}`, {
                            method: "DELETE",
                          });
                          await load();
                        }}
                        className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
