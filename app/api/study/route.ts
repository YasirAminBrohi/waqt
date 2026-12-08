import { NextResponse } from "next/server";
import {
  AssignmentStatus,
  ChapterStatus,
  Prisma,
  StudySessionStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { findAvailableSlots } from "@/lib/ai/scheduler";
import {
  cancelTargetReminders,
  upsertTargetReminder,
} from "@/lib/notifications/service";

const actionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("semester"),
    academicYear: z.string().min(4),
    name: z.string().min(1),
    isCurrent: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal("course"),
    semesterId: z.string().uuid().optional(),
    name: z.string().min(1),
    code: z.string().min(1),
    instructor: z.string().optional(),
    description: z.string().optional(),
    color: z.string().default("#4F46E5"),
    credits: z.number().optional(),
  }),
  z.object({
    kind: z.literal("chapter"),
    courseId: z.string().uuid(),
    title: z.string().min(1),
    description: z.string().optional(),
    estimatedMinutes: z.number().int().min(10).max(1200).default(60),
    notes: z.string().optional(),
    referenceLinks: z
      .array(z.object({ title: z.string(), url: z.string() }))
      .optional(),
  }),
  z.object({
    kind: z.literal("assignment"),
    courseId: z.string().uuid(),
    chapterId: z.string().uuid().optional(),
    title: z.string().min(1),
    description: z.string().optional(),
    dueDate: z.string().optional(),
    weight: z.number().optional(),
  }),
  z.object({
    kind: z.literal("session"),
    courseId: z.string().uuid(),
    chapterId: z.string().uuid().optional(),
    title: z.string().min(1),
    plannedStart: z.string(),
    plannedEnd: z.string(),
    notes: z.string().optional(),
    createCalendarEvent: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal("revision_plan"),
    courseId: z.string().uuid(),
    daysAhead: z.number().int().min(1).max(14).default(5),
  }),
]);

export async function GET() {
  try {
    const user = await requireSessionUser();
    const [semesters, courses, assignments, studySessions] = await Promise.all([
      prisma.semester.findMany({
        where: { userId: user.id },
        orderBy: [{ isCurrent: "desc" }, { createdAt: "desc" }],
      }),
      prisma.course.findMany({
        where: { userId: user.id },
        include: {
          semester: true,
          chapters: {
            include: { attachments: true },
            orderBy: { sortOrder: "asc" },
          },
          assignments: { orderBy: { dueDate: "asc" } },
          studySessions: { orderBy: { plannedStart: "desc" } },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.assignment.findMany({
        where: { userId: user.id },
        include: { course: { select: { name: true, code: true, color: true } } },
        orderBy: { dueDate: "asc" },
      }),
      prisma.studySession.findMany({
        where: { userId: user.id },
        include: {
          course: { select: { name: true, code: true, color: true } },
          chapter: { select: { title: true } },
        },
        orderBy: { plannedStart: "asc" },
      }),
    ]);

    return NextResponse.json({
      semesters,
      courses,
      assignments,
      studySessions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const parsed = actionSchema.parse(body);

    switch (parsed.kind) {
      case "semester": {
        if (parsed.isCurrent) {
          await prisma.semester.updateMany({
            where: { userId: user.id },
            data: { isCurrent: false },
          });
        }
        const semester = await prisma.semester.create({
          data: {
            userId: user.id,
            academicYear: parsed.academicYear,
            name: parsed.name,
            isCurrent: parsed.isCurrent,
          },
        });
        return NextResponse.json({ semester }, { status: 201 });
      }

      case "course": {
        let semesterId = parsed.semesterId;
        if (!semesterId) {
          let sem = await prisma.semester.findFirst({
            where: { userId: user.id, isCurrent: true },
          });
          if (!sem) {
            sem = await prisma.semester.create({
              data: {
                userId: user.id,
                academicYear: "2026-2027",
                name: "Fall 2026",
                isCurrent: true,
              },
            });
          }
          semesterId = sem.id;
        }
        const course = await prisma.course.create({
          data: {
            userId: user.id,
            semesterId,
            name: parsed.name,
            code: parsed.code,
            instructor: parsed.instructor,
            description: parsed.description,
            color: parsed.color,
            credits: parsed.credits,
          },
        });
        return NextResponse.json({ course }, { status: 201 });
      }

      case "chapter": {
        const course = await prisma.course.findFirst({
          where: { id: parsed.courseId, userId: user.id },
          include: { _count: { select: { chapters: true } } },
        });
        if (!course) {
          return NextResponse.json({ error: "Course not found" }, { status: 404 });
        }
        const chapter = await prisma.chapter.create({
          data: {
            userId: user.id,
            courseId: course.id,
            title: parsed.title,
            description: parsed.description,
            estimatedMinutes: parsed.estimatedMinutes,
            notes: parsed.notes,
            sortOrder: course._count.chapters,
            referenceLinks: parsed.referenceLinks
              ? (parsed.referenceLinks as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          },
        });
        return NextResponse.json({ chapter }, { status: 201 });
      }

      case "assignment": {
        const course = await prisma.course.findFirst({
          where: { id: parsed.courseId, userId: user.id },
        });
        if (!course) {
          return NextResponse.json({ error: "Course not found" }, { status: 404 });
        }
        const assignment = await prisma.assignment.create({
          data: {
            userId: user.id,
            courseId: course.id,
            chapterId: parsed.chapterId ?? null,
            title: parsed.title,
            description: parsed.description,
            dueDate: parsed.dueDate ? new Date(parsed.dueDate) : null,
            weight: parsed.weight,
          },
        });
        if (assignment.dueDate) {
          await upsertTargetReminder({
            userId: user.id,
            targetType: "ASSIGNMENT",
            targetId: assignment.id,
            title: `Assignment due: ${assignment.title} (${course.code})`,
            dueAt: assignment.dueDate,
          });
        }
        return NextResponse.json({ assignment }, { status: 201 });
      }

      case "session": {
        const course = await prisma.course.findFirst({
          where: { id: parsed.courseId, userId: user.id },
        });
        if (!course) {
          return NextResponse.json({ error: "Course not found" }, { status: 404 });
        }
        const start = new Date(parsed.plannedStart);
        const end = new Date(parsed.plannedEnd);

        let calendarEventId: string | null = null;
        if (parsed.createCalendarEvent) {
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
              title: `Study: ${parsed.title} (${course.code})`,
              startTime: start,
              endTime: end,
              category: "STUDY",
              color: course.color,
            },
          });
          calendarEventId = ev.id;
        }

        const session = await prisma.studySession.create({
          data: {
            userId: user.id,
            courseId: course.id,
            chapterId: parsed.chapterId ?? null,
            calendarEventId,
            title: parsed.title,
            plannedStart: start,
            plannedEnd: end,
            notes: parsed.notes,
          },
        });
        await upsertTargetReminder({
          userId: user.id,
          targetType: "STUDY_SESSION",
          targetId: session.id,
          title: `Study session: ${session.title} (${course.code})`,
          dueAt: start,
        });
        return NextResponse.json({ session }, { status: 201 });
      }

      case "revision_plan": {
        const chapters = await prisma.chapter.findMany({
          where: {
            userId: user.id,
            courseId: parsed.courseId,
            status: { in: [ChapterStatus.NOT_STARTED, ChapterStatus.IN_PROGRESS, ChapterStatus.NEEDS_REVISION] },
          },
          orderBy: { sortOrder: "asc" },
          take: 5,
        });
        const createdSessions = [];
        for (let i = 0; i < chapters.length; i++) {
          const ch = chapters[i];
          const day = new Date(Date.now() + (i % parsed.daysAhead) * 86400_000);
          const slots = await findAvailableSlots({
            userId: user.id,
            date: day,
            durationMinutes: Math.min(ch.estimatedMinutes || 60, 90),
          });
          if (slots.length > 0) {
            const slot = slots[0];
            const sess = await prisma.studySession.create({
              data: {
                userId: user.id,
                courseId: parsed.courseId,
                chapterId: ch.id,
                title: `Revise: ${ch.title}`,
                plannedStart: new Date(slot.start),
                plannedEnd: new Date(slot.end),
              },
            });
            createdSessions.push(sess);
          }
        }
        return NextResponse.json({ sessions: createdSessions }, { status: 201 });
      }
    }
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const schema = z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("chapter"),
        id: z.string().uuid(),
        status: z.nativeEnum(ChapterStatus).optional(),
        notes: z.string().optional(),
        actualMinutes: z.number().int().min(0).optional(),
        practiceQuestions: z.array(z.record(z.string(), z.unknown())).optional(),
      }),
      z.object({
        kind: z.literal("assignment"),
        id: z.string().uuid(),
        status: z.nativeEnum(AssignmentStatus),
        score: z.string().optional(),
      }),
      z.object({
        kind: z.literal("session"),
        id: z.string().uuid(),
        status: z.nativeEnum(StudySessionStatus),
        actualMinutes: z.number().int().min(0).optional(),
      }),
    ]);

    const parsed = schema.parse(body);

    if (parsed.kind === "chapter") {
      const existing = await prisma.chapter.findFirst({
        where: { id: parsed.id, userId: user.id },
      });
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const updated = await prisma.chapter.update({
        where: { id: existing.id },
        data: {
          status: parsed.status ?? existing.status,
          notes: parsed.notes !== undefined ? parsed.notes : existing.notes,
          actualMinutes:
            parsed.actualMinutes !== undefined
              ? parsed.actualMinutes
              : existing.actualMinutes,
          practiceQuestions:
            parsed.practiceQuestions !== undefined
              ? (parsed.practiceQuestions as Prisma.InputJsonValue)
              : undefined,
        },
      });
      return NextResponse.json({ chapter: updated });
    }

    if (parsed.kind === "assignment") {
      const existing = await prisma.assignment.findFirst({
        where: { id: parsed.id, userId: user.id },
      });
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const updated = await prisma.assignment.update({
        where: { id: existing.id },
        data: { status: parsed.status, score: parsed.score ?? existing.score },
      });
      if (parsed.status !== AssignmentStatus.PENDING) {
        await cancelTargetReminders(user.id, "ASSIGNMENT", existing.id);
      }
      return NextResponse.json({ assignment: updated });
    }

    const existing = await prisma.studySession.findFirst({
      where: { id: parsed.id, userId: user.id },
    });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const updated = await prisma.studySession.update({
      where: { id: existing.id },
      data: {
        status: parsed.status,
        actualMinutes: parsed.actualMinutes ?? existing.actualMinutes,
      },
    });
    if (
      parsed.status === StudySessionStatus.COMPLETED &&
      existing.chapterId &&
      parsed.actualMinutes
    ) {
      await prisma.chapter.update({
        where: { id: existing.chapterId },
        data: { actualMinutes: { increment: parsed.actualMinutes } },
      });
    }
    return NextResponse.json({ session: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
