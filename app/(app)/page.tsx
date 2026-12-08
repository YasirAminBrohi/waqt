import { addDays } from "date-fns";
import { prisma } from "@/lib/database/prisma";
import { getUserPreferences, requireSessionUser } from "@/lib/auth/session";
import {
  getDayBoundsUtc,
  getMonthBoundsUtc,
  getTodayDateKey,
} from "@/lib/utils/date";
import { addMoney, subtractMoney } from "@/lib/utils/money";
import { DashboardClient } from "@/modules/dashboard/dashboard-client";

export default async function DashboardPage() {
  const user = await requireSessionUser();
  const prefs = await getUserPreferences(user.id);
  const tz = prefs.timezone || "Asia/Karachi";
  const now = new Date();
  const { start: dayStart, end: dayEnd } = getDayBoundsUtc(now, tz);
  const { start: monthStart, end: monthEnd } = getMonthBoundsUtc(now, tz);
  const weekAhead = addDays(dayEnd, 7);
  const todayKey = getTodayDateKey(tz);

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
    pendingAIActions,
  ] = await Promise.all([
    prisma.calendarEvent.findMany({
      where: { userId: user.id, startTime: { lt: dayEnd }, endTime: { gt: dayStart } },
      include: { calendar: { select: { name: true, color: true } } },
      orderBy: { startTime: "asc" },
    }),
    prisma.calendarEvent.findMany({
      where: { userId: user.id, startTime: { gt: dayEnd, lte: weekAhead } },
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
      include: { tasks: { select: { status: true } } },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    prisma.habit.findMany({ where: { userId: user.id, isActive: true } }),
    prisma.habitEntry.findMany({
      where: { userId: user.id, dateKey: todayKey, completed: true },
    }),
    prisma.transaction.findMany({
      where: { userId: user.id, date: { gte: monthStart, lte: monthEnd } },
    }),
    prisma.meeting.findMany({
      where: { userId: user.id, startTime: { gte: now, lte: weekAhead } },
      orderBy: { startTime: "asc" },
      take: 5,
    }),
    prisma.aIAction.findMany({
      where: { userId: user.id, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const completedHabitIds = new Set(habitEntriesToday.map((e) => e.habitId));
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

  const initialData = {
    preferences: {
      timezone: prefs.timezone,
      currency: prefs.currency,
      dateFormat: prefs.dateFormat,
      timeFormat: prefs.timeFormat,
      dashboardLayout: prefs.dashboardLayout as { hiddenWidgets?: string[] } | null,
    },
    todayEvents: todayEvents.map((e) => ({
      ...e,
      startTime: e.startTime.toISOString(),
      endTime: e.endTime.toISOString(),
    })),
    upcomingEvents: upcomingEvents.map((e) => ({
      ...e,
      startTime: e.startTime.toISOString(),
    })),
    todayTasks: todayTasks.map((t) => ({
      ...t,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    })),
    overdueTasks: overdueTasks.map((t) => ({
      ...t,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    })),
    upcomingAssignments: upcomingAssignments.map((a) => ({
      ...a,
      dueDate: a.dueDate ? a.dueDate.toISOString() : null,
    })),
    academicSummary: courses.map((c) => {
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
    }),
    projectSummary: projects.map((p) => {
      const total = p.tasks.length;
      const done = p.tasks.filter((t) => t.status === "DONE").length;
      return {
        id: p.id,
        title: p.title,
        color: p.color,
        totalTasks: total,
        completedTasks: done,
        percent: total > 0 ? Math.round((done / total) * 100) : 0,
      };
    }),
    habits: habits.map((h) => ({
      id: h.id,
      name: h.name,
      currentStreak: h.currentStreak,
      completedToday: completedHabitIds.has(h.id),
    })),
    finance: {
      currency: prefs.currency || "PKR",
      monthlyIncome: monthlyIncome.toFixed(2),
      monthlyExpense: monthlyExpense.toFixed(2),
      netBalance: subtractMoney(monthlyIncome, monthlyExpense).toFixed(2),
    },
    upcomingMeetings: upcomingMeetings.map((m) => ({
      id: m.id,
      title: m.title,
      startTime: m.startTime.toISOString(),
      type: m.type,
      location: m.location,
    })),
    pendingAIActions: pendingAIActions.map((a) => ({
      id: a.id,
      actionName: a.actionName,
      category: a.category,
      createdAt: a.createdAt.toISOString(),
    })),
  };

  return <DashboardClient userName={user.name || "Friend"} initialData={initialData} />;
}
