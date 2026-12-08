import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import {
  DEFAULT_REMINDER_LEAD_MINUTES,
  dispatchDueReminders,
  upsertTargetReminder,
} from "@/lib/notifications/service";

export async function GET() {
  try {
    const user = await requireSessionUser();
    await dispatchDueReminders(user.id);

    const [notifications, reminders] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.reminder.findMany({
        where: { userId: user.id, status: "PENDING" },
        orderBy: { remindAt: "asc" },
        take: 30,
      }),
    ]);
    return NextResponse.json({ notifications, reminders });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = z
      .object({
        title: z.string().trim().min(1).max(200),
        dueAt: z.string(),
        reminderMinutesBefore: z
          .number()
          .int()
          .min(0)
          .max(10080)
          .default(DEFAULT_REMINDER_LEAD_MINUTES),
      })
      .parse(await req.json());

    const dueAt = new Date(body.dueAt);
    if (Number.isNaN(dueAt.getTime())) {
      return NextResponse.json({ error: "Invalid deadline date" }, { status: 400 });
    }

    const reminder = await upsertTargetReminder({
      userId: user.id,
      targetType: "CUSTOM",
      targetId: crypto.randomUUID(),
      title: body.title,
      dueAt,
      reminderMinutesBefore: body.reminderMinutesBefore,
    });

    return NextResponse.json({ reminder }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = z
      .object({
        id: z.string().uuid().optional(),
        markAllRead: z.boolean().optional(),
      })
      .parse(await req.json());

    if (body.markAllRead) {
      await prisma.notification.updateMany({
        where: { userId: user.id, isRead: false },
        data: { isRead: true },
      });
    } else if (body.id) {
      await prisma.notification.updateMany({
        where: { id: body.id, userId: user.id },
        data: { isRead: true },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(req.url);
    const reminderId = searchParams.get("reminderId");
    if (!reminderId) {
      return NextResponse.json({ error: "reminderId required" }, { status: 400 });
    }
    await prisma.reminder.deleteMany({
      where: { id: reminderId, userId: user.id },
    });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
