import bcrypt from "bcryptjs";
import {
  ChapterStatus,
  GoalHorizon,
  HabitFrequency,
  MeetingType,
  Priority,
  Prisma,
  ProjectStatus,
  ReadingStatus,
  TaskStatus,
  TransactionType,
} from "@prisma/client";
import { addDays, setHours, setMinutes } from "date-fns";
import { prisma } from "../lib/database/prisma";
import { provisionNewUser } from "../lib/auth/provision";

async function main() {
  const email = "demo@waqt.app";
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log("Demo user already seeded:", email);
    return;
  }

  const passwordHash = await bcrypt.hash("WaqtDemo2026!", 12);
  const user = await prisma.user.create({
    data: {
      name: "Adi (WAQT Demo)",
      email,
      passwordHash,
    },
  });

  await provisionNewUser(user.id);

  const personalCal = await prisma.calendar.findFirstOrThrow({
    where: { userId: user.id, isDefault: true },
  });

  const studyCal = await prisma.calendar.create({
    data: {
      userId: user.id,
      name: "University & Study",
      color: "#0D9488",
    },
  });

  const now = new Date();
  const today10 = setMinutes(setHours(now, 10), 0);
  const today1130 = setMinutes(setHours(now, 11), 30);
  const today15 = setMinutes(setHours(now, 15), 0);
  const today16 = setMinutes(setHours(now, 16), 0);

  await prisma.calendarEvent.createMany({
    data: [
      {
        userId: user.id,
        calendarId: personalCal.id,
        title: "Morning Deep Work Block",
        startTime: today10,
        endTime: today1130,
        category: "FOCUS",
      },
      {
        userId: user.id,
        calendarId: studyCal.id,
        title: "Algorithms & Data Structures Seminar",
        startTime: today15,
        endTime: today16,
        location: "CS Building, Room 302",
        category: "ACADEMIC",
      },
    ],
  });

  const project = await prisma.project.create({
    data: {
      userId: user.id,
      title: "WAQT v1.0 Launch Readiness",
      description: "Finalize core workflows, documentation, and verification.",
      status: ProjectStatus.ACTIVE,
      priority: Priority.HIGH,
      deadline: addDays(now, 14),
      milestones: {
        create: [
          { title: "Schema & Auth Complete", isCompleted: true, sortOrder: 0 },
          { title: "Calendar & AI Scheduling", isCompleted: false, sortOrder: 1 },
        ],
      },
    },
  });

  const semester = await prisma.semester.create({
    data: {
      userId: user.id,
      academicYear: "2026-2027",
      name: "Fall 2026",
      isCurrent: true,
    },
  });

  const course = await prisma.course.create({
    data: {
      userId: user.id,
      semesterId: semester.id,
      name: "Data Structures & Algorithms",
      code: "CS-201",
      instructor: "Dr. Tariq",
      color: "#4F46E5",
      credits: 4,
    },
  });

  const chapter = await prisma.chapter.create({
    data: {
      userId: user.id,
      courseId: course.id,
      title: "Balanced Search Trees (AVL & Red-Black)",
      status: ChapterStatus.IN_PROGRESS,
      estimatedMinutes: 120,
      actualMinutes: 45,
      notes: "Review single/double rotations and worst-case height bound O(log n).",
    },
  });

  await prisma.assignment.create({
    data: {
      userId: user.id,
      courseId: course.id,
      chapterId: chapter.id,
      title: "AVL Tree Implementation Lab",
      dueDate: addDays(now, 4),
      weight: 15,
    },
  });

  await prisma.task.createMany({
    data: [
      {
        userId: user.id,
        title: "Review AVL rotation invariants",
        priority: Priority.HIGH,
        status: TaskStatus.TODO,
        dueDate: now,
        estimatedMinutes: 45,
        isDailyPriority: true,
        courseId: course.id,
        chapterId: chapter.id,
      },
      {
        userId: user.id,
        title: "Finalize project milestone checklist",
        priority: Priority.MEDIUM,
        status: TaskStatus.IN_PROGRESS,
        dueDate: addDays(now, 2),
        estimatedMinutes: 30,
        projectId: project.id,
      },
    ],
  });

  await prisma.note.create({
    data: {
      userId: user.id,
      title: "AVL Tree Rotation Cheat Sheet",
      content: "LL -> Right Rotate\nRR -> Left Rotate\nLR -> Left then Right\nRL -> Right then Left",
      tags: ["cs-201", "trees"],
      isPinned: true,
      linkedType: "CHAPTER",
      linkedId: chapter.id,
    },
  });

  await prisma.meeting.create({
    data: {
      userId: user.id,
      title: "Weekly Capstone Sync",
      type: MeetingType.UNIVERSITY,
      startTime: addDays(today15, 1),
      endTime: addDays(today16, 1),
      location: "Innovation Lab",
      agendaItems: {
        create: [
          { title: "Review sprint progress", sortOrder: 0 },
          { title: "Assign testing tasks", sortOrder: 1 },
        ],
      },
    },
  });

  await prisma.goal.create({
    data: {
      userId: user.id,
      title: "Complete 20 hours of focused study this month",
      horizon: GoalHorizon.MONTHLY,
      targetValue: 20,
      currentValue: 8,
      unit: "hrs",
    },
  });

  await prisma.habit.create({
    data: {
      userId: user.id,
      name: "Morning Planning & Fajr Routine",
      frequency: HabitFrequency.DAILY,
      targetCount: 1,
      currentStreak: 4,
      longestStreak: 12,
    },
  });

  const foodCat = await prisma.financeCategory.findFirst({
    where: { userId: user.id, name: "Food & Dining" },
  });

  await prisma.transaction.create({
    data: {
      userId: user.id,
      type: TransactionType.EXPENSE,
      amount: new Prisma.Decimal("850.00"),
      currency: "PKR",
      categoryId: foodCat?.id ?? null,
      date: now,
      description: "Lunch & Espresso",
      paymentMethod: "Cash",
    },
  });

  await prisma.book.create({
    data: {
      userId: user.id,
      title: "Deep Work",
      author: "Cal Newport",
      status: ReadingStatus.READING,
      totalPages: 296,
      currentPage: 112,
    },
  });

  await prisma.trip.create({
    data: {
      userId: user.id,
      name: "Hunza Autumn Retreat",
      destination: "Hunza Valley, Gilgit-Baltistan",
      startDate: addDays(now, 30),
      endDate: addDays(now, 35),
      budget: new Prisma.Decimal("85000.00"),
      currency: "PKR",
      packingItems: {
        create: [
          { name: "Thermal Jacket", category: "Clothing", quantity: 1 },
          { name: "Camera & Charger", category: "Electronics", quantity: 1 },
        ],
      },
    },
  });

  console.log("Seeded demo WAQT account:", email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
