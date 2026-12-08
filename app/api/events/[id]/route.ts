import { NextResponse } from "next/server";
import { SyncStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { detectCalendarConflicts } from "@/lib/ai/scheduler";
import {
  cancelTargetReminders,
  upsertTargetReminder,
} from "@/lib/notifications/service";

const updateEventSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(5000).nullable().optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  isAllDay: z.boolean().optional(),
  location: z.string().max(300).nullable().optional(),
  meetingLink: z.string().max(500).nullable().optional(),
  recurrenceRule: z.string().max(300).nullable().optional(),
  category: z.string().max(60).nullable().optional(),
  color: z.string().max(20).nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  calendarId: z.string().uuid().optional(),
  reminderMinutesBefore: z.number().int().min(0).max(10080).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateEventSchema.parse(body);

    const existing = await prisma.calendarEvent.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const startTime = parsed.startTime
      ? new Date(parsed.startTime)
      : existing.startTime;
    const endTime = parsed.endTime ? new Date(parsed.endTime) : existing.endTime;

    const conflicts =
      parsed.isAllDay ?? existing.isAllDay
        ? []
        : await detectCalendarConflicts({
            userId: user.id,
            startTime,
            endTime,
            excludeEventId: existing.id,
          });

    const {
      reminderMinutesBefore,
      startTime: _ignoredStart,
      endTime: _ignoredEnd,
      ...updateData
    } = parsed;

    const event = await prisma.calendarEvent.update({
      where: { id: existing.id },
      data: {
        ...updateData,
        startTime,
        endTime,
      },
      include: {
        calendar: { select: { name: true, color: true } },
        participants: true,
      },
    });

    // Mark mapped Google event for push on next sync
    await prisma.googleCalendarMapping.updateMany({
      where: { eventId: existing.id },
      data: { syncStatus: SyncStatus.PENDING_PUSH },
    });

    await upsertTargetReminder({
      userId: user.id,
      targetType: "EVENT",
      targetId: event.id,
      title: `Upcoming event: ${event.title}`,
      dueAt: startTime,
      reminderMinutesBefore,
    });

    return NextResponse.json({ event, conflicts });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;

    const existing = await prisma.calendarEvent.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    await cancelTargetReminders(user.id, "EVENT", existing.id);
    await prisma.calendarEvent.delete({ where: { id: existing.id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
