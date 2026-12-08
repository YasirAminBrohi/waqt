# WAQT — Make Every Moment Count

**WAQT** is a production-quality, AI-powered Personal Operating System built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **PostgreSQL**, **Prisma ORM**, **Auth.js**, **Google Calendar & Gmail APIs**, **Cloudflare R2**, **BullMQ/Redis**, and a **provider-independent AI Engine**.

---

## Key Capabilities

- **14 Integrated Modules:** Dashboard, My Day (drag-and-drop time blocking), Calendar (Day/Week/Month/Agenda/Year + RRULE recurrence + conflict detection), Tasks (Inbox/Today/Upcoming/Overdue/Completed + List/Kanban/Scheduled + subtasks & dependencies), Projects & Milestones, Study & Academics (Semesters → Courses → Chapters → Handwritten Photo Uploads & Study Sessions), Notes & Knowledge, Meetings, Goals & Habits, Personal Finance (Decimal PKR + Budgets + Savings + Subscriptions), Health & Wellness, Reading Library, Travel Planner, and Smart Gmail Extraction.
- **WAQT AI Engine:** Supports OpenAI, Google Gemini, Anthropic, and OpenAI-Compatible local endpoints (`COMPATIBLE`) with 20 validated tools, natural-language capture, conflict-free scheduling, module-scoped context, granular `SUGGEST` / `APPROVE` / `AUTO` permissions, and action undo.
- **Google Ecosystem:** OAuth 2.0 with AES-256-GCM encrypted tokens, bidirectional Google Calendar synchronization (`syncToken`, conflict preservation), and read-only Gmail extraction.
- **Regional Defaults:** `Asia/Karachi`, `PKR`, `DD/MM/YYYY`, `12-hour`, week starts Monday, English (all configurable in Settings).

---

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   ```
   Set `DATABASE_URL`, `AUTH_SECRET`, and a 64-char hex `ENCRYPTION_KEY`.

3. **Run database migrations & optional demo seed:**
   ```bash
   npx prisma generate
   npx prisma migrate dev
   npm run db:seed
   ```
   Demo credentials (if seeded): `demo@waqt.app` / `WaqtDemo2026!`.

4. **Run the application:**
   ```bash
   npm run dev
   ```
   Optional background worker (when `REDIS_URL` is configured):
   ```bash
   npm run worker
   ```

5. **Run checks & tests:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

---

## Documentation Index

- [PRD.md](file:///k:/waqt/PRD.md) — Product Requirements & Scope
- [ARCHITECTURE.md](file:///k:/waqt/ARCHITECTURE.md) — System & Modular Architecture
- [DATABASE.md](file:///k:/waqt/DATABASE.md) — PostgreSQL Schema & Models
- [INTEGRATIONS.md](file:///k:/waqt/INTEGRATIONS.md) — Google OAuth, Calendar Sync, Gmail, Cloudflare R2
- [AI_SYSTEM.md](file:///k:/waqt/AI_SYSTEM.md) — Provider Adapters, 20 Tools, Permissions & Undo
- [SECURITY.md](file:///k:/waqt/SECURITY.md) — Auth, Encryption, Isolation, Export & Deletion
- [DEPLOYMENT.md](file:///k:/waqt/DEPLOYMENT.md) — Cloud Deployment, Backups & Operations
- [TODO.md](file:///k:/waqt/TODO.md) — Implementation Checklist
- [CHANGELOG.md](file:///k:/waqt/CHANGELOG.md) — Release Notes
