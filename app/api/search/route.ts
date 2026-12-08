import { NextResponse } from "next/server";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";

export async function GET(req: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();
    if (!q) {
      return NextResponse.json({ results: [] });
    }

    const [
      tasks,
      projects,
      events,
      courses,
      chapters,
      notes,
      meetings,
      books,
      trips,
      transactions,
    ] = await Promise.all([
      prisma.task.findMany({
        where: { userId: user.id, title: { contains: q, mode: "insensitive" } },
        take: 5,
      }),
      prisma.project.findMany({
        where: { userId: user.id, title: { contains: q, mode: "insensitive" } },
        take: 5,
      }),
      prisma.calendarEvent.findMany({
        where: { userId: user.id, title: { contains: q, mode: "insensitive" } },
        take: 5,
      }),
      prisma.course.findMany({
        where: {
          userId: user.id,
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { code: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
      }),
      prisma.chapter.findMany({
        where: { userId: user.id, title: { contains: q, mode: "insensitive" } },
        take: 5,
      }),
      prisma.note.findMany({
        where: {
          userId: user.id,
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { content: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
      }),
      prisma.meeting.findMany({
        where: { userId: user.id, title: { contains: q, mode: "insensitive" } },
        take: 5,
      }),
      prisma.book.findMany({
        where: {
          userId: user.id,
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { author: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
      }),
      prisma.trip.findMany({
        where: {
          userId: user.id,
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { destination: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 5,
      }),
      prisma.transaction.findMany({
        where: {
          userId: user.id,
          description: { contains: q, mode: "insensitive" },
        },
        take: 5,
      }),
    ]);

    const results = [
      ...tasks.map((r) => ({ type: "Task", id: r.id, title: r.title, href: "/tasks" })),
      ...projects.map((r) => ({ type: "Project", id: r.id, title: r.title, href: "/projects" })),
      ...events.map((r) => ({ type: "Event", id: r.id, title: r.title, href: "/calendar" })),
      ...courses.map((r) => ({ type: "Course", id: r.id, title: `${r.code}: ${r.name}`, href: "/study" })),
      ...chapters.map((r) => ({ type: "Chapter", id: r.id, title: r.title, href: "/study" })),
      ...notes.map((r) => ({ type: "Note", id: r.id, title: r.title, href: "/notes" })),
      ...meetings.map((r) => ({ type: "Meeting", id: r.id, title: r.title, href: "/meetings" })),
      ...books.map((r) => ({ type: "Reading", id: r.id, title: r.title, href: "/reading" })),
      ...trips.map((r) => ({ type: "Trip", id: r.id, title: `${r.name} (${r.destination})`, href: "/travel" })),
      ...transactions.map((r) => ({ type: "Transaction", id: r.id, title: `${r.description} (${r.currency} ${r.amount})`, href: "/finance" })),
    ];

    return NextResponse.json({ results });
  } catch (error) {
    return handleApiError(error);
  }
}
