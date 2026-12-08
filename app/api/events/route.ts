import { NextResponse } from "next/server";
import { RRule } from "rrule";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { detectCalendarConflicts } from "@/lib/ai/scheduler";

const createEventSchema = z.object({
  calendarId: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional(),
  startTime: z.string(),
  endTime: z.string(),
  timezone: z.string().default("Asia/Karachi"),
  isAllDay: z.boolean().default(false),
  location: z.string().max(300).optional(),
  meetingLink: z.string().max(500).optional(),
  recurrenceRule: z.string().max(300).optional(),
  category: z.string().max(60).optional(),
  color: z.string().max(20).optional(),
  notes: z.string().max(5000).optional(),
  reminderMinutesBefore: z.number().int().min(0).max(10080).optional(),
  participants: z
    .array(z.object({ name: z.string().optional(), email: z.string().email() }))
    .optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(req.url);
    const startParam = searchParams.get("start");
    const endParam = searchParams.get("end");

    const rangeStart = startParam ? new Date(startParam) : new Date(Date.now() - 30 * 86400_000);
    const rangeEnd = endParam ? new Date(endParam) : new Date(Date.now() + 60 * 86400_000);

    const events = await prisma.calendarEvent.findMany({
      where: {
        userId: user.id,
        OR: [
          {
            startTime: { lte: rangeEnd },
            endTime: { gte: rangeStart },
          },
          {
            recurrenceRule: { not: null },
            startTime: { lte: rangeEnd },
          },
        ],
      },
      include: {
        calendar: { select: { id: true, name: true, color: true, isVisible: true } },
        participants: true,
        googleMappings: { select: { syncStatus: true, externalEventId: true } },
      },
      orderBy: { startTime: "asc" },
    });

    // Expand recurring events within [rangeStart, rangeEnd] cleanly
    const expanded: Array<(typeof events)[number] & { occurrenceStart?: string; occurrenceEnd?: string; isRecurringInstance?: boolean }> = [];

    for (const ev of events) {
      if (!ev.calendar.isVisible) continue;
      if (!ev.recurrenceRule) {
        expanded.push(ev);
        continue;
      }

      try {
        const cleanRule = ev.recurrenceRule.replace(/^RRULE:/i, "");
        const rule = RRule.fromString(
          `DTSTART:${ev.startTime.toISOString().replace(/[-:]/g, "").split(".")[0]}Z\nRRULE:${cleanRule}`
        );
        const durationMs = ev.endTime.getTime() - ev.startTime.getTime();
        const occurrences = rule.between(rangeStart, rangeEnd, true).slice(0, 60);
        if (occurrences.length === 0) {
          expanded.push(ev);
        } else {
          for (const occ of occurrences) {
            expanded.push({
              ...ev,
              occurrenceStart: occ.toISOString(),
              occurrenceEnd: new Date(occ.getTime() + durationMs).toISOString(),
              isRecurringInstance: true,
            });
          }
        }
      } catch {
        expanded.push(ev);
      }
    }

    return NextResponse.json({ events: expanded });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const parsed = createEventSchema.parse(body);

    const startTime = new Date(parsed.startTime);
    const endTime = new Date(parsed.endTime);
    if (endTime <= startTime && !parsed.isAllDay) {
      return NextResponse.json(
        { error: "End time must be after start time" },
        { status: 400 }
      );
    }

    let calendarId = parsed.calendarId;
    if (calendarId) {
      const owned = await prisma.calendar.findFirst({
        where: { id: calendarId, userId: user.id },
      });
      if (!owned) {
        return NextResponse.json({ error: "Calendar not found" }, { status: 404 });
      }
    } else {
      let defaultCal = await prisma.calendar.findFirst({
        where: { userId: user.id, isDefault: true },
      });
      if (!defaultCal) {
        defaultCal = await prisma.calendar.create({
          data: { userId: user.id, name: "Personal", isDefault: true },
        });
      }
      calendarId = defaultCal.id;
    }

    const conflicts = parsed.isAllDay
      ? []
      : await detectCalendarConflicts({
          userId: user.id,
          startTime,
          endTime,
        });

    const event = await prisma.calendarEvent.create({
      data: {
        userId: user.id,
        calendarId,
        title: parsed.title,
        description: parsed.description,
        startTime,
        endTime,
        timezone: parsed.timezone,
        isAllDay: parsed.isAllDay,
        location: parsed.location,
        meetingLink: parsed.meetingLink,
        recurrenceRule: parsed.recurrenceRule,
        category: parsed.category,
        color: parsed.color,
        notes: parsed.notes,
        participants: parsed.participants
          ? {
              create: parsed.participants.map((p) => ({
                name: p.name,
                email: p.email,
              })),
            }
          : undefined,
      },
      include: {
        calendar: { select: { name: true, color: true } },
        participants: true,
      },
    });

    if (parsed.reminderMinutesBefore !== undefined) {
      const remindAt = new Date(
        startTime.getTime() - parsed.reminderMinutesBefore * 60_000
      );
      await prisma.reminder.create({
        data: {
          userId: user.id,
          targetType: "EVENT",
          targetId: event.id,
          title: `Upcoming event: ${event.title}`,
          remindAt,
        },
      });
    }

    return NextResponse.json({ event, conflicts }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
