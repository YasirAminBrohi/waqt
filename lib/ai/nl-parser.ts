import { addDays, nextMonday, nextFriday, setHours, setMinutes } from "date-fns";

export interface ParsedQuickCapture {
  intent:
    | "TASK"
    | "EVENT"
    | "STUDY_SESSION"
    | "TRANSACTION"
    | "BOOK"
    | "TRIP"
    | "NOTE";
  actionName: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
}

export function parseNaturalLanguageCapture(input: string): ParsedQuickCapture {
  const text = input.trim();
  const lower = text.toLowerCase();

  // 1. Finance expense / income: "Record an expense of Rs. 850 for lunch"
  const moneyMatch = text.match(/(?:rs\.?|pkr|\$)\s*(\d+(?:[.,]\d{1,2})?)/i);
  if (
    moneyMatch &&
    /\b(expense|spent|paid|record|cost|income|earned|received|salary)\b/i.test(
      lower
    )
  ) {
    const amount = Number(moneyMatch[1].replace(",", ""));
    const isIncome = /\b(income|earned|received|salary)\b/i.test(lower);
    const cleanedDesc = text
      .replace(/record\s+(an?\s+)?(expense|income)\s+(of\s+)?/i, "")
      .replace(/(?:rs\.?|pkr|\$)\s*\d+(?:[.,]\d{1,2})?/i, "")
      .replace(/^(for|on)\s+/i, "")
      .trim();

    const description = cleanedDesc || (isIncome ? "Income" : "Expense");
    return {
      intent: "TRANSACTION",
      actionName: "record_transaction",
      title: `${isIncome ? "Income" : "Expense"}: Rs. ${amount} — ${description}`,
      summary: `Record ${isIncome ? "income" : "expense"} of ${amount}`,
      payload: {
        type: isIncome ? "INCOME" : "EXPENSE",
        amount,
        description,
        date: new Date().toISOString(),
      },
    };
  }

  // 2. Reading entry: "Add Atomic Habits to my reading list"
  const readingMatch = text.match(
    /(?:add|read)\s+["']?(.+?)["']?\s+(?:to\s+(?:my\s+)?)?reading\s+list/i
  );
  if (readingMatch) {
    const title = readingMatch[1].trim();
    return {
      intent: "BOOK",
      actionName: "create_reading_entry",
      title: `Add "${title}" to reading list`,
      summary: `Create reading entry for "${title}"`,
      payload: {
        title,
        status: "TO_READ",
        mediaType: "BOOK",
      },
    };
  }

  // 3. Trip planning: "Plan a three-day trip to Islamabad"
  if (/\b(trip|travel|vacation|flight)\b/i.test(lower)) {
    const daysMatch = lower.match(/\b(\d+|one|two|three|four|five|six|seven)[\s-]+days?\b/);
    const numMap: Record<string, number> = {
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
      seven: 7,
    };
    const days = daysMatch
      ? Number(daysMatch[1]) || numMap[daysMatch[1]] || 3
      : 3;
    const destMatch = text.match(/\bto\s+([A-Za-z0-9\s]+)$/i);
    const destination = destMatch ? destMatch[1].trim() : "Planned Destination";
    const start = addDays(new Date(), 7);
    const end = addDays(start, days);
    return {
      intent: "TRIP",
      actionName: "create_trip",
      title: `${days}-day trip to ${destination}`,
      summary: `Create trip "${destination}" (${days} days)`,
      payload: {
        name: `Trip to ${destination}`,
        destination,
        startDate: start.toISOString(),
        endDate: end.toISOString(),
      },
    };
  }

  // Extract relative date & duration
  const dateRef = extractRelativeDate(lower);
  const durationMinutes = extractDurationMinutes(lower) ?? 60;

  // 4. Study session: "Study AVL trees for two hours tomorrow"
  if (/\b(study|revise|review|practice|lecture|chapter)\b/i.test(lower)) {
    const topic = text
      .replace(/^(study|revise|review)\s+/i, "")
      .replace(/\s+for\s+\d+\s*(hours?|hrs?|minutes?|mins?)/i, "")
      .replace(/\s+(today|tomorrow|next\s+\w+|on\s+\w+)/i, "")
      .trim();
    const start = setMinutes(setHours(dateRef, 10), 0);
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    return {
      intent: "STUDY_SESSION",
      actionName: "schedule_study_session",
      title: `Study: ${topic || text}`,
      summary: `Schedule ${durationMinutes}m study session`,
      payload: {
        title: topic || text,
        plannedStart: start.toISOString(),
        plannedEnd: end.toISOString(),
        durationMinutes,
      },
    };
  }

  // 5. Meeting / Calendar event: "Create a meeting with my team Friday"
  if (/\b(meeting|call|appointment|event|meetup|sync)\b/i.test(lower)) {
    const start = setMinutes(setHours(dateRef, 14), 0);
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    const cleanTitle = text
      .replace(/^(create|schedule|add|book)\s+(a\s+)?/i, "")
      .trim();
    return {
      intent: "EVENT",
      actionName: "create_event",
      title: cleanTitle || text,
      summary: `Create calendar event (${durationMinutes}m)`,
      payload: {
        title: cleanTitle || text,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      },
    };
  }

  // 6. Default: Task (including assignments & deadlines)
  const cleanTaskTitle = text
    .replace(/^(add|create|remind me to)\s+(an?\s+)?/i, "")
    .trim();

  return {
    intent: "TASK",
    actionName: "create_task",
    title: cleanTaskTitle || text,
    summary: "Create task",
    payload: {
      title: cleanTaskTitle || text,
      dueDate: dateRef.toISOString(),
      estimatedMinutes: durationMinutes,
      priority: /\b(urgent|asap|important|exam|deadline)\b/i.test(lower)
        ? "HIGH"
        : "MEDIUM",
    },
  };
}

function extractRelativeDate(lower: string): Date {
  const now = new Date();
  if (lower.includes("tomorrow")) return addDays(now, 1);
  if (lower.includes("next monday")) return nextMonday(now);
  if (lower.includes("friday")) return nextFriday(now);
  if (lower.includes("next week")) return addDays(now, 7);
  return now;
}

function extractDurationMinutes(lower: string): number | null {
  const numMap: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    half: 0.5,
  };
  const hrMatch = lower.match(
    /\b(\d+(?:\.\d+)?|one|two|three|four|half)\s*(?:hours?|hrs?)\b/
  );
  if (hrMatch) {
    const val = Number(hrMatch[1]) || numMap[hrMatch[1]] || 1;
    return Math.round(val * 60);
  }
  const minMatch = lower.match(/\b(\d+)\s*(?:minutes?|mins?)\b/);
  if (minMatch) {
    return Number(minMatch[1]);
  }
  return null;
}
