import { prisma } from "@/lib/database/prisma";
import { getDayBoundsUtc } from "@/lib/utils/date";
import { getUserPreferences } from "@/lib/database/preferences";

export async function buildScopedAIContext(
  userId: string,
  contextModule?: string
): Promise<string> {
  const prefs = await getUserPreferences(userId);
  const { start, end } = getDayBoundsUtc(new Date(), prefs.timezone);

  const lines: string[] = [
    `Current UTC time: ${new Date().toISOString()}`,
    `User timezone: ${prefs.timezone}, Currency: ${prefs.currency}, Work hours: ${prefs.workStartHour}:00-${prefs.workEndHour}:00, Buffer: ${prefs.bufferMinutes}m`,
  ];

  const mod = (contextModule || "dashboard").toLowerCase();

  if (mod === "dashboard" || mod === "calendar" || mod === "my-day") {
    const [events, tasks] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: { userId, startTime: { lt: end }, endTime: { gt: start } },
        orderBy: { startTime: "asc" },
        take: 12,
      }),
      prisma.task.findMany({
        where: { userId, status: { notIn: ["DONE", "CANCELLED"] } },
        orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
        take: 10,
      }),
    ]);
    lines.push(
      `Today's Events (${events.length}): ${JSON.stringify(
        events.map((e) => ({
          id: e.id,
          title: e.title,
          start: e.startTime,
          end: e.endTime,
        }))
      )}`
    );
    lines.push(
      `Open Tasks (${tasks.length}): ${JSON.stringify(
        tasks.map((t) => ({
          id: t.id,
          title: t.title,
          priority: t.priority,
          dueDate: t.dueDate,
          estimatedMinutes: t.estimatedMinutes,
        }))
      )}`
    );
  } else if (mod === "study") {
    const [courses, assignments, sessions] = await Promise.all([
      prisma.course.findMany({
        where: { userId },
        include: { chapters: { select: { id: true, title: true, status: true } } },
        take: 10,
      }),
      prisma.assignment.findMany({
        where: { userId, status: { in: ["PENDING", "IN_PROGRESS"] } },
        take: 10,
      }),
      prisma.studySession.findMany({
        where: { userId, plannedStart: { gte: start } },
        take: 10,
      }),
    ]);
    lines.push(`Courses: ${JSON.stringify(courses)}`);
    lines.push(`Pending Assignments: ${JSON.stringify(assignments)}`);
    lines.push(`Upcoming Study Sessions: ${JSON.stringify(sessions)}`);
  } else if (mod === "projects") {
    const projects = await prisma.project.findMany({
      where: { userId },
      include: { milestones: true, _count: { select: { tasks: true } } },
      take: 10,
    });
    lines.push(`Projects: ${JSON.stringify(projects)}`);
  } else if (mod === "finance") {
    const [txs, budgets, savings] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId },
        orderBy: { date: "desc" },
        take: 15,
      }),
      prisma.budget.findMany({
        where: { userId },
        include: { allocations: true },
        take: 3,
      }),
      prisma.savingsGoal.findMany({ where: { userId }, take: 5 }),
    ]);
    lines.push(`Recent Transactions: ${JSON.stringify(txs)}`);
    lines.push(`Budgets: ${JSON.stringify(budgets)}`);
    lines.push(`Savings Goals: ${JSON.stringify(savings)}`);
  } else if (mod === "tasks") {
    const tasks = await prisma.task.findMany({
      where: { userId, status: { notIn: ["DONE", "CANCELLED"] } },
      orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
      take: 15,
    });
    lines.push(`Active Tasks: ${JSON.stringify(tasks)}`);
  }

  return lines.join("\n");
}
