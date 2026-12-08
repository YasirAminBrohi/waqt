import { classroom as googleClassroomApi, type classroom_v1 } from "@googleapis/classroom";
import {
  AssignmentStatus,
  EventSource,
  Priority,
  Prisma,
  TaskStatus,
} from "@prisma/client";
import { fromZonedTime } from "date-fns-tz";
import { prisma } from "@/lib/database/prisma";
import { getUserPreferences } from "@/lib/database/preferences";
import { recordAuditLog } from "@/lib/security/audit";
import { getAuthorizedGoogleClient } from "./oauth";

const GCR_SOURCE = "GOOGLE_CLASSROOM";
const COURSE_PALETTE = [
  "#4F46E5",
  "#0D9488",
  "#2563EB",
  "#7C3AED",
  "#EA580C",
  "#16A34A",
  "#DB2777",
];

export interface ClassroomSyncSummary {
  coursesSynced: number;
  assignmentsSynced: number;
  tasksSynced: number;
  calendarEventsSynced: number;
  announcementsSynced: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function parseClassroomDueDate(
  dueDate?: classroom_v1.Schema$Date | null,
  dueTime?: classroom_v1.Schema$TimeOfDay | null,
  timezone = "Asia/Karachi"
): Date | null {
  if (!dueDate?.year || !dueDate?.month || !dueDate?.day) {
    return null;
  }
  const hour = dueTime?.hours ?? 23;
  const minute = dueTime?.minutes ?? 59;
  const localIso = `${dueDate.year}-${pad2(dueDate.month)}-${pad2(dueDate.day)}T${pad2(hour)}:${pad2(minute)}:00`;
  return fromZonedTime(localIso, timezone);
}

function deriveCourseCode(course: classroom_v1.Schema$Course): string {
  const section = course.section?.trim();
  if (section && section.length <= 16) return section;
  const name = (course.name || "COURSE").trim();
  const codeMatch = name.match(/\b([A-Z]{2,5}[-\s]?\d{2,4})\b/i);
  if (codeMatch) return codeMatch[1].toUpperCase();
  return name.slice(0, 14).toUpperCase();
}

function mapAssignmentStatus(
  submissionState?: string | null,
  assignedGrade?: number | null
): { assignmentStatus: AssignmentStatus; taskStatus: TaskStatus } {
  if (submissionState === "RETURNED" || assignedGrade !== undefined && assignedGrade !== null) {
    return { assignmentStatus: AssignmentStatus.GRADED, taskStatus: TaskStatus.DONE };
  }
  if (submissionState === "TURNED_IN") {
    return { assignmentStatus: AssignmentStatus.SUBMITTED, taskStatus: TaskStatus.DONE };
  }
  return { assignmentStatus: AssignmentStatus.PENDING, taskStatus: TaskStatus.TODO };
}

export async function syncGoogleClassroom(
  userId: string
): Promise<ClassroomSyncSummary> {
  const [{ client }, prefs] = await Promise.all([
    getAuthorizedGoogleClient(userId),
    getUserPreferences(userId),
  ]);

  const api = googleClassroomApi({ version: "v1", auth: client });

  let gcrCourses: classroom_v1.Schema$Course[] = [];
  try {
    const coursesRes = await api.courses.list({
      courseStates: ["ACTIVE"],
      pageSize: 50,
    });
    gcrCourses = coursesRes.data.courses ?? [];
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (/insufficient|permission|scope|403/i.test(msg)) {
      throw new Error(
        "Google Classroom permission not granted yet. Click 'Reconnect Google' in Settings (or here) to authorize Classroom access."
      );
    }
    throw error;
  }

  let semester = await prisma.semester.findFirst({
    where: { userId, isCurrent: true },
  });
  if (!semester) {
    const nowYear = new Date().getFullYear();
    semester = await prisma.semester.create({
      data: {
        userId,
        academicYear: `${nowYear}-${nowYear + 1}`,
        name: "Current Semester",
        isCurrent: true,
      },
    });
  }

  let studyCalendar = await prisma.calendar.findFirst({
    where: {
      userId,
      OR: [{ name: { contains: "Study", mode: "insensitive" } }, { isDefault: true }],
    },
    orderBy: { isDefault: "asc" },
  });
  if (!studyCalendar) {
    studyCalendar = await prisma.calendar.create({
      data: {
        userId,
        name: "Personal",
        color: "#4F46E5",
        isDefault: true,
      },
    });
  }

  const summary: ClassroomSyncSummary = {
    coursesSynced: 0,
    assignmentsSynced: 0,
    tasksSynced: 0,
    calendarEventsSynced: 0,
    announcementsSynced: 0,
  };

  for (let i = 0; i < gcrCourses.length; i++) {
    const gcrCourse = gcrCourses[i];
    if (!gcrCourse.id) continue;

    const courseColor = COURSE_PALETTE[i % COURSE_PALETTE.length];
    const courseCode = deriveCourseCode(gcrCourse);

    const resources: Array<{ title: string; url: string; type: string }> = [];
    if (gcrCourse.alternateLink) {
      resources.push({
        title: "Open in Google Classroom",
        url: gcrCourse.alternateLink,
        type: "CLASSROOM",
      });
    }

    try {
      const matRes = await api.courses.courseWorkMaterials.list({
        courseId: gcrCourse.id,
        pageSize: 20,
      });
      for (const mat of matRes.data.courseWorkMaterial ?? []) {
        if (mat.title && mat.alternateLink) {
          resources.push({
            title: mat.title,
            url: mat.alternateLink,
            type: "MATERIAL",
          });
        }
      }
    } catch {
      // Materials endpoint may be unavailable depending on course permissions
    }

    const course = await prisma.course.upsert({
      where: {
        userId_externalSource_externalId: {
          userId,
          externalSource: GCR_SOURCE,
          externalId: gcrCourse.id,
        },
      },
      update: {
        name: gcrCourse.name || "Untitled Course",
        code: courseCode,
        description:
          gcrCourse.descriptionHeading ||
          gcrCourse.description ||
          (gcrCourse.room ? `Room: ${gcrCourse.room}` : undefined),
        resources: resources as unknown as Prisma.InputJsonValue,
      },
      create: {
        userId,
        semesterId: semester.id,
        name: gcrCourse.name || "Untitled Course",
        code: courseCode,
        description:
          gcrCourse.descriptionHeading ||
          gcrCourse.description ||
          (gcrCourse.room ? `Room: ${gcrCourse.room}` : null),
        color: courseColor,
        resources: resources as unknown as Prisma.InputJsonValue,
        externalSource: GCR_SOURCE,
        externalId: gcrCourse.id,
      },
    });
    summary.coursesSynced++;

    // Fetch assignments (courseWork) + student submission state
    let works: classroom_v1.Schema$CourseWork[] = [];
    try {
      const workRes = await api.courses.courseWork.list({
        courseId: gcrCourse.id,
        orderBy: "dueDate desc",
        pageSize: 50,
      });
      works = workRes.data.courseWork ?? [];
    } catch {
      works = [];
    }

    const submissionMap = new Map<
      string,
      { state?: string | null; assignedGrade?: number | null }
    >();
    try {
      const subRes = await api.courses.courseWork.studentSubmissions.list({
        courseId: gcrCourse.id,
        courseWorkId: "-",
        pageSize: 100,
      });
      for (const sub of subRes.data.studentSubmissions ?? []) {
        if (sub.courseWorkId) {
          submissionMap.set(sub.courseWorkId, {
            state: sub.state,
            assignedGrade: sub.assignedGrade,
          });
        }
      }
    } catch {
      // Teacher accounts or restricted views may not return "me" submissions
    }

    for (const work of works) {
      if (!work.id || !work.title) continue;
      const sub = submissionMap.get(work.id);
      const { assignmentStatus, taskStatus } = mapAssignmentStatus(
        sub?.state,
        sub?.assignedGrade
      );
      const dueDate = parseClassroomDueDate(
        work.dueDate,
        work.dueTime,
        prefs.timezone
      );
      const scoreText =
        sub?.assignedGrade !== undefined && sub?.assignedGrade !== null
          ? work.maxPoints
            ? `${sub.assignedGrade}/${work.maxPoints}`
            : String(sub.assignedGrade)
          : undefined;

      const assignment = await prisma.assignment.upsert({
        where: {
          userId_externalSource_externalId: {
            userId,
            externalSource: GCR_SOURCE,
            externalId: work.id,
          },
        },
        update: {
          courseId: course.id,
          title: work.title,
          description: work.description ?? null,
          dueDate,
          status: assignmentStatus,
          weight: work.maxPoints ?? null,
          score: scoreText ?? null,
          externalUrl: work.alternateLink ?? null,
        },
        create: {
          userId,
          courseId: course.id,
          title: work.title,
          description: work.description ?? null,
          dueDate,
          status: assignmentStatus,
          weight: work.maxPoints ?? null,
          score: scoreText ?? null,
          externalSource: GCR_SOURCE,
          externalId: work.id,
          externalUrl: work.alternateLink ?? null,
        },
      });
      summary.assignmentsSynced++;

      let calendarEventId: string | null = null;
      if (dueDate) {
        const startTime = new Date(dueDate.getTime() - 30 * 60_000);
        const event = await prisma.calendarEvent.upsert({
          where: {
            userId_externalSource_externalId: {
              userId,
              externalSource: GCR_SOURCE,
              externalId: work.id,
            },
          },
          update: {
            title: `Due: ${work.title} (${course.code})`,
            description: work.description || `Google Classroom assignment for ${course.name}`,
            startTime,
            endTime: dueDate,
            timezone: prefs.timezone,
            category: "ACADEMIC",
            color: course.color,
            meetingLink: work.alternateLink ?? null,
          },
          create: {
            userId,
            calendarId: studyCalendar.id,
            title: `Due: ${work.title} (${course.code})`,
            description: work.description || `Google Classroom assignment for ${course.name}`,
            startTime,
            endTime: dueDate,
            timezone: prefs.timezone,
            category: "ACADEMIC",
            color: course.color,
            meetingLink: work.alternateLink ?? null,
            source: EventSource.WAQT,
            externalSource: GCR_SOURCE,
            externalId: work.id,
          },
        });
        calendarEventId = event.id;
        summary.calendarEventsSynced++;

        if (
          assignmentStatus === AssignmentStatus.PENDING &&
          dueDate.getTime() > Date.now()
        ) {
          const existingReminder = await prisma.reminder.findFirst({
            where: {
              userId,
              targetType: "ASSIGNMENT",
              targetId: assignment.id,
            },
          });
          if (!existingReminder) {
            await prisma.reminder.create({
              data: {
                userId,
                targetType: "ASSIGNMENT",
                targetId: assignment.id,
                title: `Classroom due: ${work.title} (${course.code})`,
                remindAt: new Date(
                  Math.max(Date.now() + 60_000, dueDate.getTime() - 2 * 3600_000)
                ),
              },
            });
          }
        }
      }

      const isUrgent =
        Boolean(dueDate) &&
        taskStatus !== TaskStatus.DONE &&
        dueDate!.getTime() - Date.now() <= 48 * 3600_000 &&
        dueDate!.getTime() >= Date.now() - 24 * 3600_000;

      await prisma.task.upsert({
        where: {
          userId_externalSource_externalId: {
            userId,
            externalSource: GCR_SOURCE,
            externalId: work.id,
          },
        },
        update: {
          courseId: course.id,
          calendarEventId,
          title: `[${course.code}] ${work.title}`,
          description: work.description ?? null,
          dueDate,
          priority: isUrgent ? Priority.HIGH : Priority.MEDIUM,
          status: taskStatus,
          completedAt: taskStatus === TaskStatus.DONE ? new Date() : null,
          notes: work.alternateLink
            ? `Google Classroom: ${work.alternateLink}`
            : "Synced from Google Classroom",
        },
        create: {
          userId,
          courseId: course.id,
          calendarEventId,
          title: `[${course.code}] ${work.title}`,
          description: work.description ?? null,
          dueDate,
          priority: isUrgent ? Priority.HIGH : Priority.MEDIUM,
          status: taskStatus,
          completedAt: taskStatus === TaskStatus.DONE ? new Date() : null,
          notes: work.alternateLink
            ? `Google Classroom: ${work.alternateLink}`
            : "Synced from Google Classroom",
          externalSource: GCR_SOURCE,
          externalId: work.id,
        },
      });
      summary.tasksSynced++;
    }

    // Sync latest announcements into a per-course Note
    try {
      const annRes = await api.courses.announcements.list({
        courseId: gcrCourse.id,
        pageSize: 5,
      });
      const announcements = annRes.data.announcements ?? [];
      if (announcements.length > 0) {
        summary.announcementsSynced += announcements.length;
        const noteTitle = `${course.code} — Classroom Announcements`;
        const content = announcements
          .map((a) => {
            const stamp = a.updateTime
              ? new Date(a.updateTime).toLocaleDateString("en-GB")
              : "";
            return `• ${stamp ? `[${stamp}] ` : ""}${a.text || "(Announcement)"}`;
          })
          .join("\n\n");

        const existingNote = await prisma.note.findFirst({
          where: {
            userId,
            linkedType: "COURSE",
            linkedId: course.id,
            title: noteTitle,
          },
        });
        if (existingNote) {
          await prisma.note.update({
            where: { id: existingNote.id },
            data: { content },
          });
        } else {
          await prisma.note.create({
            data: {
              userId,
              title: noteTitle,
              content,
              tags: ["google-classroom", course.code.toLowerCase()],
              linkedType: "COURSE",
              linkedId: course.id,
            },
          });
        }
      }
    } catch {
      // Announcements may be unavailable
    }
  }

  await Promise.all([
    recordAuditLog({
      userId,
      action: "GOOGLE_CLASSROOM_SYNCED",
      resourceType: "Course",
      metadata: summary as unknown as Record<string, unknown>,
    }),
    prisma.notification.create({
      data: {
        userId,
        category: "STUDY",
        title: "Google Classroom synced",
        body: `Synced ${summary.coursesSynced} course(s), ${summary.assignmentsSynced} assignment(s), ${summary.tasksSynced} task(s), and ${summary.calendarEventsSynced} calendar deadline(s).`,
        linkUrl: "/study",
      },
    }),
  ]);

  return summary;
}
