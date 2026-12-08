import { NextResponse } from "next/server";
import { MeetingType, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { upsertTargetReminder } from "@/lib/notifications/service";

const createMeetingSchema = z.object({
  title: z.string().trim().min(1).max(200),
  type: z.nativeEnum(MeetingType).default(MeetingType.PROFESSIONAL),
  startTime: z.string(),
  endTime: z.string(),
  location: z.string().optional(),
  meetingLink: z.string().optional(),
  participants: z.array(z.object({ name: z.string(), email: z.string().optional() })).optional(),
  notes: z.string().optional(),
  agenda: z.array(z.string().trim().min(1)).optional(),
  syncToCalendar: z.boolean().default(true),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    const meetings = await prisma.meeting.findMany({
      where: { userId: user.id },
      include: {
        agendaItems: { orderBy: { sortOrder: "asc" } },
        decisions: { orderBy: { createdAt: "desc" } },
        followUpTasks: { select: { id: true, title: true, status: true, dueDate: true } },
      },
      orderBy: { startTime: "desc" },
    });
    return NextResponse.json({ meetings });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const parsed = createMeetingSchema.parse(await req.json());
    const startTime = new Date(parsed.startTime);
    const endTime = new Date(parsed.endTime);

    let calendarEventId: string | null = null;
    if (parsed.syncToCalendar) {
      let cal = await prisma.calendar.findFirst({
        where: { userId: user.id, isDefault: true },
      });
      if (!cal) {
        cal = await prisma.calendar.create({
          data: { userId: user.id, name: "Personal", isDefault: true },
        });
      }
      const ev = await prisma.calendarEvent.create({
        data: {
          userId: user.id,
          calendarId: cal.id,
          title: parsed.title,
          startTime,
          endTime,
          location: parsed.location,
          meetingLink: parsed.meetingLink,
          category: parsed.type,
        },
      });
      calendarEventId = ev.id;
    }

    const meeting = await prisma.meeting.create({
      data: {
        userId: user.id,
        calendarEventId,
        title: parsed.title,
        type: parsed.type,
        startTime,
        endTime,
        location: parsed.location,
        meetingLink: parsed.meetingLink,
        participants: parsed.participants
          ? (parsed.participants as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        notes: parsed.notes,
        agendaItems: parsed.agenda
          ? {
              create: parsed.agenda.map((title, idx) => ({
                title,
                sortOrder: idx,
              })),
            }
          : undefined,
      },
      include: { agendaItems: true, decisions: true, followUpTasks: true },
    });

    await upsertTargetReminder({
      userId: user.id,
      targetType: "MEETING",
      targetId: meeting.id,
      title: `Meeting: ${meeting.title}`,
      dueAt: startTime,
    });

    return NextResponse.json({ meeting }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
