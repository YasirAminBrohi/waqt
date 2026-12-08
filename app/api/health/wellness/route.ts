import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import {
  getUserPreferences,
  handleApiError,
  requireSessionUser,
} from "@/lib/auth/session";
import { getTodayDateKey } from "@/lib/utils/date";

const postSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("activity"),
    activityType: z.string().trim().min(1).max(80),
    durationMinutes: z.number().int().min(1).max(600),
    calories: z.number().int().min(0).optional(),
    distanceKm: z.number().min(0).optional(),
    date: z.string().optional(),
    notes: z.string().optional(),
  }),
  z.object({
    kind: z.literal("sleep"),
    sleepStart: z.string(),
    sleepEnd: z.string(),
    quality: z.number().int().min(1).max(5).optional(),
    notes: z.string().optional(),
  }),
  z.object({
    kind: z.literal("hydration"),
    amountMl: z.number().int().min(50).max(5000),
  }),
  z.object({
    kind: z.literal("routine"),
    name: z.string().trim().min(1).max(120),
    timeOfDay: z.enum(["MORNING", "AFTERNOON", "EVENING"]).default("MORNING"),
    steps: z.array(z.string()).default([]),
  }),
  z.object({
    kind: z.literal("checkin"),
    mood: z.number().int().min(1).max(5),
    energy: z.number().int().min(1).max(5),
    stress: z.number().int().min(1).max(5),
    notes: z.string().optional(),
  }),
]);

export async function GET() {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    const todayKey = getTodayDateKey(prefs.timezone);

    const [activities, sleepLogs, hydrationToday, routines, checkIns] =
      await Promise.all([
        prisma.activityLog.findMany({
          where: { userId: user.id },
          orderBy: { date: "desc" },
          take: 20,
        }),
        prisma.sleepLog.findMany({
          where: { userId: user.id },
          orderBy: { sleepEnd: "desc" },
          take: 14,
        }),
        prisma.hydrationLog.findMany({
          where: { userId: user.id, dateKey: todayKey },
          orderBy: { loggedAt: "desc" },
        }),
        prisma.wellnessRoutine.findMany({
          where: { userId: user.id },
          orderBy: { timeOfDay: "asc" },
        }),
        prisma.wellnessCheckIn.findMany({
          where: { userId: user.id },
          orderBy: { dateKey: "desc" },
          take: 14,
        }),
      ]);

    const hydrationTotalMl = hydrationToday.reduce((s, h) => s + h.amountMl, 0);

    return NextResponse.json({
      todayKey,
      goals: {
        hydrationMl: prefs.dailyHydrationGoalMl ?? 2500,
        sleepMin: prefs.dailySleepGoalMin ?? 480,
      },
      activities,
      sleepLogs,
      hydrationToday,
      hydrationTotalMl,
      routines,
      checkIns,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    const todayKey = getTodayDateKey(prefs.timezone);
    const parsed = postSchema.parse(await req.json());

    if (parsed.kind === "activity") {
      const log = await prisma.activityLog.create({
        data: {
          userId: user.id,
          activityType: parsed.activityType,
          durationMinutes: parsed.durationMinutes,
          calories: parsed.calories,
          distanceKm: parsed.distanceKm,
          date: parsed.date ? new Date(parsed.date) : new Date(),
          notes: parsed.notes,
        },
      });
      return NextResponse.json({ activity: log }, { status: 201 });
    }

    if (parsed.kind === "sleep") {
      const start = new Date(parsed.sleepStart);
      const end = new Date(parsed.sleepEnd);
      const durationMinutes = Math.max(
        1,
        Math.round((end.getTime() - start.getTime()) / 60_000)
      );
      const sleep = await prisma.sleepLog.create({
        data: {
          userId: user.id,
          sleepStart: start,
          sleepEnd: end,
          durationMinutes,
          quality: parsed.quality,
          notes: parsed.notes,
        },
      });
      return NextResponse.json({ sleep }, { status: 201 });
    }

    if (parsed.kind === "hydration") {
      const hydration = await prisma.hydrationLog.create({
        data: {
          userId: user.id,
          dateKey: todayKey,
          amountMl: parsed.amountMl,
        },
      });
      return NextResponse.json({ hydration }, { status: 201 });
    }

    if (parsed.kind === "routine") {
      const routine = await prisma.wellnessRoutine.create({
        data: {
          userId: user.id,
          name: parsed.name,
          timeOfDay: parsed.timeOfDay,
          steps: parsed.steps.map((title) => ({
            title,
            done: false,
          })) as Prisma.InputJsonValue,
        },
      });
      return NextResponse.json({ routine }, { status: 201 });
    }

    const checkIn = await prisma.wellnessCheckIn.upsert({
      where: { userId_dateKey: { userId: user.id, dateKey: todayKey } },
      update: {
        mood: parsed.mood,
        energy: parsed.energy,
        stress: parsed.stress,
        notes: parsed.notes,
      },
      create: {
        userId: user.id,
        dateKey: todayKey,
        mood: parsed.mood,
        energy: parsed.energy,
        stress: parsed.stress,
        notes: parsed.notes,
      },
    });
    return NextResponse.json({ checkIn }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
