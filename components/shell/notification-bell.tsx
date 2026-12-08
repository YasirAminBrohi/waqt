"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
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

export function NotificationBell() {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<NotificationItem[]>([]);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) {
        const data = await res.json();
        setItems(data.notifications ?? []);
      }
    } catch {
      // Ignore network hiccup
    }
  }, []);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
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

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => {
          setOpen(true);
          load();
        }}
        className="relative"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--accent)]" />
        )}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader className="flex flex-row items-center justify-between pr-6">
            <DialogTitle>Notifications & Reminders</DialogTitle>
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onClick={markAllRead}>
                <Check className="h-3.5 w-3.5" />
                Mark all read
              </Button>
            )}
          </DialogHeader>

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
        </DialogContent>
      </Dialog>
    </>
  );
}
