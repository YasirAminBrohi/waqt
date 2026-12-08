import { NextResponse } from "next/server";
import { GoalHorizon, GoalStatus, HabitFrequency } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import {
  getUserPreferences,
  handleApiError,
  requireSessionUser,
} from "@/lib/auth/session";
import { getTodayDateKey } from "@/lib/utils/date";
import { upsertTargetReminder } from "@/lib/notifications/service";

const postSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("goal"),
    title: z.string().trim().min(1).max(200),
    description: z.string().optional(),
    horizon: z.nativeEnum(GoalHorizon).default(GoalHorizon.MONTHLY),
    targetValue: z.number().positive().default(100),
    currentValue: z.number().min(0).default(0),
    unit: z.string().default("%"),
    targetDate: z.string().nullable().optional(),
  }),
  z.object({
    kind: z.literal("habit"),
    name: z.string().trim().min(1).max(160),
    description: z.string().optional(),
    frequency: z.nativeEnum(HabitFrequency).default(HabitFrequency.DAILY),
    targetCount: z.number().int().min(1).default(1),
    color: z.string().default("#4F46E5"),
  }),
  z.object({
    kind: z.literal("toggle_habit"),
    habitId: z.string().uuid(),
    dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
]);

export async function GET() {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    const todayKey = getTodayDateKey(prefs.timezone);

    const [goals, habits] = await Promise.all([
      prisma.goal.findMany({
        where: { userId: user.id },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      }),
      prisma.habit.findMany({
        where: { userId: user.id },
        include: {
          entries: {
            orderBy: { dateKey: "desc" },
            take: 30,
          },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return NextResponse.json({ todayKey, goals, habits });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    const parsed = postSchema.parse(await req.json());

    if (parsed.kind === "goal") {
      const goal = await prisma.goal.create({
        data: {
          userId: user.id,
          title: parsed.title,
          description: parsed.description,
          horizon: parsed.horizon,
          targetValue: parsed.targetValue,
          currentValue: parsed.currentValue,
          unit: parsed.unit,
          targetDate: parsed.targetDate ? new Date(parsed.targetDate) : null,
        },
      });
      if (goal.targetDate) {
        await upsertTargetReminder({
          userId: user.id,
          targetType: "GOAL",
          targetId: goal.id,
          title: `Goal target: ${goal.title}`,
          dueAt: goal.targetDate,
        });
      }
      return NextResponse.json({ goal }, { status: 201 });
    }

    if (parsed.kind === "habit") {
      const habit = await prisma.habit.create({
        data: {
          userId: user.id,
          name: parsed.name,
          description: parsed.description,
          frequency: parsed.frequency,
          targetCount: parsed.targetCount,
          color: parsed.color,
        },
      });
      return NextResponse.json({ habit }, { status: 201 });
    }

    const habit = await prisma.habit.findFirst({
      where: { id: parsed.habitId, userId: user.id },
    });
    if (!habit) {
      return NextResponse.json({ error: "Habit not found" }, { status: 404 });
    }

    const dateKey = parsed.dateKey || getTodayDateKey(prefs.timezone);
    const existingEntry = await prisma.habitEntry.findUnique({
      where: { habitId_dateKey: { habitId: habit.id, dateKey } },
    });

    if (existingEntry) {
      await prisma.habitEntry.delete({ where: { id: existingEntry.id } });
    } else {
      await prisma.habitEntry.create({
        data: {
          userId: user.id,
          habitId: habit.id,
          dateKey,
          count: habit.targetCount,
          completed: true,
        },
      });
    }

    // Recompute streak based on recent consecutive entries
    const entries = await prisma.habitEntry.findMany({
      where: { habitId: habit.id, completed: true },
      orderBy: { dateKey: "desc" },
      take: 90,
    });
    const streak = entries.length;
    const longest = Math.max(habit.longestStreak, streak);

    const updated = await prisma.habit.update({
      where: { id: habit.id },
      data: { currentStreak: streak, longestStreak: longest },
      include: { entries: { orderBy: { dateKey: "desc" }, take: 30 } },
    });

    return NextResponse.json({ habit: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = z
      .object({
        kind: z.literal("goal"),
        id: z.string().uuid(),
        currentValue: z.number().min(0).optional(),
        status: z.nativeEnum(GoalStatus).optional(),
      })
      .parse(await req.json());

    const existing = await prisma.goal.findFirst({
      where: { id: body.id, userId: user.id },
    });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const goal = await prisma.goal.update({
      where: { id: existing.id },
      data: {
        currentValue: body.currentValue ?? existing.currentValue,
        status: body.status ?? existing.status,
      },
    });
    return NextResponse.json({ goal });
  } catch (error) {
    return handleApiError(error);
  }
}
