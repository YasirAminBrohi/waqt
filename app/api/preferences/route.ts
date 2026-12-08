import { NextResponse } from "next/server";
import { ThemeMode, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import {
  getUserPreferences,
  handleApiError,
  requireSessionUser,
} from "@/lib/auth/session";

const updatePrefsSchema = z.object({
  timezone: z.string().min(2).max(60).optional(),
  currency: z.string().min(3).max(5).optional(),
  dateFormat: z.enum(["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"]).optional(),
  timeFormat: z.enum(["12h", "24h"]).optional(),
  weekStartsOn: z.number().int().min(0).max(1).optional(),
  language: z.string().min(2).max(10).optional(),
  theme: z.nativeEnum(ThemeMode).optional(),
  workStartHour: z.number().int().min(0).max(23).optional(),
  workEndHour: z.number().int().min(1).max(24).optional(),
  bufferMinutes: z.number().int().min(0).max(120).optional(),
  dailyHydrationGoalMl: z.number().int().min(500).max(10000).optional(),
  dailySleepGoalMin: z.number().int().min(180).max(720).optional(),
  dashboardLayout: z.record(z.string(), z.unknown()).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    return NextResponse.json({ preferences: prefs });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const parsed = updatePrefsSchema.parse(body);

    const { dashboardLayout, ...rest } = parsed;
    const updated = await prisma.userPreferences.upsert({
      where: { userId: user.id },
      update: {
        ...rest,
        ...(dashboardLayout !== undefined
          ? {
              dashboardLayout:
                dashboardLayout === null
                  ? Prisma.JsonNull
                  : (dashboardLayout as Prisma.InputJsonValue),
            }
          : {}),
      },
      create: {
        userId: user.id,
        ...rest,
        ...(dashboardLayout
          ? { dashboardLayout: dashboardLayout as Prisma.InputJsonValue }
          : {}),
      },
    });

    return NextResponse.json({ preferences: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
