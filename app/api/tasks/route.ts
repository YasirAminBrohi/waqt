import { NextResponse } from "next/server";
import { Priority, TaskStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import {
  getUserPreferences,
  handleApiError,
  requireSessionUser,
} from "@/lib/auth/session";
import { getDayBoundsUtc } from "@/lib/utils/date";
import { upsertTargetReminder } from "@/lib/notifications/service";

const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().max(5000).optional(),
  priority: z.nativeEnum(Priority).default(Priority.MEDIUM),
  status: z.nativeEnum(TaskStatus).default(TaskStatus.TODO),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  scheduledStart: z.string().nullable().optional(),
  scheduledEnd: z.string().nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  reminderMinutesBefore: z.number().int().min(0).max(10080).optional(),
  recurrenceRule: z.string().max(200).nullable().optional(),
  notes: z.string().max(10000).nullable().optional(),
  isDailyPriority: z.boolean().optional(),
  projectId: z.string().uuid().nullable().optional(),
  courseId: z.string().uuid().nullable().optional(),
  chapterId: z.string().uuid().nullable().optional(),
  meetingId: z.string().uuid().nullable().optional(),
  subtasks: z.array(z.string().trim().min(1)).optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
});

const bulkSchema = z.object({
  ids: z.array(z.string().uuid()).min(1),
  action: z.enum(["COMPLETE", "DELETE", "SET_PRIORITY", "SET_STATUS"]),
  priority: z.nativeEnum(Priority).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    const { searchParams } = new URL(req.url);
    const view = searchParams.get("view") || "all";
    const search = searchParams.get("q")?.trim();
    const priority = searchParams.get("priority") as Priority | null;
    const projectId = searchParams.get("projectId");

    const { start: dayStart, end: dayEnd } = getDayBoundsUtc(
      new Date(),
      prefs.timezone
    );

    const where: Record<string, unknown> = { userId: user.id };
    if (search) {
      where.title = { contains: search, mode: "insensitive" };
    }
    if (priority) where.priority = priority;
    if (projectId) where.projectId = projectId;

    switch (view) {
      case "inbox":
        where.status = TaskStatus.INBOX;
        break;
      case "today":
        where.status = { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] };
        where.OR = [
          { dueDate: { gte: dayStart, lte: dayEnd } },
          { scheduledStart: { gte: dayStart, lte: dayEnd } },
          { isDailyPriority: true },
        ];
        break;
      case "upcoming":
        where.status = { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] };
        where.dueDate = { gt: dayEnd };
        break;
      case "overdue":
        where.status = { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] };
        where.dueDate = { lt: dayStart };
        break;
      case "completed":
        where.status = TaskStatus.DONE;
        break;
      default:
        break;
    }

    const tasks = await prisma.task.findMany({
      where,
      include: {
        subtasks: { orderBy: { sortOrder: "asc" } },
        tags: { include: { tag: true } },
        project: { select: { id: true, title: true, color: true } },
        course: { select: { id: true, name: true, code: true, color: true } },
        chapter: { select: { id: true, title: true } },
        dependencies: {
          include: {
            dependsOnTask: { select: { id: true, title: true, status: true } },
          },
        },
      },
      orderBy: [{ status: "asc" }, { priority: "desc" }, { dueDate: "asc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ tasks });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const parsed = createTaskSchema.parse(body);

    const tagConnects: Array<{ tagId: string }> = [];
    if (parsed.tags && parsed.tags.length > 0) {
      for (const tagName of parsed.tags) {
        const tag = await prisma.tag.upsert({
          where: { userId_name: { userId: user.id, name: tagName } },
          update: {},
          create: { userId: user.id, name: tagName },
        });
        tagConnects.push({ tagId: tag.id });
      }
    }

    const task = await prisma.task.create({
      data: {
        userId: user.id,
        title: parsed.title,
        description: parsed.description,
        priority: parsed.priority,
        status: parsed.status,
        startDate: parsed.startDate ? new Date(parsed.startDate) : null,
        dueDate: parsed.dueDate ? new Date(parsed.dueDate) : null,
        scheduledStart: parsed.scheduledStart ? new Date(parsed.scheduledStart) : null,
        scheduledEnd: parsed.scheduledEnd ? new Date(parsed.scheduledEnd) : null,
        estimatedMinutes: parsed.estimatedMinutes ?? null,
        recurrenceRule: parsed.recurrenceRule ?? null,
        notes: parsed.notes ?? null,
        isDailyPriority: parsed.isDailyPriority ?? false,
        projectId: parsed.projectId ?? null,
        courseId: parsed.courseId ?? null,
        chapterId: parsed.chapterId ?? null,
        meetingId: parsed.meetingId ?? null,
        subtasks: parsed.subtasks
          ? {
              create: parsed.subtasks.map((title, idx) => ({
                title,
                sortOrder: idx,
              })),
            }
          : undefined,
        tags: tagConnects.length > 0 ? { create: tagConnects } : undefined,
      },
      include: {
        subtasks: true,
        tags: { include: { tag: true } },
        project: { select: { id: true, title: true, color: true } },
        course: { select: { id: true, name: true, code: true, color: true } },
      },
    });

    const reminderAnchor = task.scheduledStart ?? task.dueDate;
    if (reminderAnchor && task.status !== TaskStatus.DONE && task.status !== TaskStatus.CANCELLED) {
      await upsertTargetReminder({
        userId: user.id,
        targetType: "TASK",
        targetId: task.id,
        title: `Task due: ${task.title}`,
        dueAt: reminderAnchor,
        reminderMinutesBefore: parsed.reminderMinutesBefore,
      });
    }

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const parsed = bulkSchema.parse(body);

    if (parsed.action === "DELETE") {
      await prisma.task.deleteMany({
        where: { userId: user.id, id: { in: parsed.ids } },
      });
    } else if (parsed.action === "COMPLETE") {
      await prisma.task.updateMany({
        where: { userId: user.id, id: { in: parsed.ids } },
        data: { status: TaskStatus.DONE, completedAt: new Date() },
      });
    } else if (parsed.action === "SET_PRIORITY" && parsed.priority) {
      await prisma.task.updateMany({
        where: { userId: user.id, id: { in: parsed.ids } },
        data: { priority: parsed.priority },
      });
    } else if (parsed.action === "SET_STATUS" && parsed.status) {
      await prisma.task.updateMany({
        where: { userId: user.id, id: { in: parsed.ids } },
        data: {
          status: parsed.status,
          completedAt: parsed.status === TaskStatus.DONE ? new Date() : null,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
