# WAQT — System Architecture

## 1. High-Level Architecture

WAQT is built as a modular monolith on **Next.js App Router** with strict domain separation, backed by **PostgreSQL (Prisma ORM)**, **Redis + BullMQ** (with graceful synchronous/in-process fallback when Redis is unavailable in local environments), **Cloudflare R2** object storage (with local private storage fallback for dev), **Google OAuth / Calendar / Gmail APIs**, and a **provider-agnostic AI Engine**.

```
┌──────────────────────────────────────────────────────────────────────┐
│                         Client (Next.js App)                         │
│  App Shell · Command Palette (Cmd+K) · Quick Capture · Theme Engine  │
│  14 Domain Modules · Responsive Desktop / Tablet / Mobile Views      │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ Server Actions / REST Route Handlers
┌───────────────────────────────▼──────────────────────────────────────┐
│                     Application & API Layer                          │
│  Auth Guard (Auth.js) · Rate Limiter · Zod Validation · CSRF         │
│  Domain Services (modules/*/service.ts) · Ownership Enforcement      │
├─────────────────┬─────────────────┬──────────────────┬───────────────┤
│  WAQT AI Engine │ Google Sync     │ Attachment Svc   │ Notification  │
│  - Adapters:    │ - OAuth2 AES-GCM│ - R2 / Local     │   Engine      │
│    OpenAI       │ - Cal SyncToken │ - MIME/Size Check│ - Reminders   │
│    Gemini       │ - Conflict Log  │ - Signed URLs    │ - Due Alerts  │
│    Anthropic    │ - Gmail Extract │                  │               │
│    Compatible   │                 │                  │               │
│  - 20+ Tools    │                 │                  │               │
│  - Permissions  │                 │                  │               │
└────────┬────────┴────────┬────────┴────────┬─────────┴───────┬───────┘
         │                 │                 │                 │
┌────────▼─────────────────▼─────────────────▼─────────────────▼───────┐
│              Data & Background Processing Layer                      │
│  PostgreSQL + Prisma ORM (UUIDs, Decimal, UTC Timestamps, Indexes)   │
│  Redis + BullMQ Workers (Sync, Reminders, AI Jobs, Digest)           │
└──────────────────────────────────────────────────────────────────────┘
```

## 2. Directory Structure

```
k:\waqt\
├── app/                      # Next.js App Router pages & API route handlers
│   ├── (auth)/               # Sign in, sign up, OAuth error pages
│   ├── (app)/                # Authenticated workspace shell + 14 modules + settings
│   └── api/                  # REST endpoints (auth, health, modules, google, ai, files, export)
├── components/               # Shared UI primitives (shadcn/ui), shell, command palette, quick capture
├── modules/                  # Domain-sliced services, validators, types, and feature components
│   ├── dashboard/
│   ├── my-day/
│   ├── calendar/
│   ├── tasks/
│   ├── projects/
│   ├── study/
│   ├── notes/
│   ├── meetings/
│   ├── goals/
│   ├── finance/
│   ├── health/
│   ├── reading/
│   ├── travel/
│   ├── email/
│   └── ai/
├── lib/
│   ├── auth/                 # Auth.js config, session helpers, encryption
│   ├── database/             # Prisma client singleton, pagination/query helpers
│   ├── google/               # Google OAuth, Calendar bidirectional sync, Gmail reader
│   ├── ai/                   # Provider adapters, tool registry, permissions, scheduler
│   ├── storage/              # Cloudflare R2 + private local storage adapter
│   ├── notifications/        # Reminder dispatch & notification queries
│   ├── queue/                # BullMQ queues & graceful fallback dispatcher
│   ├── security/             # Rate limit, audit logger, crypto (AES-256-GCM)
│   └── utils/                # Date/timezone (Asia/Karachi), currency (PKR), decimal helpers
├── workers/                  # Standalone BullMQ worker entrypoint
├── prisma/                   # schema.prisma, migrations, seed.ts
├── tests/                    # Unit & API integration tests (Vitest)
└── docs/                     # Supplemental architecture & runbook notes
```

## 3. Key Architectural Decisions

1. **UTC Storage + IANA Timezone Preservation:** All `DateTime` columns store UTC; `UserPreferences.timezone` (default `Asia/Karachi`) and event-level `timezone` strings govern presentation and recurrence expansion.
2. **Exact Monetary Arithmetic:** All finance amounts (`Transaction`, `Budget`, `BudgetAllocation`, `SavingsGoal`, `Subscription`, `Trip.budget`) use PostgreSQL `DECIMAL(14, 2)` mapped to `Prisma.Decimal` and calculated via `decimal.js`.
3. **Encrypted Secrets at Rest:** Integration OAuth tokens (`accessToken`, `refreshToken`) and user-configured AI provider API keys are encrypted with AES-256-GCM using `ENCRYPTION_KEY` before storage and never returned to client components.
4. **Bidirectional Google Calendar Sync:** Uses `SyncState` (`syncToken`, `lastSyncedAt`) and `GoogleCalendarMapping` (`etag`, `syncStatus`, `conflictData`) so conflicts are flagged for explicit resolution instead of silent data loss.
5. **AI Tool Isolation:** AI tools run exclusively through authenticated server-side tool handlers that validate Zod schemas, scope every query by `session.user.id`, check `AIPermission` (`SUGGEST` | `APPROVE` | `AUTO`), and write immutable `AIAction` records.
