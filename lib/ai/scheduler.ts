import { addMinutes } from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import { prisma } from "@/lib/database/prisma";
import { getUserPreferences } from "@/lib/database/preferences";
import { DEFAULT_TIMEZONE, getDayBoundsUtc } from "@/lib/utils/date";

export interface TimeSlot {
  start: string;
  end: string;
  durationMinutes: number;
}

export async function findAvailableSlots(params: {
  userId: string;
  date: Date;
  durationMinutes: number;
}): Promise<TimeSlot[]> {
  const prefs = await getUserPreferences(params.userId);
  const tz = prefs.timezone || DEFAULT_TIMEZONE;
  const buffer = prefs.bufferMinutes ?? 15;
  const workStart = prefs.workStartHour ?? 9;
  const workEnd = prefs.workEndHour ?? 18;

  const { start: dayStartUtc, end: dayEndUtc } = getDayBoundsUtc(params.date, tz);
  const zonedDay = toZonedTime(params.date, tz);

  const windowStartZoned = new Date(zonedDay);
  windowStartZoned.setHours(workStart, 0, 0, 0);
  const windowEndZoned = new Date(zonedDay);
  windowEndZoned.setHours(workEnd, 0, 0, 0);

  const windowStartUtc = fromZonedTime(windowStartZoned, tz);
  const windowEndUtc = fromZonedTime(windowEndZoned, tz);

  // Respect current time if scheduling today
  const now = new Date();
  const effectiveStart = windowStartUtc < now ? now : windowStartUtc;
  if (effectiveStart >= windowEndUtc) return [];

  const [events, scheduledTasks, studySessions] = await Promise.all([
    prisma.calendarEvent.findMany({
      where: {
        userId: params.userId,
        isAllDay: false,
        startTime: { lt: dayEndUtc },
        endTime: { gt: dayStartUtc },
      },
      orderBy: { startTime: "asc" },
    }),
    prisma.task.findMany({
      where: {
        userId: params.userId,
        scheduledStart: { not: null, lt: dayEndUtc },
        scheduledEnd: { not: null, gt: dayStartUtc },
        status: { notIn: ["DONE", "CANCELLED"] },
      },
    }),
    prisma.studySession.findMany({
      where: {
        userId: params.userId,
        plannedStart: { lt: dayEndUtc },
        plannedEnd: { gt: dayStartUtc },
        status: { not: "SKIPPED" },
      },
    }),
  ]);

  type Interval = { start: Date; end: Date };
  const busy: Interval[] = [
    ...events.map((e) => ({
      start: addMinutes(e.startTime, -buffer),
      end: addMinutes(e.endTime, buffer),
    })),
    ...scheduledTasks
      .filter((t) => t.scheduledStart && t.scheduledEnd)
      .map((t) => ({
        start: addMinutes(t.scheduledStart!, -buffer),
        end: addMinutes(t.scheduledEnd!, buffer),
      })),
    ...studySessions.map((s) => ({
      start: addMinutes(s.plannedStart, -buffer),
      end: addMinutes(s.plannedEnd, buffer),
    })),
  ].sort((a, b) => a.start.getTime() - b.start.getTime());

  // Merge overlapping busy intervals
  const merged: Interval[] = [];
  for (const b of busy) {
    const last = merged[merged.length - 1];
    if (!last || b.start > last.end) {
      merged.push({ ...b });
    } else if (b.end > last.end) {
      last.end = b.end;
    }
  }

  const slots: TimeSlot[] = [];
  let cursor = effectiveStart;

  for (const block of merged) {
    if (block.start > cursor) {
      const gapMinutes = Math.floor(
        (block.start.getTime() - cursor.getTime()) / 60_000
      );
      if (gapMinutes >= params.durationMinutes) {
        slots.push({
          start: cursor.toISOString(),
          end: addMinutes(cursor, params.durationMinutes).toISOString(),
          durationMinutes: gapMinutes,
        });
      }
    }
    if (block.end > cursor) {
      cursor = block.end;
    }
  }

  if (windowEndUtc > cursor) {
    const tailMinutes = Math.floor(
      (windowEndUtc.getTime() - cursor.getTime()) / 60_000
    );
    if (tailMinutes >= params.durationMinutes) {
      slots.push({
        start: cursor.toISOString(),
        end: addMinutes(cursor, params.durationMinutes).toISOString(),
        durationMinutes: tailMinutes,
      });
    }
  }

  return slots;
}

export async function detectCalendarConflicts(params: {
  userId: string;
  startTime: Date;
  endTime: Date;
  excludeEventId?: string;
}) {
  const conflicts = await prisma.calendarEvent.findMany({
    where: {
      userId: params.userId,
      isAllDay: false,
      ...(params.excludeEventId ? { id: { not: params.excludeEventId } } : {}),
      startTime: { lt: params.endTime },
      endTime: { gt: params.startTime },
    },
    select: {
      id: true,
      title: true,
      startTime: true,
      endTime: true,
    },
  });

  return conflicts;
}
