# WAQT — External Integrations

## 1. Google OAuth 2.0

WAQT uses minimum required scopes:
- `openid`
- `https://www.googleapis.com/auth/userinfo.email`
- `https://www.googleapis.com/auth/calendar`
- `https://www.googleapis.com/auth/gmail.readonly`
- `https://www.googleapis.com/auth/classroom.courses.readonly`
- `https://www.googleapis.com/auth/classroom.coursework.me.readonly`
- `https://www.googleapis.com/auth/classroom.announcements.readonly`
- `https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly`

### Setup
1. Create an OAuth 2.0 Web Client in Google Cloud Console.
2. Add authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google` (sign-in)
   - `http://localhost:3000/api/integrations/google/callback` (workspace sync)
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in `.env`.
4. Tokens are encrypted with AES-256-GCM before persisting in `Integration` and refreshed automatically before expiry.

## 2. Bidirectional Google Calendar Sync (`lib/google/calendar-sync.ts`)
- Maintains `SyncState.syncToken` per selected Google Calendar for incremental sync (automatically resets cleanly on HTTP `410 GONE`).
- Tracks `GoogleCalendarMapping` (`externalCalendarId`, `externalEventId`, `etag`, `syncStatus`).
- **Conflict Handling:** If a local event has `PENDING_PUSH` and Google's `etag` changed concurrently, WAQT records `SyncStatus.CONFLICT` with `conflictPayload` rather than silently overwriting either side. Users resolve conflicts explicitly (`KEEP_WAQT` or `USE_GOOGLE`) in Settings/Integrations.

## 3. Smart Read-Only Gmail (`lib/google/gmail-sync.ts`)
- Queries recent relevant messages (`meeting OR invite OR deadline OR assignment OR appointment...`).
- Stores only metadata references (`GmailReference`: messageId, threadId, subject, sender, receivedAt, snippet, extractedType) — never mirrors the full mailbox and never sends email in v1.
- Requires explicit user approval to convert a reference into a WAQT Task or Calendar Event.

## 4. Google Classroom Sync (`lib/google/classroom-sync.ts`)
- Imports active Google Classroom courses (`Course`), coursework assignments (`Assignment`), due-date deadlines into `CalendarEvent`, linked coursework items into `Task`, upcoming `Reminder` records, course materials, and recent announcements into `Note`.
- Idempotent upsert via `(userId, externalSource, externalId)` prevents duplicates on re-sync and updates submission/grade statuses automatically.

## 5. Cloudinary & Cloudflare R2 Object Storage (`lib/storage/files.ts`)
- Uses `@aws-sdk/client-s3` against Cloudflare R2 (`https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`) when `R2_*` variables are set.
- Falls back cleanly to private disk storage (`.waqt-storage/`) in local development, served only through authenticated ownership-verified `/api/files/[id]`.
