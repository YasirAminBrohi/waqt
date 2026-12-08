import { describe, it, expect } from "vitest";
import { encryptSecret, decryptSecret, maskSecret } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { addMoney, subtractMoney, formatMoney, percentageOf } from "@/lib/utils/money";
import { formatDate, formatTime } from "@/lib/utils/date";
import { parseNaturalLanguageCapture } from "@/lib/ai/nl-parser";
import { formatToolResultsMarkdown } from "@/lib/ai/agent";
import { getWaqtReadmeGuidance, shouldIncludeReadmeContext } from "@/lib/ai/readme-context";
import { classifyEmailSnippet } from "@/lib/google/gmail-sync";
import { parseClassroomDueDate } from "@/lib/google/classroom-sync";

describe("Security Crypto & Rate Limiting", () => {
  it("encrypts and decrypts secrets symmetrically using AES-256-GCM", () => {
    const raw = "sk-test-secret-token-1234567890";
    const encrypted = encryptSecret(raw);
    expect(encrypted).not.toContain(raw);
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(raw);
  });

  it("masks secrets without leaking middle characters", () => {
    expect(maskSecret("sk-1234567890abcd")).toBe("sk-1••••abcd");
    expect(maskSecret("short")).toBe("••••••••");
  });

  it("enforces sliding window rate limits", () => {
    const key = `test-limit-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(false);
  });
});

describe("Money & Regional Formatting (PKR / Asia/Karachi)", () => {
  it("performs exact decimal arithmetic without floating point drift", () => {
    const sum = addMoney("0.1", "0.2", "850.00");
    expect(sum.toFixed(2)).toBe("850.30");
    expect(subtractMoney("1000.00", "149.95").toFixed(2)).toBe("850.05");
    expect(percentageOf("250", "1000")).toBe(25);
  });

  it("formats PKR currency cleanly", () => {
    expect(formatMoney("850.5", "PKR")).toBe("Rs. 850.50");
  });

  it("formats dates in DD/MM/YYYY and 12h time in Asia/Karachi", () => {
    const iso = "2026-12-08T13:30:00.000Z"; // 18:30 PKT
    expect(formatDate(iso, { timezone: "Asia/Karachi", dateFormat: "DD/MM/YYYY" })).toBe(
      "08/12/2026"
    );
    expect(formatTime(iso, { timezone: "Asia/Karachi", timeFormat: "12h" })).toBe(
      "6:30 PM"
    );
  });
});

describe("Natural Language Capture & Gmail Classifier", () => {
  it("parses study session capture", () => {
    const parsed = parseNaturalLanguageCapture("Study AVL trees for two hours tomorrow");
    expect(parsed.intent).toBe("STUDY_SESSION");
    expect(parsed.actionName).toBe("schedule_study_session");
    expect(parsed.payload.durationMinutes).toBe(120);
  });

  it("parses PKR expense capture", () => {
    const parsed = parseNaturalLanguageCapture("Record an expense of Rs. 850 for lunch");
    expect(parsed.intent).toBe("TRANSACTION");
    expect(parsed.actionName).toBe("record_transaction");
    expect(parsed.payload.amount).toBe(850);
    expect(parsed.payload.type).toBe("EXPENSE");
  });

  it("parses reading list capture", () => {
    const parsed = parseNaturalLanguageCapture("Add Atomic Habits to my reading list");
    expect(parsed.intent).toBe("BOOK");
    expect(parsed.payload.title).toBe("Atomic Habits");
  });

  it("parses trip planning capture", () => {
    const parsed = parseNaturalLanguageCapture("Plan a three-day trip to Skardu");
    expect(parsed.intent).toBe("TRIP");
    expect(parsed.payload.destination).toBe("Skardu");
  });

  it("classifies relevant Gmail snippets accurately", () => {
    expect(
      classifyEmailSnippet("Invitation: Design Review Meeting", "Join via Google Meet")
        .extractedType
    ).toBe("MEETING_INVITE");
    expect(
      classifyEmailSnippet("CS-201 Assignment 3 Deadline", "Due Friday 11:59 PM")
        .extractedType
    ).toBe("DEADLINE");
  });

  it("converts Google Classroom dueDate/dueTime in user timezone to UTC", () => {
    const dt = parseClassroomDueDate(
      { year: 2026, month: 12, day: 15 },
      { hours: 23, minutes: 59 },
      "Asia/Karachi"
    );
    expect(dt).not.toBeNull();
    // 23:59 PKT (UTC+5) == 18:59 UTC
    expect(dt!.toISOString()).toBe("2026-12-15T18:59:00.000Z");
    expect(parseClassroomDueDate(null, null, "Asia/Karachi")).toBeNull();
  });

  it("formats AI tool results as readable Markdown instead of raw JSON", () => {
    const md = formatToolResultsMarkdown(
      [
        {
          name: "summarize_day",
          result: {
            status: "EXECUTED",
            data: {
              date: "2026-12-09T00:00:00.000Z",
              eventCount: 1,
              events: [
                {
                  title: "example",
                  startTime: "2026-12-08T21:50:00.000Z",
                  endTime: "2026-12-08T22:00:00.000Z",
                },
              ],
              openTaskCount: 1,
              topTasks: [
                {
                  title: "[Section: BCS-3A] Lab 2",
                  priority: "MEDIUM",
                  dueDate: "2026-09-01T13:59:00.000Z",
                },
              ],
              studySessionsCount: 0,
              activeHabitsCount: 0,
            },
          },
        },
      ],
      { timezone: "Asia/Karachi", dateFormat: "DD/MM/YYYY", timeFormat: "12h" }
    );

    expect(md).toContain("## Daily Briefing");
    expect(md).toContain("2:50 AM");
    expect(md).toContain("[Section: BCS-3A] Lab 2");
    expect(md).not.toContain('"status":"EXECUTED"');
  });

  it("detects README guidance queries and loads WAQT docs context", () => {
    expect(shouldIncludeReadmeContext("Give me a WAQT README overview")).toBe(true);
    expect(shouldIncludeReadmeContext("Schedule lunch tomorrow")).toBe(false);
    expect(getWaqtReadmeGuidance()).toContain("WAQT");
  });
});
