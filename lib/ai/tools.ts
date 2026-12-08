import {
  AIActionCategory,
  AIActionStatus,
  AIPermissionLevel,
  GoalHorizon,
  HabitFrequency,
  MediaType,
  Priority,
  Prisma,
  ReadingStatus,
  TaskStatus,
  TransactionType,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { findAvailableSlots } from "./scheduler";
import { getDayBoundsUtc, getWeekBoundsUtc } from "@/lib/utils/date";
import { getUserPreferences } from "@/lib/database/preferences";
import type { AIToolDefinition } from "./types";

export const WAQT_AI_TOOLS: AIToolDefinition[] = [
  {
    name: "create_task",
    description: "Create a new task in WAQT.",
    category: AIActionCategory.TASKS,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "URGENT"] },
        dueDate: { type: "string" },
        estimatedMinutes: { type: "number" },
        projectId: { type: "string" },
        courseId: { type: "string" },
      },
      required: ["title"],
    },
  },
  {
    name: "update_task",
    description: "Update an existing task by ID.",
    category: AIActionCategory.TASKS,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        taskId: { type: "string" },
        title: { type: "string" },
        status: { type: "string", enum: ["INBOX", "TODO", "IN_PROGRESS", "DONE", "CANCELLED"] },
        priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "URGENT"] },
        dueDate: { type: "string" },
      },
      required: ["taskId"],
    },
  },
  {
    name: "complete_task",
    description: "Mark a task as DONE.",
    category: AIActionCategory.TASKS,
    isMutation: true,
    parameters: {
      type: "object",
      properties: { taskId: { type: "string" } },
      required: ["taskId"],
    },
  },
  {
    name: "create_event",
    description: "Create a calendar event.",
    category: AIActionCategory.CALENDAR,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        startTime: { type: "string" },
        endTime: { type: "string" },
        location: { type: "string" },
        description: { type: "string" },
      },
      required: ["title", "startTime", "endTime"],
    },
  },
  {
    name: "update_event",
    description: "Update an existing calendar event.",
    category: AIActionCategory.CALENDAR,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        eventId: { type: "string" },
        title: { type: "string" },
        startTime: { type: "string" },
        endTime: { type: "string" },
        location: { type: "string" },
      },
      required: ["eventId"],
    },
  },
  {
    name: "find_available_slots",
    description: "Find conflict-free time slots on a given date.",
    category: AIActionCategory.CALENDAR,
    isMutation: false,
    parameters: {
      type: "object",
      properties: {
        date: { type: "string" },
        durationMinutes: { type: "number" },
      },
      required: ["durationMinutes"],
    },
  },
  {
    name: "schedule_task",
    description: "Schedule an existing task into a time block.",
    category: AIActionCategory.CALENDAR,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        taskId: { type: "string" },
        scheduledStart: { type: "string" },
        scheduledEnd: { type: "string" },
      },
      required: ["taskId", "scheduledStart", "scheduledEnd"],
    },
  },
  {
    name: "schedule_study_session",
    description: "Schedule a study session for a course or chapter.",
    category: AIActionCategory.STUDY,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        courseId: { type: "string" },
        chapterId: { type: "string" },
        plannedStart: { type: "string" },
        plannedEnd: { type: "string" },
      },
      required: ["title", "plannedStart", "plannedEnd"],
    },
  },
  {
    name: "create_note",
    description: "Create a personal knowledge note.",
    category: AIActionCategory.NOTES,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        content: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["title", "content"],
    },
  },
  {
    name: "create_project",
    description: "Create a project.",
    category: AIActionCategory.PROJECTS,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        deadline: { type: "string" },
        priority: { type: "string" },
      },
      required: ["title"],
    },
  },
  {
    name: "create_course",
    description: "Create an academic course.",
    category: AIActionCategory.STUDY,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        code: { type: "string" },
        instructor: { type: "string" },
      },
      required: ["name", "code"],
    },
  },
  {
    name: "create_chapter",
    description: "Create a chapter inside a course.",
    category: AIActionCategory.STUDY,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        courseId: { type: "string" },
        title: { type: "string" },
        estimatedMinutes: { type: "number" },
      },
      required: ["courseId", "title"],
    },
  },
  {
    name: "record_transaction",
    description: "Record an income or expense transaction in PKR or user currency.",
    category: AIActionCategory.FINANCE,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        amount: { type: "number" },
        description: { type: "string" },
        date: { type: "string" },
      },
      required: ["type", "amount", "description"],
    },
  },
  {
    name: "create_goal",
    description: "Create a personal goal.",
    category: AIActionCategory.GOALS,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        horizon: { type: "string", enum: ["DAILY", "WEEKLY", "MONTHLY", "LONG_TERM"] },
        targetValue: { type: "number" },
        unit: { type: "string" },
      },
      required: ["title"],
    },
  },
  {
    name: "create_habit",
    description: "Create a habit to track.",
    category: AIActionCategory.GOALS,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        frequency: { type: "string", enum: ["DAILY", "WEEKLY"] },
        targetCount: { type: "number" },
      },
      required: ["name"],
    },
  },
  {
    name: "create_reading_entry",
    description: "Add a book or article to the Reading library.",
    category: AIActionCategory.READING,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        author: { type: "string" },
        mediaType: { type: "string", enum: ["BOOK", "ARTICLE"] },
        status: { type: "string", enum: ["TO_READ", "READING", "COMPLETED"] },
      },
      required: ["title"],
    },
  },
  {
    name: "create_trip",
    description: "Create a travel trip plan.",
    category: AIActionCategory.TRAVEL,
    isMutation: true,
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        destination: { type: "string" },
        startDate: { type: "string" },
        endDate: { type: "string" },
        budget: { type: "number" },
      },
      required: ["name", "destination", "startDate", "endDate"],
    },
  },
  {
    name: "summarize_day",
    description: "Summarize today's events, tasks, deadlines, and habits.",
    category: AIActionCategory.CALENDAR,
    isMutation: false,
    parameters: { type: "object", properties: { date: { type: "string" } } },
  },
  {
    name: "generate_weekly_plan",
    description: "Generate a realistic weekly plan based on tasks, deadlines, and calendar availability.",
    category: AIActionCategory.CALENDAR,
    isMutation: false,
    parameters: { type: "object", properties: {} },
  },
  {
    name: "search_records",
    description: "Search across WAQT tasks, events, notes, projects, courses, books, and trips.",
    category: AIActionCategory.TASKS,
    isMutation: false,
    parameters: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
    },
  },
];

export async function getUserPermissionLevel(
  userId: string,
  category: AIActionCategory
): Promise<AIPermissionLevel> {
  const perm = await prisma.aIPermission.findUnique({
    where: { userId_category: { userId, category } },
  });
  return perm?.level ?? AIPermissionLevel.APPROVE;
}

export async function runAITool(params: {
  userId: string;
  toolName: string;
  args: Record<string, unknown>;
  trigger: string;
  conversationId?: string;
  forceApprove?: boolean;
}) {
  const def = WAQT_AI_TOOLS.find((t) => t.name === params.toolName);
  if (!def) {
    throw new Error(`Unknown AI tool: ${params.toolName}`);
  }

  if (def.isMutation && !params.forceApprove) {
    const level = await getUserPermissionLevel(params.userId, def.category);
    if (level === AIPermissionLevel.SUGGEST || level === AIPermissionLevel.APPROVE) {
      const action = await prisma.aIAction.create({
        data: {
          userId: params.userId,
          conversationId: params.conversationId,
          actionName: def.name,
          category: def.category,
          trigger: params.trigger,
          payload: params.args as Prisma.InputJsonValue,
          status: AIActionStatus.PENDING,
        },
      });
      return {
        status: level === AIPermissionLevel.SUGGEST ? "SUGGESTED" : "AWAITING_APPROVAL",
        actionId: action.id,
        actionName: def.name,
        payload: params.args,
      };
    }
  }

  const result = await executeToolDirect(params.userId, def.name, params.args);

  if (def.isMutation) {
    const action = await prisma.aIAction.create({
      data: {
        userId: params.userId,
        conversationId: params.conversationId,
        actionName: def.name,
        category: def.category,
        trigger: params.trigger,
        targetType: result.targetType,
        targetId: result.targetId,
        payload: params.args as Prisma.InputJsonValue,
        beforeState: result.beforeState
          ? (result.beforeState as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        afterState: result.afterState
          ? (result.afterState as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        status: AIActionStatus.EXECUTED,
        executedAt: new Date(),
      },
    });
    return { status: "EXECUTED", actionId: action.id, data: result.data };
  }

  return { status: "EXECUTED", data: result.data };
}

export async function approveAndExecuteAIAction(userId: string, actionId: string) {
  const action = await prisma.aIAction.findFirst({
    where: { id: actionId, userId },
  });
  if (!action) throw new Error("AI action not found");
  if (action.status !== AIActionStatus.PENDING) {
    throw new Error(`Action is already ${action.status}`);
  }

  const result = await executeToolDirect(
    userId,
    action.actionName,
    (action.payload as Record<string, unknown>) ?? {}
  );

  const updated = await prisma.aIAction.update({
    where: { id: action.id },
    data: {
      status: AIActionStatus.EXECUTED,
      targetType: result.targetType,
      targetId: result.targetId,
      beforeState: result.beforeState
        ? (result.beforeState as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      afterState: result.afterState
        ? (result.afterState as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      executedAt: new Date(),
    },
  });

  return { action: updated, data: result.data };
}

export async function undoAIAction(userId: string, actionId: string) {
  const action = await prisma.aIAction.findFirst({
    where: { id: actionId, userId },
  });
  if (!action) throw new Error("AI action not found");
  if (action.status !== AIActionStatus.EXECUTED || !action.targetId) {
    throw new Error("Only executed actions with a recorded target can be undone");
  }

  switch (action.targetType) {
    case "Task":
      if (action.actionName === "create_task") {
        await prisma.task.deleteMany({ where: { id: action.targetId, userId } });
      } else if (action.beforeState) {
        const before = action.beforeState as { status?: TaskStatus; title?: string };
        await prisma.task.updateMany({
          where: { id: action.targetId, userId },
          data: { status: before.status, title: before.title },
        });
      }
      break;
    case "CalendarEvent":
      if (action.actionName === "create_event") {
        await prisma.calendarEvent.deleteMany({ where: { id: action.targetId, userId } });
      }
      break;
    case "Note":
      await prisma.note.deleteMany({ where: { id: action.targetId, userId } });
      break;
    case "Transaction":
      await prisma.transaction.deleteMany({ where: { id: action.targetId, userId } });
      break;
    case "StudySession":
      await prisma.studySession.deleteMany({ where: { id: action.targetId, userId } });
      break;
    case "Book":
      await prisma.book.deleteMany({ where: { id: action.targetId, userId } });
      break;
    case "Trip":
      await prisma.trip.deleteMany({ where: { id: action.targetId, userId } });
      break;
    default:
      throw new Error(`Undo not supported for ${action.targetType}`);
  }

  return prisma.aIAction.update({
    where: { id: action.id },
    data: { status: AIActionStatus.UNDONE },
  });
}

async function executeToolDirect(
  userId: string,
  name: string,
  args: Record<string, unknown>
): Promise<{
  targetType?: string;
  targetId?: string;
  beforeState?: unknown;
  afterState?: unknown;
  data: unknown;
}> {
  switch (name) {
    case "create_task": {
      const schema = z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        priority: z.nativeEnum(Priority).optional(),
        dueDate: z.string().optional(),
        estimatedMinutes: z.number().int().positive().optional(),
        projectId: z.string().uuid().optional(),
        courseId: z.string().uuid().optional(),
      });
      const input = schema.parse(args);
      const task = await prisma.task.create({
        data: {
          userId,
          title: input.title,
          description: input.description,
          priority: input.priority ?? Priority.MEDIUM,
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          estimatedMinutes: input.estimatedMinutes ?? null,
          projectId: input.projectId ?? null,
          courseId: input.courseId ?? null,
        },
      });
      return { targetType: "Task", targetId: task.id, afterState: task, data: task };
    }

    case "update_task": {
      const schema = z.object({
        taskId: z.string().uuid(),
        title: z.string().optional(),
        status: z.nativeEnum(TaskStatus).optional(),
        priority: z.nativeEnum(Priority).optional(),
        dueDate: z.string().optional(),
      });
      const input = schema.parse(args);
      const before = await prisma.task.findFirstOrThrow({
        where: { id: input.taskId, userId },
      });
      const updated = await prisma.task.update({
        where: { id: before.id },
        data: {
          title: input.title ?? before.title,
          status: input.status ?? before.status,
          priority: input.priority ?? before.priority,
          dueDate: input.dueDate ? new Date(input.dueDate) : before.dueDate,
          completedAt:
            input.status === TaskStatus.DONE ? new Date() : before.completedAt,
        },
      });
      return {
        targetType: "Task",
        targetId: updated.id,
        beforeState: before,
        afterState: updated,
        data: updated,
      };
    }

    case "complete_task": {
      const { taskId } = z.object({ taskId: z.string().uuid() }).parse(args);
      const before = await prisma.task.findFirstOrThrow({
        where: { id: taskId, userId },
      });
      const updated = await prisma.task.update({
        where: { id: before.id },
        data: { status: TaskStatus.DONE, completedAt: new Date() },
      });
      return {
        targetType: "Task",
        targetId: updated.id,
        beforeState: before,
        afterState: updated,
        data: updated,
      };
    }

    case "create_event": {
      const schema = z.object({
        title: z.string().min(1),
        startTime: z.string(),
        endTime: z.string(),
        location: z.string().optional(),
        description: z.string().optional(),
      });
      const input = schema.parse(args);
      let cal = await prisma.calendar.findFirst({
        where: { userId, isDefault: true },
      });
      if (!cal) {
        cal = await prisma.calendar.create({
          data: { userId, name: "Personal", isDefault: true },
        });
      }
      const event = await prisma.calendarEvent.create({
        data: {
          userId,
          calendarId: cal.id,
          title: input.title,
          startTime: new Date(input.startTime),
          endTime: new Date(input.endTime),
          location: input.location,
          description: input.description,
        },
      });
      return {
        targetType: "CalendarEvent",
        targetId: event.id,
        afterState: event,
        data: event,
      };
    }

    case "update_event": {
      const schema = z.object({
        eventId: z.string().uuid(),
        title: z.string().optional(),
        startTime: z.string().optional(),
        endTime: z.string().optional(),
        location: z.string().optional(),
      });
      const input = schema.parse(args);
      const before = await prisma.calendarEvent.findFirstOrThrow({
        where: { id: input.eventId, userId },
      });
      const updated = await prisma.calendarEvent.update({
        where: { id: before.id },
        data: {
          title: input.title ?? before.title,
          startTime: input.startTime ? new Date(input.startTime) : before.startTime,
          endTime: input.endTime ? new Date(input.endTime) : before.endTime,
          location: input.location ?? before.location,
        },
      });
      return {
        targetType: "CalendarEvent",
        targetId: updated.id,
        beforeState: before,
        afterState: updated,
        data: updated,
      };
    }

    case "find_available_slots": {
      const schema = z.object({
        date: z.string().optional(),
        durationMinutes: z.number().int().min(15).max(480).default(60),
      });
      const input = schema.parse(args);
      const slots = await findAvailableSlots({
        userId,
        date: input.date ? new Date(input.date) : new Date(),
        durationMinutes: input.durationMinutes,
      });
      return { data: { slots } };
    }

    case "schedule_task": {
      const schema = z.object({
        taskId: z.string().uuid(),
        scheduledStart: z.string(),
        scheduledEnd: z.string(),
      });
      const input = schema.parse(args);
      const before = await prisma.task.findFirstOrThrow({
        where: { id: input.taskId, userId },
      });
      const updated = await prisma.task.update({
        where: { id: before.id },
        data: {
          scheduledStart: new Date(input.scheduledStart),
          scheduledEnd: new Date(input.scheduledEnd),
        },
      });
      return {
        targetType: "Task",
        targetId: updated.id,
        beforeState: before,
        afterState: updated,
        data: updated,
      };
    }

    case "schedule_study_session": {
      const schema = z.object({
        title: z.string().min(1),
        courseId: z.string().uuid().optional(),
        chapterId: z.string().uuid().optional(),
        plannedStart: z.string(),
        plannedEnd: z.string(),
      });
      const input = schema.parse(args);
      let courseId = input.courseId;
      if (!courseId) {
        const existingCourse = await prisma.course.findFirst({ where: { userId } });
        if (existingCourse) {
          courseId = existingCourse.id;
        } else {
          const sem = await prisma.semester.create({
            data: { userId, academicYear: "2026-2027", name: "Current Semester", isCurrent: true },
          });
          const c = await prisma.course.create({
            data: { userId, semesterId: sem.id, name: "General Study", code: "GEN-101" },
          });
          courseId = c.id;
        }
      }
      const session = await prisma.studySession.create({
        data: {
          userId,
          courseId,
          chapterId: input.chapterId ?? null,
          title: input.title,
          plannedStart: new Date(input.plannedStart),
          plannedEnd: new Date(input.plannedEnd),
        },
      });
      return {
        targetType: "StudySession",
        targetId: session.id,
        afterState: session,
        data: session,
      };
    }

    case "create_note": {
      const schema = z.object({
        title: z.string().min(1),
        content: z.string().default(""),
        tags: z.array(z.string()).optional(),
      });
      const input = schema.parse(args);
      const note = await prisma.note.create({
        data: {
          userId,
          title: input.title,
          content: input.content,
          tags: input.tags ?? [],
        },
      });
      return { targetType: "Note", targetId: note.id, afterState: note, data: note };
    }

    case "create_project": {
      const schema = z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        deadline: z.string().optional(),
        priority: z.nativeEnum(Priority).optional(),
      });
      const input = schema.parse(args);
      const project = await prisma.project.create({
        data: {
          userId,
          title: input.title,
          description: input.description,
          deadline: input.deadline ? new Date(input.deadline) : null,
          priority: input.priority ?? Priority.MEDIUM,
        },
      });
      return {
        targetType: "Project",
        targetId: project.id,
        afterState: project,
        data: project,
      };
    }

    case "create_course": {
      const schema = z.object({
        name: z.string().min(1),
        code: z.string().min(1),
        instructor: z.string().optional(),
      });
      const input = schema.parse(args);
      let semester = await prisma.semester.findFirst({
        where: { userId, isCurrent: true },
      });
      if (!semester) {
        semester = await prisma.semester.create({
          data: { userId, academicYear: "2026-2027", name: "Current Semester", isCurrent: true },
        });
      }
      const course = await prisma.course.create({
        data: {
          userId,
          semesterId: semester.id,
          name: input.name,
          code: input.code,
          instructor: input.instructor,
        },
      });
      return { targetType: "Course", targetId: course.id, afterState: course, data: course };
    }

    case "create_chapter": {
      const schema = z.object({
        courseId: z.string().uuid(),
        title: z.string().min(1),
        estimatedMinutes: z.number().int().optional(),
      });
      const input = schema.parse(args);
      await prisma.course.findFirstOrThrow({ where: { id: input.courseId, userId } });
      const chapter = await prisma.chapter.create({
        data: {
          userId,
          courseId: input.courseId,
          title: input.title,
          estimatedMinutes: input.estimatedMinutes ?? 60,
        },
      });
      return {
        targetType: "Chapter",
        targetId: chapter.id,
        afterState: chapter,
        data: chapter,
      };
    }

    case "record_transaction": {
      const schema = z.object({
        type: z.nativeEnum(TransactionType),
        amount: z.number().positive(),
        description: z.string().min(1),
        date: z.string().optional(),
      });
      const input = schema.parse(args);
      const prefs = await getUserPreferences(userId);
      const tx = await prisma.transaction.create({
        data: {
          userId,
          type: input.type,
          amount: new Prisma.Decimal(input.amount.toFixed(2)),
          currency: prefs.currency || "PKR",
          description: input.description,
          date: input.date ? new Date(input.date) : new Date(),
        },
      });
      return {
        targetType: "Transaction",
        targetId: tx.id,
        afterState: tx,
        data: tx,
      };
    }

    case "create_goal": {
      const schema = z.object({
        title: z.string().min(1),
        horizon: z.nativeEnum(GoalHorizon).optional(),
        targetValue: z.number().positive().optional(),
        unit: z.string().optional(),
      });
      const input = schema.parse(args);
      const goal = await prisma.goal.create({
        data: {
          userId,
          title: input.title,
          horizon: input.horizon ?? GoalHorizon.MONTHLY,
          targetValue: input.targetValue ?? 100,
          unit: input.unit ?? "%",
        },
      });
      return { targetType: "Goal", targetId: goal.id, afterState: goal, data: goal };
    }

    case "create_habit": {
      const schema = z.object({
        name: z.string().min(1),
        frequency: z.nativeEnum(HabitFrequency).optional(),
        targetCount: z.number().int().positive().optional(),
      });
      const input = schema.parse(args);
      const habit = await prisma.habit.create({
        data: {
          userId,
          name: input.name,
          frequency: input.frequency ?? HabitFrequency.DAILY,
          targetCount: input.targetCount ?? 1,
        },
      });
      return { targetType: "Habit", targetId: habit.id, afterState: habit, data: habit };
    }

    case "create_reading_entry": {
      const schema = z.object({
        title: z.string().min(1),
        author: z.string().optional(),
        mediaType: z.nativeEnum(MediaType).optional(),
        status: z.nativeEnum(ReadingStatus).optional(),
      });
      const input = schema.parse(args);
      const book = await prisma.book.create({
        data: {
          userId,
          title: input.title,
          author: input.author,
          mediaType: input.mediaType ?? MediaType.BOOK,
          status: input.status ?? ReadingStatus.TO_READ,
        },
      });
      return { targetType: "Book", targetId: book.id, afterState: book, data: book };
    }

    case "create_trip": {
      const schema = z.object({
        name: z.string().min(1),
        destination: z.string().min(1),
        startDate: z.string(),
        endDate: z.string(),
        budget: z.number().nonnegative().optional(),
      });
      const input = schema.parse(args);
      const prefs = await getUserPreferences(userId);
      const trip = await prisma.trip.create({
        data: {
          userId,
          name: input.name,
          destination: input.destination,
          startDate: new Date(input.startDate),
          endDate: new Date(input.endDate),
          budget: input.budget !== undefined ? new Prisma.Decimal(input.budget.toFixed(2)) : null,
          currency: prefs.currency || "PKR",
        },
      });
      return { targetType: "Trip", targetId: trip.id, afterState: trip, data: trip };
    }

    case "summarize_day": {
      const prefs = await getUserPreferences(userId);
      const targetDate = args.date ? new Date(String(args.date)) : new Date();
      const { start, end } = getDayBoundsUtc(targetDate, prefs.timezone);
      const [events, tasks, studySessions, habits] = await Promise.all([
        prisma.calendarEvent.findMany({
          where: { userId, startTime: { lt: end }, endTime: { gt: start } },
          orderBy: { startTime: "asc" },
        }),
        prisma.task.findMany({
          where: {
            userId,
            status: { notIn: ["DONE", "CANCELLED"] },
            OR: [{ dueDate: { lte: end } }, { scheduledStart: { gte: start, lte: end } }],
          },
          orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
        }),
        prisma.studySession.findMany({
          where: { userId, plannedStart: { gte: start, lte: end } },
        }),
        prisma.habit.findMany({ where: { userId, isActive: true } }),
      ]);
      return {
        data: {
          date: targetDate.toISOString(),
          eventCount: events.length,
          events: events.map((e) => ({ title: e.title, startTime: e.startTime, endTime: e.endTime })),
          openTaskCount: tasks.length,
          topTasks: tasks.slice(0, 5).map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueDate: t.dueDate })),
          studySessionsCount: studySessions.length,
          activeHabitsCount: habits.length,
        },
      };
    }

    case "generate_weekly_plan": {
      const prefs = await getUserPreferences(userId);
      const { start, end } = getWeekBoundsUtc(new Date(), prefs.timezone, prefs.weekStartsOn === 0 ? 0 : 1);
      const [events, tasks, assignments] = await Promise.all([
        prisma.calendarEvent.findMany({
          where: { userId, startTime: { gte: start, lte: end } },
          orderBy: { startTime: "asc" },
        }),
        prisma.task.findMany({
          where: { userId, status: { notIn: ["DONE", "CANCELLED"] } },
          orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
          take: 15,
        }),
        prisma.assignment.findMany({
          where: { userId, status: { in: ["PENDING", "IN_PROGRESS"] }, dueDate: { gte: start, lte: end } },
          include: { course: true },
        }),
      ]);
      const slotsToday = await findAvailableSlots({
        userId,
        date: new Date(),
        durationMinutes: 60,
      });
      return {
        data: {
          weekRange: { start, end },
          scheduledEvents: events.length,
          prioritizedTasks: tasks.map((t) => ({ id: t.id, title: t.title, priority: t.priority, estimatedMinutes: t.estimatedMinutes })),
          upcomingAssignments: assignments.map((a) => ({ title: a.title, course: a.course.code, dueDate: a.dueDate })),
          openSlotsToday: slotsToday.slice(0, 4),
        },
      };
    }

    case "search_records": {
      const { query } = z.object({ query: z.string().min(1) }).parse(args);
      const q = query.trim();
      const [tasks, events, notes, projects, courses, books, trips] = await Promise.all([
        prisma.task.findMany({ where: { userId, title: { contains: q, mode: "insensitive" } }, take: 5 }),
        prisma.calendarEvent.findMany({ where: { userId, title: { contains: q, mode: "insensitive" } }, take: 5 }),
        prisma.note.findMany({ where: { userId, title: { contains: q, mode: "insensitive" } }, take: 5 }),
        prisma.project.findMany({ where: { userId, title: { contains: q, mode: "insensitive" } }, take: 5 }),
        prisma.course.findMany({ where: { userId, name: { contains: q, mode: "insensitive" } }, take: 5 }),
        prisma.book.findMany({ where: { userId, title: { contains: q, mode: "insensitive" } }, take: 5 }),
        prisma.trip.findMany({ where: { userId, name: { contains: q, mode: "insensitive" } }, take: 5 }),
      ]);
      return { data: { tasks, events, notes, projects, courses, books, trips } };
    }

    default:
      throw new Error(`Unhandled tool: ${name}`);
  }
}
