import { NextResponse } from "next/server";
import { Priority, ProjectStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import {
  cancelTargetReminders,
  upsertTargetReminder,
} from "@/lib/notifications/service";

const patchProjectSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(5000).nullable().optional(),
  status: z.nativeEnum(ProjectStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  color: z.string().optional(),
  deadline: z.string().nullable().optional(),
  notes: z.string().max(10000).nullable().optional(),
  addMilestoneTitle: z.string().trim().min(1).optional(),
  toggleMilestoneId: z.string().uuid().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchProjectSchema.parse(body);

    const existing = await prisma.project.findFirst({
      where: { id, userId: user.id },
      include: { milestones: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    if (parsed.addMilestoneTitle) {
      await prisma.projectMilestone.create({
        data: {
          projectId: existing.id,
          title: parsed.addMilestoneTitle,
          sortOrder: existing.milestones.length,
        },
      });
    }

    if (parsed.toggleMilestoneId) {
      const m = existing.milestones.find((item) => item.id === parsed.toggleMilestoneId);
      if (m) {
        await prisma.projectMilestone.update({
          where: { id: m.id },
          data: {
            isCompleted: !m.isCompleted,
            completedAt: !m.isCompleted ? new Date() : null,
          },
        });
      }
    }

    const project = await prisma.project.update({
      where: { id: existing.id },
      data: {
        title: parsed.title ?? existing.title,
        description:
          parsed.description !== undefined ? parsed.description : existing.description,
        status: parsed.status ?? existing.status,
        priority: parsed.priority ?? existing.priority,
        color: parsed.color ?? existing.color,
        deadline:
          parsed.deadline !== undefined
            ? parsed.deadline
              ? new Date(parsed.deadline)
              : null
            : existing.deadline,
        notes: parsed.notes !== undefined ? parsed.notes : existing.notes,
      },
      include: {
        milestones: { orderBy: { sortOrder: "asc" } },
        tasks: { select: { id: true, title: true, status: true, priority: true } },
      },
    });

    if (project.status === ProjectStatus.COMPLETED || project.status === ProjectStatus.ARCHIVED) {
      await cancelTargetReminders(user.id, "PROJECT", project.id);
    } else {
      await upsertTargetReminder({
        userId: user.id,
        targetType: "PROJECT",
        targetId: project.id,
        title: `Project deadline: ${project.title}`,
        dueAt: project.deadline,
      });
    }

    return NextResponse.json({ project });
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
    const existing = await prisma.project.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    await cancelTargetReminders(user.id, "PROJECT", existing.id);
    await prisma.project.delete({ where: { id: existing.id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
