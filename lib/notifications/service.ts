import { ReminderStatus } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";

export const DEFAULT_REMINDER_LEAD_MINUTES = 120; // 2 hours before due/start time

export async function createNotification(params: {
  userId: string;
  title: string;
  body?: string;
  category?: string;
  linkUrl?: string;
  scheduledFor?: Date;
}) {
  return prisma.notification.create({
    data: {
      userId: params.userId,
      title: params.title,
      body: params.body,
      category: params.category ?? "SYSTEM",
      linkUrl: params.linkUrl,
      scheduledFor: params.scheduledFor,
    },
  });
}

export async function upsertTargetReminder(params: {
  userId: string;
  targetType: string;
  targetId: string;
  title: string;
  dueAt: Date | null;
  reminderMinutesBefore?: number | null;
}) {
  if (!params.dueAt || params.dueAt.getTime() < Date.now() - 5 * 60_000) {
    await cancelTargetReminders(params.userId, params.targetType, params.targetId);
    return null;
  }

  const leadMinutes =
    params.reminderMinutesBefore ?? DEFAULT_REMINDER_LEAD_MINUTES;
  const remindAt = new Date(params.dueAt.getTime() - leadMinutes * 60_000);

  const existing = await prisma.reminder.findFirst({
    where: {
      userId: params.userId,
      targetType: params.targetType,
      targetId: params.targetId,
      status: ReminderStatus.PENDING,
    },
  });

  if (existing) {
    return prisma.reminder.update({
      where: { id: existing.id },
      data: {
        title: params.title,
        remindAt,
      },
    });
  }

  return prisma.reminder.create({
    data: {
      userId: params.userId,
      targetType: params.targetType,
      targetId: params.targetId,
      title: params.title,
      remindAt,
    },
  });
}

export async function cancelTargetReminders(
  userId: string,
  targetType: string,
  targetId: string
) {
  await prisma.reminder.deleteMany({
    where: {
      userId,
      targetType,
      targetId,
      status: ReminderStatus.PENDING,
    },
  });
}

export async function dispatchDueReminders(userId: string) {
  const now = new Date();
  const dueReminders = await prisma.reminder.findMany({
    where: {
      userId,
      status: ReminderStatus.PENDING,
      remindAt: { lte: now },
    },
  });

  for (const rem of dueReminders) {
    await prisma.$transaction([
      prisma.notification.create({
        data: {
          userId,
          title: rem.title,
          body: `Reminder (${rem.targetType.toLowerCase().replace("_", " ")})`,
          category: rem.targetType,
          linkUrl: mapTargetLink(rem.targetType),
        },
      }),
      prisma.reminder.update({
        where: { id: rem.id },
        data: { status: ReminderStatus.SENT },
      }),
    ]);
  }

  return dueReminders.length;
}

function mapTargetLink(targetType: string): string {
  switch (targetType) {
    case "TASK":
      return "/tasks";
    case "EVENT":
      return "/calendar";
    case "STUDY_SESSION":
    case "ASSIGNMENT":
      return "/study";
    case "PROJECT":
      return "/projects";
    case "MEETING":
      return "/meetings";
    case "SUBSCRIPTION":
    case "LOAN":
      return "/finance";
    case "TRIP":
    case "BOOKING":
      return "/travel";
    case "GOAL":
      return "/goals";
    default:
      return "/";
  }
}
