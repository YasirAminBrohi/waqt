import { NextResponse } from "next/server";
import { Priority, ProjectStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { upsertTargetReminder } from "@/lib/notifications/service";

const createProjectSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional(),
  status: z.nativeEnum(ProjectStatus).default(ProjectStatus.ACTIVE),
  priority: z.nativeEnum(Priority).default(Priority.MEDIUM),
  color: z.string().default("#4F46E5"),
  startDate: z.string().nullable().optional(),
  deadline: z.string().nullable().optional(),
  notes: z.string().max(10000).optional(),
  milestones: z.array(z.string().trim().min(1)).optional(),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    const projects = await prisma.project.findMany({
      where: { userId: user.id },
      include: {
        milestones: { orderBy: { sortOrder: "asc" } },
        tasks: {
          select: { id: true, title: true, status: true, priority: true, dueDate: true },
          orderBy: { createdAt: "desc" },
        },
        attachments: true,
      },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    });

    const enriched = projects.map((p) => {
      const totalTasks = p.tasks.length;
      const doneTasks = p.tasks.filter((t) => t.status === "DONE").length;
      const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
      return { ...p, totalTasks, doneTasks, progress };
    });

    return NextResponse.json({ projects: enriched });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const parsed = createProjectSchema.parse(body);

    const project = await prisma.project.create({
      data: {
        userId: user.id,
        title: parsed.title,
        description: parsed.description,
        status: parsed.status,
        priority: parsed.priority,
        color: parsed.color,
        startDate: parsed.startDate ? new Date(parsed.startDate) : null,
        deadline: parsed.deadline ? new Date(parsed.deadline) : null,
        notes: parsed.notes,
        milestones: parsed.milestones
          ? {
              create: parsed.milestones.map((m, idx) => ({
                title: m,
                sortOrder: idx,
              })),
            }
          : undefined,
      },
      include: { milestones: true, tasks: true },
    });

    if (project.deadline) {
      await upsertTargetReminder({
        userId: user.id,
        targetType: "PROJECT",
        targetId: project.id,
        title: `Project deadline: ${project.title}`,
        dueAt: project.deadline,
      });
    }

    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
