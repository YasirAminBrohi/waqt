# WAQT — Product Requirements Document (PRD)

**Tagline:** Make Every Moment Count.  
**Version:** 1.0.0  
**Target Platform:** Web Application (Desktop, Tablet, Mobile responsive)  
**Default Locale:** `Asia/Karachi` | `PKR` | `DD/MM/YYYY` | `12-hour` | Week starts `Monday` | `English`

---

## 1. Vision & Problem Statement

WAQT is an integrated, calendar-centric Personal Operating System combining time management, task execution, project delivery, academic study planning, personal knowledge, meetings, goals/habits, personal finance, wellness, reading, travel, and smart Gmail/Google Calendar workflows under one coherent interface with provider-independent AI intelligence.

### Core Product Principles
1. **One Unified System:** Every record (task, course chapter, project milestone, meeting, trip, transaction, note) connects back to time and context.
2. **Calendar-Centric Architecture:** Time blocking, conflict detection, availability windows, and unified WAQT + Google Calendar scheduling.
3. **Intentional Planning:** Move users from reactive firefighting to structured daily/weekly clarity.
4. **User-Controlled AI Autonomy:** Explicit permission tiers (`SUGGEST`, `APPROVE`, `AUTO`) per action category, full action audit history, and undo support.
5. **Restraint & Craftsmanship:** Warm off-white / clean white surfaces, deep charcoal typography, restrained indigo accent, crisp Inter/Geist typography, Lucide icons, full light/dark theme support.
6. **Privacy-First & Multi-Tenant Ready:** UUID primary keys, strict `userId` ownership isolation on every query/mutation, encrypted OAuth/AI credentials.

---

## 2. Functional Modules

| # | Module | Key Capabilities |
|---|--------|------------------|
| 1 | **Dashboard** | Personalized greeting, current date, today's timeline, upcoming events, today/overdue tasks, deadlines, academic/project/habit/finance widgets, AI daily briefing, customizable widget layout, real empty states. |
| 2 | **My Day** | Chronological daily timeline, scheduled tasks + calendar events, daily priorities, unscheduled task drawer, personal routines, daily notes, drag-and-drop time blocking, duration adjustment, planned vs actual tracking, conflict detection. |
| 3 | **Calendar** | Day, Week, Month, Agenda, Year overview; full CRUD, drag-and-drop, duration resizing, recurring rules (`rrule`), all-day events, multiple calendars, color categories, locations, participants, notes, attachments, reminders, timezone support, conflict detection, Google Calendar bidirectional sync. |
| 4 | **Tasks** | Views: Inbox, Today, Upcoming, Overdue, Completed, All, List, Kanban, Calendar. Fields: title, description, priority, status, start/due dates, estimated/actual duration, recurrence, tags, subtasks, dependencies, attachments, notes, links to events/projects/courses/chapters. Bulk actions, sorting, filtering, calendar scheduling. |
| 5 | **Projects** | Title, description, status, priority, start/deadline, calculated progress from tasks, milestones, tasks, notes, attachments, Kanban & List views. |
| 6 | **Study & Academics** | Academic Year → Semester → Course → Chapter → Study Sessions & Resources. Handwritten note photo uploads, PDFs/slides/links, practice questions, assignments, chapter-to-session scheduling, progress dashboards, AI revision plans. |
| 7 | **Notes & Knowledge** | Rich-text / structured block editor (headings, lists, checklists, images, links, attachments), folders, tags, favorites, pinning, full-text search, cross-record linking. |
| 8 | **Meetings & Events** | Types (professional, university, meetup, conference, hackathon, appointment, social, deadline), participants, location, meeting link, agenda items, notes, decisions, action items → follow-up tasks. |
| 9 | **Goals & Habits** | Daily/Weekly/Monthly/Long-term goals; habits with frequency, target, completion history, streaks, progress visualizations. |
| 10 | **Finance** | Manual income/expense transactions with `Decimal` precision, PKR default + multi-currency, categories, payment methods, receipt attachments, monthly budgets & category allocations with alerts, savings goals, recurring subscriptions + reminders. |
| 11 | **Health & Wellness** | Exercise/activity logs, sleep duration, hydration tracking, wellness routines, daily check-ins (non-medical). |
| 12 | **Reading** | Books & articles library, reading lists, authors, genres, status, page/percent progress, highlights, personal notes, reading sessions, reading goals. |
| 13 | **Travel** | Trips (destination, dates, budget, related expenses), day-by-day itinerary, places to visit, transport & accommodation bookings with references, packing checklist, travel notes. |
| 14 | **Email (Smart Gmail)** | Read-only Gmail discovery for invites, deadlines, appointments, tasks; metadata/references stored (not full inbox mirror); AI extraction; user-approved conversion into WAQT tasks/events. |

---

## 3. Cross-Cutting Platform Requirements

- **Global Experience:** Universal Search (`Ctrl+K` / `Cmd+K` Command Palette + `/search`), Quick Capture (form + natural-language AI), Centralized Notification & Reminder center, Global Activity Timeline, Shared Attachment Service (Cloudflare R2 + local fallback).
- **WAQT AI Engine:** Provider-independent adapter (`OpenAI`, `Google Gemini`, `Anthropic`, `OpenAI-Compatible / Local`), natural-language capture, intelligent conflict-free scheduling with buffer time, daily/weekly briefings, module-contextual assistant, 20+ validated backend tools, granular permission levels (`SUGGEST`, `APPROVE`, `AUTO`), activity history & undo.
- **Google Ecosystem:** OAuth 2.0 with AES-256-GCM encrypted tokens, bidirectional Google Calendar sync (`syncToken`, conflict preservation, retry/reconciliation), read-only Gmail smart processing.
- **Security & Data Ownership:** Auth.js session security, server-side ownership checks, Zod validation, rate limiting, CSRF protection, audit logging, full JSON data export, account deletion.

---

## 4. Acceptance Criteria Summary
All 30 acceptance criteria in Part 15 of the Master Build Prompt must pass verification before release.
