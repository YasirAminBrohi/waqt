import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { dispatchDueReminders } from "@/lib/notifications/service";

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
        take: 20,
      }),
    ]);
    return NextResponse.json({ notifications, reminders });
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
