import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { cancelTargetReminders } from "@/lib/notifications/service";

const patchMeetingSchema = z.object({
  notes: z.string().optional(),
  addAgendaTitle: z.string().trim().min(1).optional(),
  toggleAgendaId: z.string().uuid().optional(),
  addDecision: z.object({ summary: z.string().min(1), owner: z.string().optional() }).optional(),
  addFollowUpTaskTitle: z.string().trim().min(1).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const parsed = patchMeetingSchema.parse(await req.json());

    const existing = await prisma.meeting.findFirst({
      where: { id, userId: user.id },
      include: { agendaItems: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
    }

    if (parsed.addAgendaTitle) {
      await prisma.meetingAgenda.create({
        data: {
          meetingId: existing.id,
          title: parsed.addAgendaTitle,
          sortOrder: existing.agendaItems.length,
        },
      });
    }
    if (parsed.toggleAgendaId) {
      const item = existing.agendaItems.find((a) => a.id === parsed.toggleAgendaId);
      if (item) {
        await prisma.meetingAgenda.update({
          where: { id: item.id },
          data: { isCompleted: !item.isCompleted },
        });
      }
    }
    if (parsed.addDecision) {
      await prisma.meetingDecision.create({
        data: {
          meetingId: existing.id,
          summary: parsed.addDecision.summary,
          owner: parsed.addDecision.owner,
        },
      });
    }
    if (parsed.addFollowUpTaskTitle) {
      await prisma.task.create({
        data: {
          userId: user.id,
          meetingId: existing.id,
          title: parsed.addFollowUpTaskTitle,
        },
      });
    }

    const meeting = await prisma.meeting.update({
      where: { id: existing.id },
      data: {
        notes: parsed.notes !== undefined ? parsed.notes : existing.notes,
      },
      include: {
        agendaItems: { orderBy: { sortOrder: "asc" } },
        decisions: { orderBy: { createdAt: "desc" } },
        followUpTasks: { select: { id: true, title: true, status: true, dueDate: true } },
      },
    });

    return NextResponse.json({ meeting });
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
    const existing = await prisma.meeting.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await cancelTargetReminders(user.id, "MEETING", existing.id);
    await prisma.meeting.delete({ where: { id: existing.id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
