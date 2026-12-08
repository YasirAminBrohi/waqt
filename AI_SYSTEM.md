# WAQT — AI Engine Documentation

## 1. Provider-Independent Architecture (`lib/ai/providers.ts`)
WAQT abstracts LLM inference behind a unified `callAIProvider()` interface supporting:
- **OpenAI** (`/v1/chat/completions`)
- **Google Gemini** (`generativelanguage.googleapis.com/v1beta/models/*:generateContent`)
- **Anthropic** (`/v1/messages`)
- **OpenAI-Compatible / Local Models** (`COMPATIBLE`, e.g., Ollama, LM Studio, vLLM)

Users can store per-user encrypted API keys in **Settings → AI Provider Architecture**, or administrators can configure server-side environment defaults. When no external API key is configured, WAQT provides a deterministic local intelligence fallback (`lib/ai/nl-parser.ts` + live tool execution).

## 2. Context Scoping (`lib/ai/context.ts`)
Only the slice of user records relevant to the active module (`dashboard`, `calendar`, `tasks`, `study`, `projects`, `finance`) is supplied to the AI prompt.

## 3. Validated Tool Registry (`lib/ai/tools.ts`)
20 Zod-validated, user-scoped tools:
`create_task`, `update_task`, `complete_task`, `create_event`, `update_event`, `find_available_slots`, `schedule_task`, `schedule_study_session`, `create_note`, `create_project`, `create_course`, `create_chapter`, `record_transaction`, `create_goal`, `create_habit`, `create_reading_entry`, `create_trip`, `summarize_day`, `generate_weekly_plan`, `search_records`.

## 4. Autonomy Permissions & Undo
Every mutation tool checks `AIPermission` for its `AIActionCategory`:
- `SUGGEST` / `APPROVE`: Creates a `PENDING` record in `AIAction` awaiting explicit user confirmation.
- `AUTO`: Executes immediately and logs `beforeState` / `afterState` in `AIAction`.
- **Undo:** `undoAIAction()` reverses supported executed actions directly from `AIAction` history.
