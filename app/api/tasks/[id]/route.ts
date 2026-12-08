import { NextResponse } from "next/server";
import { Priority, TaskStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { detectCalendarConflicts } from "@/lib/ai/scheduler";
import {
  cancelTargetReminders,
  upsertTargetReminder,
} from "@/lib/notifications/service";

const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().max(5000).nullable().optional(),
  priority: z.nativeEnum(Priority).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  scheduledStart: z.string().nullable().optional(),
  scheduledEnd: z.string().nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  actualMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  notes: z.string().max(10000).nullable().optional(),
  isDailyPriority: z.boolean().optional(),
  projectId: z.string().uuid().nullable().optional(),
  courseId: z.string().uuid().nullable().optional(),
  chapterId: z.string().uuid().nullable().optional(),
  toggleSubtaskId: z.string().uuid().optional(),
  addSubtaskTitle: z.string().trim().min(1).optional(),
  dependsOnTaskId: z.string().uuid().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateTaskSchema.parse(body);

    const existing = await prisma.task.findFirst({
      where: { id, userId: user.id },
      include: { subtasks: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    if (parsed.toggleSubtaskId) {
      const sub = existing.subtasks.find((s) => s.id === parsed.toggleSubtaskId);
      if (sub) {
        await prisma.subtask.update({
          where: { id: sub.id },
          data: { isCompleted: !sub.isCompleted },
        });
      }
    }

    if (parsed.addSubtaskTitle) {
      await prisma.subtask.create({
        data: {
          taskId: existing.id,
          title: parsed.addSubtaskTitle,
          sortOrder: existing.subtasks.length,
        },
      });
    }

    if (parsed.dependsOnTaskId && parsed.dependsOnTaskId !== existing.id) {
      const target = await prisma.task.findFirst({
        where: { id: parsed.dependsOnTaskId, userId: user.id },
      });
      if (target) {
        await prisma.taskDependency.upsert({
          where: {
            taskId_dependsOnTaskId: {
              taskId: existing.id,
              dependsOnTaskId: target.id,
            },
          },
          update: {},
          create: { taskId: existing.id, dependsOnTaskId: target.id },
        });
      }
    }

    const scheduledStart =
      parsed.scheduledStart !== undefined
        ? parsed.scheduledStart
          ? new Date(parsed.scheduledStart)
          : null
        : existing.scheduledStart;
    const scheduledEnd =
      parsed.scheduledEnd !== undefined
        ? parsed.scheduledEnd
          ? new Date(parsed.scheduledEnd)
          : null
        : existing.scheduledEnd;

    const conflicts =
      scheduledStart && scheduledEnd
        ? await detectCalendarConflicts({
            userId: user.id,
            startTime: scheduledStart,
            endTime: scheduledEnd,
          })
        : [];

    const nextStatus = parsed.status ?? existing.status;

    const task = await prisma.task.update({
      where: { id: existing.id },
      data: {
        title: parsed.title ?? existing.title,
        description:
          parsed.description !== undefined
            ? parsed.description
            : existing.description,
        priority: parsed.priority ?? existing.priority,
        status: nextStatus,
        completedAt:
          nextStatus === TaskStatus.DONE
            ? existing.completedAt ?? new Date()
            : parsed.status
              ? null
              : existing.completedAt,
        startDate:
          parsed.startDate !== undefined
            ? parsed.startDate
              ? new Date(parsed.startDate)
              : null
            : existing.startDate,
        dueDate:
          parsed.dueDate !== undefined
            ? parsed.dueDate
              ? new Date(parsed.dueDate)
              : null
            : existing.dueDate,
        scheduledStart,
        scheduledEnd,
        estimatedMinutes:
          parsed.estimatedMinutes !== undefined
            ? parsed.estimatedMinutes
            : existing.estimatedMinutes,
        actualMinutes:
          parsed.actualMinutes !== undefined
            ? parsed.actualMinutes
            : existing.actualMinutes,
        notes: parsed.notes !== undefined ? parsed.notes : existing.notes,
        isDailyPriority:
          parsed.isDailyPriority !== undefined
            ? parsed.isDailyPriority
            : existing.isDailyPriority,
        projectId:
          parsed.projectId !== undefined ? parsed.projectId : existing.projectId,
        courseId:
          parsed.courseId !== undefined ? parsed.courseId : existing.courseId,
        chapterId:
          parsed.chapterId !== undefined ? parsed.chapterId : existing.chapterId,
      },
      include: {
        subtasks: { orderBy: { sortOrder: "asc" } },
        tags: { include: { tag: true } },
        project: { select: { id: true, title: true, color: true } },
        course: { select: { id: true, name: true, code: true, color: true } },
      },
    });

    if (
      task.status === TaskStatus.DONE ||
      task.status === TaskStatus.CANCELLED
    ) {
      await cancelTargetReminders(user.id, "TASK", task.id);
    } else {
      await upsertTargetReminder({
        userId: user.id,
        targetType: "TASK",
        targetId: task.id,
        title: `Task due: ${task.title}`,
        dueAt: task.scheduledStart ?? task.dueDate,
      });
    }

    return NextResponse.json({ task, conflicts });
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
    const existing = await prisma.task.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    await cancelTargetReminders(user.id, "TASK", existing.id);
    await prisma.task.delete({ where: { id: existing.id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
