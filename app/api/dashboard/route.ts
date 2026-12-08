import { NextResponse } from "next/server";
import { addDays } from "date-fns";
import { prisma } from "@/lib/database/prisma";
import {
  getUserPreferences,
  handleApiError,
  requireSessionUser,
} from "@/lib/auth/session";
import {
  getDayBoundsUtc,
  getMonthBoundsUtc,
  getTodayDateKey,
} from "@/lib/utils/date";
import { addMoney, subtractMoney } from "@/lib/utils/money";
import { dispatchDueReminders } from "@/lib/notifications/service";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    const tz = prefs.timezone || "Asia/Karachi";
    const now = new Date();
    const { start: dayStart, end: dayEnd } = getDayBoundsUtc(now, tz);
    const { start: monthStart, end: monthEnd } = getMonthBoundsUtc(now, tz);
    const weekAhead = addDays(dayEnd, 7);
    const todayKey = getTodayDateKey(tz);

    // Opportunistically dispatch any due reminders into notifications
    await dispatchDueReminders(user.id);

    const [
      todayEvents,
      upcomingEvents,
      todayTasks,
      overdueTasks,
      upcomingAssignments,
      courses,
      projects,
      habits,
      habitEntriesToday,
      monthTransactions,
      upcomingMeetings,
      unreadNotifications,
      recentAIActions,
    ] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: {
          userId: user.id,
          startTime: { lt: dayEnd },
          endTime: { gt: dayStart },
        },
        include: { calendar: { select: { name: true, color: true } } },
        orderBy: { startTime: "asc" },
      }),
      prisma.calendarEvent.findMany({
        where: {
          userId: user.id,
          startTime: { gt: dayEnd, lte: weekAhead },
        },
        include: { calendar: { select: { name: true, color: true } } },
        orderBy: { startTime: "asc" },
        take: 6,
      }),
      prisma.task.findMany({
        where: {
          userId: user.id,
          status: { notIn: ["DONE", "CANCELLED"] },
          OR: [
            { dueDate: { gte: dayStart, lte: dayEnd } },
            { scheduledStart: { gte: dayStart, lte: dayEnd } },
            { isDailyPriority: true },
          ],
        },
        orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
        take: 10,
      }),
      prisma.task.findMany({
        where: {
          userId: user.id,
          status: { notIn: ["DONE", "CANCELLED"] },
          dueDate: { lt: dayStart },
        },
        orderBy: { dueDate: "asc" },
        take: 10,
      }),
      prisma.assignment.findMany({
        where: {
          userId: user.id,
          status: { in: ["PENDING", "IN_PROGRESS"] },
          dueDate: { gte: now, lte: weekAhead },
        },
        include: { course: { select: { code: true, name: true, color: true } } },
        orderBy: { dueDate: "asc" },
        take: 6,
      }),
      prisma.course.findMany({
        where: { userId: user.id },
        include: { chapters: { select: { status: true } } },
      }),
      prisma.project.findMany({
        where: { userId: user.id, status: { in: ["ACTIVE", "PLANNING"] } },
        include: {
          tasks: { select: { status: true } },
          milestones: { select: { isCompleted: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 5,
      }),
      prisma.habit.findMany({
        where: { userId: user.id, isActive: true },
      }),
      prisma.habitEntry.findMany({
        where: { userId: user.id, dateKey: todayKey, completed: true },
      }),
      prisma.transaction.findMany({
        where: {
          userId: user.id,
          date: { gte: monthStart, lte: monthEnd },
        },
      }),
      prisma.meeting.findMany({
        where: { userId: user.id, startTime: { gte: now, lte: weekAhead } },
        orderBy: { startTime: "asc" },
        take: 5,
      }),
      prisma.notification.count({
        where: { userId: user.id, isRead: false },
      }),
      prisma.aIAction.findMany({
        where: { userId: user.id, status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

    const academicSummary = courses.map((c) => {
      const total = c.chapters.length;
      const done = c.chapters.filter((ch) => ch.status === "COMPLETED").length;
      return {
        id: c.id,
        name: c.name,
        code: c.code,
        color: c.color,
        totalChapters: total,
        completedChapters: done,
        percent: total > 0 ? Math.round((done / total) * 100) : 0,
      };
    });

    const projectSummary = projects.map((p) => {
      const total = p.tasks.length;
      const done = p.tasks.filter((t) => t.status === "DONE").length;
      return {
        id: p.id,
        title: p.title,
        status: p.status,
        color: p.color,
        deadline: p.deadline,
        totalTasks: total,
        completedTasks: done,
        percent: total > 0 ? Math.round((done / total) * 100) : 0,
      };
    });

    const monthlyIncome = addMoney(
      ...monthTransactions
        .filter((t) => t.type === "INCOME")
        .map((t) => t.amount.toString())
    );
    const monthlyExpense = addMoney(
      ...monthTransactions
        .filter((t) => t.type === "EXPENSE")
        .map((t) => t.amount.toString())
    );

    const completedHabitIds = new Set(habitEntriesToday.map((e) => e.habitId));

    return NextResponse.json({
      preferences: prefs,
      todayEvents,
      upcomingEvents,
      todayTasks,
      overdueTasks,
      upcomingAssignments,
      academicSummary,
      projectSummary,
      habits: habits.map((h) => ({
        ...h,
        completedToday: completedHabitIds.has(h.id),
      })),
      finance: {
        currency: prefs.currency || "PKR",
        monthlyIncome: monthlyIncome.toFixed(2),
        monthlyExpense: monthlyExpense.toFixed(2),
        netBalance: subtractMoney(monthlyIncome, monthlyExpense).toFixed(2),
      },
      upcomingMeetings,
      unreadNotifications,
      pendingAIActions: recentAIActions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
