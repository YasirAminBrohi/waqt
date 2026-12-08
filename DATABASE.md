# WAQT — Database Design

**Engine:** PostgreSQL 16+ (verified on PostgreSQL 18)  
**ORM:** Prisma ORM  
**Primary Keys:** UUID (`@id @default(uuid())`) across all tables  
**Timestamps:** UTC (`timestamptz`) with `createdAt` and `updatedAt`  
**Monetary Values:** `Decimal(14, 2)`  

---

## Domain Model Inventory

### 1. Identity & Preferences
- `User`: Core user account, email, passwordHash (for credentials auth), name, image, role.
- `Account`: Auth.js OAuth provider linkage.
- `Session`: Auth.js database sessions.
- `VerificationToken`: Auth.js tokens.
- `UserPreferences`: `timezone` (`Asia/Karachi`), `currency` (`PKR`), `dateFormat` (`DD/MM/YYYY`), `timeFormat` (`12h`), `weekStartsOn` (`1` = Monday), `language` (`en`), `theme` (`system`|`light`|`dark`), `workStartHour`, `workEndHour`, `bufferMinutes`, `dashboardLayout` (JSON).

### 2. Calendar & Reminders
- `Calendar`: Named calendars per user (`Personal`, `Academic`, `Work`, Google-linked), color, `isDefault`, `isVisible`.
- `CalendarEvent`: Title, description, start/end UTC, `timezone`, `isAllDay`, `location`, `recurrenceRule` (RRULE), `category`, `color`, `notes`, `source` (`WAQT`|`GOOGLE`), `meetingLink`.
- `EventParticipant`: Name, email, responseStatus (`ACCEPTED`|`DECLINED`|`TENTATIVE`|`NEEDS_ACTION`).
- `Reminder`: Polymorphic target (`targetType`, `targetId`), `remindAt`, `channel`, `status` (`PENDING`|`SENT`|`DISMISSED`), `message`.
- `GoogleCalendarMapping`: Maps local `Calendar`/`CalendarEvent` to Google `externalCalendarId` & `externalEventId`, stores `etag`, `lastSyncedAt`, `syncStatus` (`SYNCED`|`PENDING_PUSH`|`CONFLICT`), `conflictPayload`.

### 3. Tasks & Projects
- `Project`: Title, description, status, priority, `startDate`, `deadline`, `color`, `notes`.
- `ProjectMilestone`: Title, dueDate, `isCompleted`, `order`, linked to `Project`.
- `Tag`: User-scoped named colored labels.
- `Task`: Title, description, `status` (`INBOX`|`TODO`|`IN_PROGRESS`|`DONE`|`CANCELLED`), `priority` (`LOW`|`MEDIUM`|`HIGH`|`URGENT`), `startDate`, `dueDate`, `scheduledStart`, `scheduledEnd`, `estimatedMinutes`, `actualMinutes`, `recurrenceRule`, `notes`, `isDailyPriority`, `projectId`, `courseId`, `chapterId`, `calendarEventId`, `meetingId`.
- `Subtask`: Title, `isCompleted`, `order`, linked to `Task`.
- `TaskDependency`: `taskId` depends on `dependsOnTaskId` (unique pair).
- `TaskTag`: Join table between `Task` and `Tag`.

### 4. Academics & Study
- `Semester`: Academic year, term name, start/end dates, `isCurrent`.
- `Course`: Name, code, instructor, description, color, credits, linked to `Semester`.
- `Chapter`: Title, description, order, `status` (`NOT_STARTED`|`IN_PROGRESS`|`COMPLETED`|`NEEDS_REVISION`), `estimatedMinutes`, `actualMinutes`, `notes`, `referenceLinks` (JSON), `practiceQuestions` (JSON).
- `Assignment`: Title, description, dueDate, status, weight/grade, linked to `Course` & optional `Chapter`.
- `StudySession`: Title, `plannedStart`, `plannedEnd`, `actualMinutes`, `notes`, `status`, linked to `Course`, `Chapter`, and optional `CalendarEvent`.

### 5. Knowledge & Files
- `NoteFolder`: Hierarchical folders (`parentId`).
- `Note`: Title, `content` (structured rich-text JSON / Markdown), `plainText`, `isPinned`, `isFavorite`, `tags` (`String[]`), `folderId`, optional polymorphic links (`linkedType`, `linkedId`).
- `Attachment`: File metadata (`fileName`, `mimeType`, `sizeBytes`, `storageKey`, `storageProvider`), optional links (`linkedType`, `linkedId`, `noteId`, `chapterId`, `transactionId`, `taskId`, `projectId`, `calendarEventId`).

### 6. Meetings
- `Meeting`: Title, `type` (`PROFESSIONAL`|`UNIVERSITY`|`MEETUP`|`CONFERENCE`|`HACKATHON`|`APPOINTMENT`|`SOCIAL`|`DEADLINE`), `startTime`, `endTime`, `location`, `meetingLink`, `participants` (JSON), `notes`, `calendarEventId`.
- `MeetingAgenda`: Title, `durationMinutes`, `isCompleted`, `order`, linked to `Meeting`.
- `MeetingDecision`: Summary, `owner`, linked to `Meeting`.

### 7. Goals & Habits
- `Goal`: Title, description, `horizon` (`DAILY`|`WEEKLY`|`MONTHLY`|`LONG_TERM`), `targetValue`, `currentValue`, `unit`, `targetDate`, `status`.
- `Habit`: Name, description, `frequency` (`DAILY`|`WEEKLY`), `targetCount`, `color`, `currentStreak`, `longestStreak`, `isActive`.
- `HabitEntry`: `habitId`, `date` (YYYY-MM-DD), `count`, `completed`, `notes`.

### 8. Finance
- `FinanceCategory`: Name, `type` (`INCOME`|`EXPENSE`), color, icon.
- `Transaction`: `type` (`INCOME`|`EXPENSE`), `amount` (`Decimal(14,2)`), `currency` (`PKR`), `date`, `paymentMethod`, `description`, `notes`, `categoryId`, `tripId`.
- `Budget`: `month` (1–12), `year`, `totalLimit` (`Decimal(14,2)`), `currency`.
- `BudgetAllocation`: `budgetId`, `categoryId`, `limitAmount` (`Decimal(14,2)`), `alertThresholdPercent`.
- `SavingsGoal`: Name, `targetAmount` (`Decimal(14,2)`), `currentAmount` (`Decimal(14,2)`), `currency`, `targetDate`.
- `Subscription`: Name, `amount` (`Decimal(14,2)`), `currency`, `frequency` (`WEEKLY`|`MONTHLY`|`QUARTERLY`|`YEARLY`), `nextBillingDate`, `reminderDaysBefore`, `isActive`.

### 9. Health, Reading & Travel
- `ActivityLog`: Activity type, `durationMinutes`, `calories`, `distanceKm`, `date`, `notes`.
- `SleepLog`: `sleepStart`, `sleepEnd`, `durationMinutes`, `quality` (1–5), `notes`.
- `HydrationLog`: `date`, `amountMl`.
- `WellnessRoutine`: Name, `timeOfDay`, `checklist` (JSON), `isActive`.
- `Book`: Title, author, `mediaType` (`BOOK`|`ARTICLE`), genre, `status` (`TO_READ`|`READING`|`COMPLETED`|`DROPPED`), `totalPages`, `currentPage`, `rating`, `notes`.
- `ReadingSession`: `bookId`, `date`, `durationMinutes`, `pagesRead`, `notes`.
- `Highlight`: `bookId`, `content`, `pageRef`, `note`.
- `Trip`: Name, destination, `startDate`, `endDate`, `budget` (`Decimal(14,2)`), `currency`, `notes`, `placesToVisit` (JSON).
- `ItineraryItem`: `tripId`, `dayNumber`, `date`, `time`, `title`, `location`, `notes`.
- `Booking`: `tripId`, `type` (`TRANSPORT`|`ACCOMMODATION`|`ACTIVITY`), `provider`, `referenceCode`, `startDate`, `endDate`, `cost` (`Decimal(14,2)`), `notes`.
- `PackingItem`: `tripId`, `name`, `category`, `quantity`, `isPacked`.

### 10. Integrations, AI & System
- `Integration`: `provider` (`GOOGLE`), `status`, `scopes`, `encryptedAccessToken`, `encryptedRefreshToken`, `tokenExpiresAt`, `externalAccountEmail`.
- `SyncState`: `integrationId`, `resourceType` (`CALENDAR`|`GMAIL`), `syncToken`, `cursor`, `lastSyncedAt`, `lastError`.
- `GmailReference`: `gmailMessageId`, `threadId`, `subject`, `sender`, `receivedAt`, `snippet`, `extractedType` (`MEETING_INVITE`|`DEADLINE`|`APPOINTMENT`|`TASK`|`NONE`), `extractedPayload` (JSON), `status` (`NEW`|`CONVERTED`|`DISMISSED`), `linkedRecordType`, `linkedRecordId`.
- `AIProviderConfig`: Per-user encrypted API key, provider (`OPENAI`|`GEMINI`|`ANTHROPIC`|`COMPATIBLE`), `model`, `baseUrl`, `isDefault`.
- `AIConversation`: Title, `contextModule`, `createdAt`, `updatedAt`.
- `AIMessage`: `conversationId`, `role` (`USER`|`ASSISTANT`|`TOOL`), `content`, `toolCalls` (JSON), `toolResults` (JSON).
- `AIPermission`: `category` (`TASKS`|`CALENDAR`|`STUDY`|`NOTES`|`FINANCE`|`PROJECTS`|`GOALS`|`READING`|`TRAVEL`|`EMAIL`), `level` (`SUGGEST`|`APPROVE`|`AUTO`).
- `AIAction`: `conversationId`, `actionName`, `trigger`, `targetType`, `targetId`, `status` (`PENDING`|`APPROVED`|`EXECUTED`|`REJECTED`|`UNDONE`|`FAILED`), `beforeState` (JSON), `afterState` (JSON), `errorMessage`.
- `Notification`: Title, body, `category`, `isRead`, `linkUrl`, `scheduledFor`.
- `AuditLog`: `userId`, `action`, `resourceType`, `resourceId`, `metadata` (JSON), `ipAddress`, `createdAt`.
