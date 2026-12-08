import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { AIActionCategory, AIPermissionLevel, LoanDirection, Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { provisionNewUser } from "@/lib/auth/provision";
import { detectCalendarConflicts, findAvailableSlots } from "@/lib/ai/scheduler";
import { approveAndExecuteAIAction, runAITool, undoAIAction } from "@/lib/ai/tools";
import { upsertTargetReminder } from "@/lib/notifications/service";

let userAId = "";
let userBId = "";

describe("PostgreSQL Domain & Security Integration", () => {
  beforeAll(async () => {
    const ts = Date.now();
    const [uA, uB] = await Promise.all([
      prisma.user.create({
        data: { email: `test-a-${ts}@waqt.local`, name: "Test A" },
      }),
      prisma.user.create({
        data: { email: `test-b-${ts}@waqt.local`, name: "Test B" },
      }),
    ]);
    userAId = uA.id;
    userBId = uB.id;
    await Promise.all([
      provisionNewUser(userAId),
      provisionNewUser(userBId),
    ]);
  });

  afterAll(async () => {
    if (userAId) await prisma.user.deleteMany({ where: { id: userAId } });
    if (userBId) await prisma.user.deleteMany({ where: { id: userBId } });
    await prisma.$disconnect();
  });

  it("provisions default regional preferences, calendar, categories, and AI permissions", async () => {
    const prefs = await prisma.userPreferences.findUnique({ where: { userId: userAId } });
    const cal = await prisma.calendar.findFirst({ where: { userId: userAId } });
    const cats = await prisma.financeCategory.count({ where: { userId: userAId } });
    const perms = await prisma.aIPermission.count({ where: { userId: userAId } });

    expect(prefs?.timezone).toBe("Asia/Karachi");
    expect(prefs?.currency).toBe("PKR");
    expect(prefs?.dateFormat).toBe("DD/MM/YYYY");
    expect(cal?.name).toBe("Personal");
    expect(cats).toBeGreaterThanOrEqual(10);
    expect(perms).toBeGreaterThanOrEqual(10);
  });

  it("detects calendar conflicts and avoids busy slots in AI scheduler", async () => {
    const cal = await prisma.calendar.findFirstOrThrow({ where: { userId: userAId } });
    const tomorrow = new Date(Date.now() + 24 * 3600_000);
    tomorrow.setHours(10, 0, 0, 0);
    const end = new Date(tomorrow.getTime() + 60 * 60_000);

    await prisma.calendarEvent.create({
      data: {
        userId: userAId,
        calendarId: cal.id,
        title: "Blocked Meeting",
        startTime: tomorrow,
        endTime: end,
      },
    });

    const conflicts = await detectCalendarConflicts({
      userId: userAId,
      startTime: new Date(tomorrow.getTime() + 15 * 60_000),
      endTime: new Date(end.getTime() + 15 * 60_000),
    });
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].title).toBe("Blocked Meeting");

    // User B must not see User A's conflict
    const userBConflicts = await detectCalendarConflicts({
      userId: userBId,
      startTime: tomorrow,
      endTime: end,
    });
    expect(userBConflicts.length).toBe(0);

    const slots = await findAvailableSlots({
      userId: userAId,
      date: tomorrow,
      durationMinutes: 60,
    });
    for (const s of slots) {
      const sStart = new Date(s.start).getTime();
      const sEnd = new Date(s.end).getTime();
      const overlapsBlocked = sStart < end.getTime() && sEnd > tomorrow.getTime();
      expect(overlapsBlocked).toBe(false);
    }
  });

  it("enforces AI APPROVE permission, logs action, executes on approval, and supports undo", async () => {
    await prisma.aIPermission.update({
      where: {
        userId_category: { userId: userAId, category: AIActionCategory.TASKS },
      },
      data: { level: AIPermissionLevel.APPROVE },
    });

    const pending = await runAITool({
      userId: userAId,
      toolName: "create_task",
      args: { title: "Integration Test Task" },
      trigger: "TEST",
    });

    expect(pending.status).toBe("AWAITING_APPROVAL");
    expect(pending.actionId).toBeDefined();

    // Task should NOT exist before approval
    const beforeCount = await prisma.task.count({
      where: { userId: userAId, title: "Integration Test Task" },
    });
    expect(beforeCount).toBe(0);

    // Approve & execute
    await approveAndExecuteAIAction(userAId, pending.actionId!);
    const afterCount = await prisma.task.count({
      where: { userId: userAId, title: "Integration Test Task" },
    });
    expect(afterCount).toBe(1);

    // Undo should remove the created task
    await undoAIAction(userAId, pending.actionId!);
    const afterUndoCount = await prisma.task.count({
      where: { userId: userAId, title: "Integration Test Task" },
    });
    expect(afterUndoCount).toBe(0);
  });

  it("tracks lending/borrowing records and schedules reminders 2h before due time by default", async () => {
    const givenAt = new Date();
    const dueDate = new Date(Date.now() + 24 * 3600_000);
    const loan = await prisma.loanRecord.create({
      data: {
        userId: userAId,
        direction: LoanDirection.LENT,
        personName: "Bilal",
        amount: new Prisma.Decimal("5000.00"),
        givenAt,
        dueDate,
      },
    });
    const reminder = await upsertTargetReminder({
      userId: userAId,
      targetType: "LOAN",
      targetId: loan.id,
      title: `Collect PKR 5000 from Bilal`,
      dueAt: dueDate,
    });
    expect(reminder).not.toBeNull();
    expect(dueDate.getTime() - reminder!.remindAt.getTime()).toBe(120 * 60_000);
  });
});
