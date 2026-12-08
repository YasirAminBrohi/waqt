# WAQT — Security & Privacy

## Controls Implemented
1. **Authentication & Password Hashing:** Auth.js v5 session management; credentials passwords hashed with `bcryptjs` (cost 12).
2. **Strict User Data Isolation:** Every database query and mutation scopes by `session.user.id` via `requireSessionUser()`; cross-user access returns `404` or `401`.
3. **Encryption at Rest:** OAuth tokens (`Integration`) and user AI API keys (`AIProviderConfig`) are encrypted with **AES-256-GCM** (`lib/security/crypto.ts`) and never returned in plaintext to client components.
4. **Input & File Validation:** Zod schemas validate all JSON payloads; file uploads enforce MIME allowlists and a 15 MB size cap with sanitized storage keys (`lib/storage/files.ts`).
5. **Rate Limiting & Audit Logs:** Sliding-window rate limiting (`lib/security/rate-limit.ts`) on registration and AI endpoints; security-critical events recorded in `AuditLog` (`lib/security/audit.ts`).
6. **Data Export & Deletion:** Full personal data JSON export (`GET /api/export`) and cascading account deletion (`DELETE /api/export`).
