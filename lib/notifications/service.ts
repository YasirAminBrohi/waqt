import { prisma } from "@/lib/database/prisma";
import { ReminderStatus } from "@prisma/client";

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
    case "SUBSCRIPTION":
      return "/finance";
    case "TRIP":
      return "/travel";
    default:
      return "/";
  }
}
