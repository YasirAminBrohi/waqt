import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import {
  getUserPreferences,
  handleApiError,
  requireSessionUser,
} from "@/lib/auth/session";
import { getDayBoundsUtc, getTodayDateKey } from "@/lib/utils/date";
import { detectCalendarConflicts } from "@/lib/ai/scheduler";

const saveDailyNoteSchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  content: z.string().max(20000),
  reflection: z.string().max(5000).optional(),
  energy: z.number().int().min(1).max(5).optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date");
    const targetDate = dateParam ? new Date(dateParam) : new Date();
    const dateKey = getTodayDateKey(prefs.timezone);
    const { start, end } = getDayBoundsUtc(targetDate, prefs.timezone);

    const [events, scheduledTasks, unscheduledTasks, studySessions, routines, dailyNote] =
      await Promise.all([
        prisma.calendarEvent.findMany({
          where: {
            userId: user.id,
            startTime: { lt: end },
            endTime: { gt: start },
          },
          include: { calendar: { select: { name: true, color: true } } },
          orderBy: { startTime: "asc" },
        }),
        prisma.task.findMany({
          where: {
            userId: user.id,
            scheduledStart: { gte: start, lte: end },
          },
          orderBy: { scheduledStart: "asc" },
        }),
        prisma.task.findMany({
          where: {
            userId: user.id,
            status: { notIn: ["DONE", "CANCELLED"] },
            scheduledStart: null,
          },
          orderBy: [{ isDailyPriority: "desc" }, { priority: "desc" }, { dueDate: "asc" }],
          take: 30,
        }),
        prisma.studySession.findMany({
          where: {
            userId: user.id,
            plannedStart: { gte: start, lte: end },
          },
          include: { course: { select: { name: true, code: true, color: true } } },
          orderBy: { plannedStart: "asc" },
        }),
        prisma.wellnessRoutine.findMany({
          where: { userId: user.id, isActive: true },
          orderBy: { timeOfDay: "asc" },
        }),
        prisma.dailyNote.findUnique({
          where: { userId_dateKey: { userId: user.id, dateKey: dateParam?.slice(0, 10) || dateKey } },
        }),
      ]);

    // Check conflicts for scheduled tasks
    const conflicts: Record<string, string[]> = {};
    for (const task of scheduledTasks) {
      if (task.scheduledStart && task.scheduledEnd) {
        const overlapping = await detectCalendarConflicts({
          userId: user.id,
          startTime: task.scheduledStart,
          endTime: task.scheduledEnd,
        });
        if (overlapping.length > 0) {
          conflicts[task.id] = overlapping.map((o) => o.title);
        }
      }
    }

    return NextResponse.json({
      dateKey: dateParam?.slice(0, 10) || dateKey,
      preferences: prefs,
      events,
      scheduledTasks,
      unscheduledTasks,
      studySessions,
      routines,
      dailyNote,
      conflicts,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const parsed = saveDailyNoteSchema.parse(body);

    const note = await prisma.dailyNote.upsert({
      where: {
        userId_dateKey: { userId: user.id, dateKey: parsed.dateKey },
      },
      update: {
        content: parsed.content,
        reflection: parsed.reflection,
        energy: parsed.energy,
      },
      create: {
        userId: user.id,
        dateKey: parsed.dateKey,
        content: parsed.content,
        reflection: parsed.reflection,
        energy: parsed.energy,
      },
    });

    return NextResponse.json({ dailyNote: note });
  } catch (error) {
    return handleApiError(error);
  }
}
