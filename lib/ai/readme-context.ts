import { readFileSync } from "node:fs";
import path from "node:path";

const BUILTIN_WAQT_GUIDE = `WAQT ("Make Every Moment Count") — Personal Operating System Guide:
- Modules: Dashboard, My Day (drag-and-drop time blocking), Calendar (Day/Week/Month/Agenda/Year, RRULE recurrence, conflict detection), Tasks (Inbox/Today/Upcoming/Overdue/Completed, Kanban/List/Schedule), Projects & Milestones, Study & Academics (Semesters, Courses, Chapters, handwritten photo uploads, Study Sessions), Notes, Meetings, Goals & Habits, Finance (Income/Expense, Budgets, Savings Goals, Subscriptions, Lending & Borrowing loans), Health & Wellness, Reading Library, Travel Planner, Email (read-only Gmail extraction), Notifications, and Settings.
- Google Integrations: Connect Google in Settings to sync bidirectional Google Calendar, pull Google Classroom courses/assignments/tasks/materials/announcements into Study, Tasks, Calendar, and Notes, and extract action items from Gmail.
- Notifications: All deadline/start-time reminders (Calendar events, Tasks, Assignments, Study Sessions, Meetings, Projects, Goals, Travel, Loans, Subscriptions) default to 2 hours (120 min) before due/start time unless customized.
- WAQT AI Engine: Supports Gemini, OpenAI, Anthropic, and OpenAI-Compatible local models with 20 validated tools, module-scoped context, SUGGEST/APPROVE/AUTO permissions, and action undo.`;

let cachedReadmeContent: string | null | undefined;

function readRepoReadme(): string | null {
  if (cachedReadmeContent !== undefined) return cachedReadmeContent;
  try {
    const readmePath = path.join(process.cwd(), "README.md");
    cachedReadmeContent = readFileSync(readmePath, "utf8").slice(0, 3500);
  } catch {
    cachedReadmeContent = null;
  }
  return cachedReadmeContent;
}

export function shouldIncludeReadmeContext(message: string): boolean {
  return /\b(readme|doc|docs|documentation|guide|how to|how do i|what can|feature|features|setup|module|modules|help|classroom|lending|borrowing|notification|notifications|permission|permissions)\b/i.test(
    message
  );
}

export function getWaqtReadmeGuidance(): string {
  const readme = readRepoReadme();
  return readme ? `${BUILTIN_WAQT_GUIDE}\n\nREADME.md:\n${readme}` : BUILTIN_WAQT_GUIDE;
}
