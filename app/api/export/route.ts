import { NextResponse } from "next/server";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/security/audit";

export async function GET() {
  try {
    const user = await requireSessionUser();

    const [
      profile,
      preferences,
      calendars,
      events,
      tasks,
      projects,
      semesters,
      courses,
      notes,
      meetings,
      goals,
      habits,
      transactions,
      budgets,
      savingsGoals,
      subscriptions,
      loans,
      activities,
      sleepLogs,
      books,
      trips,
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: user.id },
        select: { id: true, name: true, email: true, createdAt: true },
      }),
      prisma.userPreferences.findUnique({ where: { userId: user.id } }),
      prisma.calendar.findMany({ where: { userId: user.id } }),
      prisma.calendarEvent.findMany({ where: { userId: user.id } }),
      prisma.task.findMany({ where: { userId: user.id }, include: { subtasks: true } }),
      prisma.project.findMany({ where: { userId: user.id }, include: { milestones: true } }),
      prisma.semester.findMany({ where: { userId: user.id } }),
      prisma.course.findMany({ where: { userId: user.id }, include: { chapters: true, assignments: true } }),
      prisma.note.findMany({ where: { userId: user.id } }),
      prisma.meeting.findMany({ where: { userId: user.id }, include: { agendaItems: true, decisions: true } }),
      prisma.goal.findMany({ where: { userId: user.id } }),
      prisma.habit.findMany({ where: { userId: user.id }, include: { entries: true } }),
      prisma.transaction.findMany({ where: { userId: user.id } }),
      prisma.budget.findMany({ where: { userId: user.id }, include: { allocations: true } }),
      prisma.savingsGoal.findMany({ where: { userId: user.id } }),
      prisma.subscription.findMany({ where: { userId: user.id } }),
      prisma.loanRecord.findMany({ where: { userId: user.id } }),
      prisma.activityLog.findMany({ where: { userId: user.id } }),
      prisma.sleepLog.findMany({ where: { userId: user.id } }),
      prisma.book.findMany({ where: { userId: user.id }, include: { highlights: true } }),
      prisma.trip.findMany({ where: { userId: user.id }, include: { itineraryItems: true, bookings: true, packingItems: true } }),
    ]);

    await recordAuditLog({
      userId: user.id,
      action: "USER_DATA_EXPORTED",
      resourceType: "User",
      resourceId: user.id,
    });

    const payload = {
      exportedAt: new Date().toISOString(),
      product: "WAQT",
      profile,
      preferences,
      calendars,
      events,
      tasks,
      projects,
      semesters,
      courses,
      notes,
      meetings,
      goals,
      habits,
      transactions,
      budgets,
      savingsGoals,
      subscriptions,
      loans,
      activities,
      sleepLogs,
      books,
      trips,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="waqt-export-${new Date()
          .toISOString()
          .slice(0, 10)}.json"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE() {
  try {
    const user = await requireSessionUser();
    await recordAuditLog({
      userId: user.id,
      action: "USER_ACCOUNT_DELETED",
      resourceType: "User",
      resourceId: user.id,
    });
    await prisma.user.delete({ where: { id: user.id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
