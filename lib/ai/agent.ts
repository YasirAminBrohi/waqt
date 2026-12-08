import { AIMessageRole, Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { getUserPreferences } from "@/lib/database/preferences";
import { formatDate, formatDateTime, formatTime, type LocalePrefs } from "@/lib/utils/date";
import { buildScopedAIContext } from "./context";
import { callAIProvider, resolveUserAIProvider } from "./providers";
import { parseNaturalLanguageCapture } from "./nl-parser";
import { getWaqtReadmeGuidance, shouldIncludeReadmeContext } from "./readme-context";
import { runAITool, WAQT_AI_TOOLS } from "./tools";
import type { AIChatMessage } from "./types";

export interface ExecutedToolResult {
  name: string;
  result: unknown;
}

function safeFormatTime(value: unknown, prefs: LocalePrefs): string {
  if (!value) return "—";
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? String(value) : formatTime(d, prefs);
}

function safeFormatDateTime(value: unknown, prefs: LocalePrefs): string {
  if (!value) return "No due date";
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? String(value) : formatDateTime(d, prefs);
}

export function formatToolResultsMarkdown(
  toolResults: ExecutedToolResult[],
  prefs: LocalePrefs = {}
): string {
  const sections: string[] = [];

  for (const item of toolResults) {
    const res = (item.result ?? {}) as {
      status?: string;
      actionId?: string;
      actionName?: string;
      error?: string;
      data?: Record<string, unknown>;
    };

    if (res.error) {
      sections.push(`- **${item.name}**: Could not complete (${res.error}).`);
      continue;
    }

    if (res.status === "AWAITING_APPROVAL" || res.status === "SUGGESTED") {
      sections.push(
        `- **${res.actionName || item.name}** is **${res.status.replace("_", " ")}**. Review and approve it in [AI Activity & Approvals](/ai).`
      );
      continue;
    }

    if (item.name === "summarize_day" && res.data) {
      const data = res.data as {
        date?: string;
        eventCount?: number;
        events?: Array<{ title: string; startTime: string; endTime: string }>;
        openTaskCount?: number;
        topTasks?: Array<{ title: string; priority: string; dueDate?: string | null }>;
        studySessionsCount?: number;
        activeHabitsCount?: number;
      };
      const dateLabel = data.date ? formatDate(data.date, prefs) : "Today";
      const lines = [
        `## Daily Briefing (${dateLabel})`,
        `- **Scheduled events:** ${data.eventCount ?? 0}`,
        `- **Open / due tasks:** ${data.openTaskCount ?? 0}`,
        `- **Study sessions:** ${data.studySessionsCount ?? 0}`,
        `- **Active habits:** ${data.activeHabitsCount ?? 0}`,
      ];
      if (data.events && data.events.length > 0) {
        lines.push("", "### Schedule");
        for (const ev of data.events) {
          lines.push(
            `- **${ev.title}** — ${safeFormatTime(ev.startTime, prefs)} to ${safeFormatTime(ev.endTime, prefs)}`
          );
        }
      }
      if (data.topTasks && data.topTasks.length > 0) {
        lines.push("", "### Top Priorities");
        for (const t of data.topTasks) {
          lines.push(
            `- **[${t.priority}]** ${t.title} _(${safeFormatDateTime(t.dueDate, prefs)})_`
          );
        }
      }
      sections.push(lines.join("\n"));
      continue;
    }

    if (item.name === "find_available_slots" && res.data) {
      const slots =
        ((res.data as { slots?: Array<{ start: string; end: string; durationMinutes: number }> })
          .slots ?? []);
      if (slots.length === 0) {
        sections.push(
          "## Available Focus Slots\nNo open focus blocks remain within your configured working hours today."
        );
      } else {
        const lines = ["## Available Focus Slots Today"];
        for (const s of slots.slice(0, 6)) {
          lines.push(
            `- **${safeFormatTime(s.start, prefs)} – ${safeFormatTime(s.end, prefs)}** (${s.durationMinutes} min free)`
          );
        }
        sections.push(lines.join("\n"));
      }
      continue;
    }

    if (item.name === "generate_weekly_plan" && res.data) {
      const data = res.data as {
        scheduledEvents?: number;
        prioritizedTasks?: Array<{ title: string; priority: string; estimatedMinutes?: number | null }>;
        upcomingAssignments?: Array<{ title: string; course: string; dueDate?: string | null }>;
      };
      const lines = [
        "## Weekly Plan Overview",
        `- **Scheduled events this week:** ${data.scheduledEvents ?? 0}`,
      ];
      if (data.prioritizedTasks && data.prioritizedTasks.length > 0) {
        lines.push("", "### Prioritized Tasks");
        for (const t of data.prioritizedTasks.slice(0, 6)) {
          const mins = t.estimatedMinutes ? ` · ${t.estimatedMinutes}m` : "";
          lines.push(`- **[${t.priority}]** ${t.title}${mins}`);
        }
      }
      if (data.upcomingAssignments && data.upcomingAssignments.length > 0) {
        lines.push("", "### Upcoming Assignments");
        for (const a of data.upcomingAssignments.slice(0, 6)) {
          lines.push(
            `- **${a.course}:** ${a.title} _(Due ${safeFormatDateTime(a.dueDate, prefs)})_`
          );
        }
      }
      sections.push(lines.join("\n"));
      continue;
    }

    if (item.name === "search_records" && res.data) {
      const groups = Object.entries(res.data).filter(
        ([, val]) => Array.isArray(val) && val.length > 0
      );
      if (groups.length === 0) {
        sections.push("## Search Results\nNo matching records found in WAQT.");
      } else {
        const lines = ["## Matching WAQT Records"];
        for (const [group, items] of groups) {
          const list = items as Array<{ title?: string; name?: string }>;
          lines.push(
            `- **${group} (${list.length}):** ${list
              .map((entry) => entry.title || entry.name || "Untitled")
              .join(", ")}`
          );
        }
        sections.push(lines.join("\n"));
      }
      continue;
    }

    const label = item.name.replace(/_/g, " ");
    sections.push(`- Completed **${label}** (${res.status || "EXECUTED"}).`);
  }

  return sections.join("\n\n") || "Done.";
}

export async function processAIChatTurn(params: {
  userId: string;
  conversationId?: string;
  message: string;
  contextModule?: string;
}) {
  let conversation = params.conversationId
    ? await prisma.aIConversation.findFirst({
        where: { id: params.conversationId, userId: params.userId },
      })
    : null;

  if (!conversation) {
    conversation = await prisma.aIConversation.create({
      data: {
        userId: params.userId,
        title: params.message.slice(0, 60),
        contextModule: params.contextModule ?? "dashboard",
      },
    });
  }

  await prisma.aIMessage.create({
    data: {
      conversationId: conversation.id,
      role: AIMessageRole.USER,
      content: params.message,
    },
  });

  const [provider, prefs, contextText] = await Promise.all([
    resolveUserAIProvider(params.userId),
    getUserPreferences(params.userId),
    buildScopedAIContext(
      params.userId,
      params.contextModule ?? conversation.contextModule ?? "dashboard"
    ),
  ]);

  // If no external AI provider key is configured, use built-in WAQT intelligence + tool runner
  if (!provider) {
    return runLocalIntelligenceFallback({
      userId: params.userId,
      conversationId: conversation.id,
      message: params.message,
      prefs,
    });
  }

  const history = await prisma.aIMessage.findMany({
    where: { conversationId: conversation.id },
    orderBy: { createdAt: "asc" },
    take: 16,
  });

  const includeReadme = shouldIncludeReadmeContext(params.message);
  const systemPrompt = [
    "You are WAQT AI, the intelligent assistant inside the WAQT Personal Operating System.",
    "Help the user plan intentionally, protect focus blocks, avoid overlapping commitments, and organize tasks, study, Google Classroom assignments, projects, notes, finances (including lending and borrowing), reading, and travel.",
    "Use the available tools when creating, scheduling, or querying WAQT records. Always respect user permissions.",
    `Output formatting rules: Always answer in clean, structured Markdown (headings, bullet lists, bold labels, and readable tables when useful). Convert all UTC timestamps to the user's timezone "${prefs.timezone}" using ${prefs.timeFormat === "24h" ? "24-hour" : "12-hour"} time and ${prefs.dateFormat} dates. Never print raw JSON dumps or internal record UUIDs unless explicitly asked.`,
    includeReadme ? `WAQT Documentation & README:\n${getWaqtReadmeGuidance()}` : "",
    "Here is the user's scoped live context:",
    contextText,
  ]
    .filter(Boolean)
    .join("\n\n");

  const messages: AIChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...history.map((m) => ({
      role: m.role.toLowerCase() as AIChatMessage["role"],
      content: m.content,
    })),
  ];

  let firstResp;
  try {
    firstResp = await callAIProvider({
      provider: provider.provider,
      model: provider.model,
      apiKey: provider.apiKey,
      baseUrl: provider.baseUrl,
      messages,
      tools: WAQT_AI_TOOLS,
    });
  } catch (err) {
    console.warn(
      "AI provider call failed, using WAQT local intelligence fallback:",
      err instanceof Error ? err.message : String(err)
    );
    return runLocalIntelligenceFallback({
      userId: params.userId,
      conversationId: conversation.id,
      message: params.message,
      prefs,
      fallbackReason:
        err instanceof Error ? err.message : "External AI provider unreachable",
    });
  }

  const toolResults: ExecutedToolResult[] = [];

  for (const tc of firstResp.toolCalls) {
    try {
      const result = await runAITool({
        userId: params.userId,
        toolName: tc.name,
        args: tc.arguments,
        trigger: "CHAT",
        conversationId: conversation.id,
      });
      toolResults.push({ name: tc.name, result });
    } catch (error) {
      toolResults.push({
        name: tc.name,
        result: { error: error instanceof Error ? error.message : String(error) },
      });
    }
  }

  let finalText = firstResp.content.trim();
  let activeProvider = firstResp.provider;
  let activeModel = firstResp.model;

  if (toolResults.length > 0) {
    let synthesized = "";
    try {
      const synthesisResp = await callAIProvider({
        provider: provider.provider,
        model: activeModel || provider.model,
        apiKey: provider.apiKey,
        baseUrl: provider.baseUrl,
        messages: [
          ...messages,
          {
            role: "assistant",
            content:
              finalText ||
              `Executed WAQT tool(s): ${toolResults.map((r) => r.name).join(", ")}.`,
          },
          {
            role: "user",
            content: [
              "Here are the live WAQT tool execution results for my request.",
              `Write a clear, helpful Markdown summary using headings and bullet points. Convert all UTC timestamps to timezone "${prefs.timezone}" (${prefs.timeFormat === "24h" ? "24-hour" : "12-hour"} clock, ${prefs.dateFormat} dates), highlight any overdue or high-priority items, and never output raw JSON.`,
              "",
              JSON.stringify(toolResults),
            ].join("\n"),
          },
        ],
      });
      synthesized = synthesisResp.content.trim();
      if (synthesized) {
        activeProvider = synthesisResp.provider;
        activeModel = synthesisResp.model;
      }
    } catch (synthErr) {
      console.warn(
        "AI post-tool synthesis failed, formatting tool results in Markdown:",
        synthErr instanceof Error ? synthErr.message : String(synthErr)
      );
    }

    finalText = synthesized || formatToolResultsMarkdown(toolResults, prefs);
  }

  const assistantMsg = await prisma.aIMessage.create({
    data: {
      conversationId: conversation.id,
      role: AIMessageRole.ASSISTANT,
      content: finalText || "Done.",
      toolCalls:
        firstResp.toolCalls.length > 0
          ? (firstResp.toolCalls as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      toolResults:
        toolResults.length > 0
          ? (toolResults as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      provider: activeProvider,
      model: activeModel,
    },
  });

  return {
    conversationId: conversation.id,
    message: assistantMsg,
    toolResults,
    mode: "provider" as const,
  };
}

async function runLocalIntelligenceFallback(params: {
  userId: string;
  conversationId: string;
  message: string;
  prefs: LocalePrefs;
  fallbackReason?: string;
}) {
  const lower = params.message.toLowerCase();
  let reply = "";
  const toolResults: ExecutedToolResult[] = [];

  if (shouldIncludeReadmeContext(params.message) && !/\b(summarize|today|schedule|available|free|slot)\b/.test(lower)) {
    reply = [
      "## WAQT Quick Guide (README)",
      "- **Time & Tasks:** Use [My Day](/my-day), [Calendar](/calendar), and [Tasks](/tasks) to organize deadlines and focus blocks.",
      "- **Academics & Google Classroom:** Connect Google in [Settings](/settings) to sync Classroom courses, assignments, materials, and announcements into [Study](/study), [Tasks](/tasks), [Calendar](/calendar), and [Notes](/notes).",
      "- **Finance & Loans:** Track income, expenses, budgets, savings, subscriptions, plus money **Lent** or **Borrowed** in [Finance](/finance).",
      "- **Reminders:** All deadline and event notifications default to **2 hours before** due/start time unless customized.",
      "- **AI Autonomy:** Configure `Suggest`, `Approve`, or `Auto` permissions in the **Autonomy Permissions** tab above.",
    ].join("\n");
  } else if (/\b(available|free|slot|when am i free)\b/.test(lower)) {
    const res = await runAITool({
      userId: params.userId,
      toolName: "find_available_slots",
      args: { durationMinutes: 60 },
      trigger: "CHAT",
      conversationId: params.conversationId,
    });
    toolResults.push({ name: "find_available_slots", result: res });
    reply = formatToolResultsMarkdown(toolResults, params.prefs);
  } else if (/\b(summarize|briefing|today|schedule|plan my day|priorit)\b/.test(lower)) {
    const res = await runAITool({
      userId: params.userId,
      toolName: "summarize_day",
      args: {},
      trigger: "CHAT",
      conversationId: params.conversationId,
    });
    toolResults.push({ name: "summarize_day", result: res });
    reply = `${formatToolResultsMarkdown(toolResults, params.prefs)}\n\n_Tip: Configure an active API key in Settings → AI Provider Architecture for conversational reasoning._`;
  } else {
    const parsed = parseNaturalLanguageCapture(params.message);
    const res = await runAITool({
      userId: params.userId,
      toolName: parsed.actionName,
      args: parsed.payload,
      trigger: "CHAT",
      conversationId: params.conversationId,
    });
    toolResults.push({ name: parsed.actionName, result: res });
    reply =
      res.status === "EXECUTED"
        ? `Executed **${parsed.title}**.`
        : `Prepared **${parsed.title}** (${res.status.replace("_", " ")}). Review and approve it in **Activity & Approvals**.`;
  }

  const finalReply = params.fallbackReason
    ? `${reply}\n\n> **Fallback notice:** ${params.fallbackReason.slice(0, 140)}`
    : reply;

  const assistantMsg = await prisma.aIMessage.create({
    data: {
      conversationId: params.conversationId,
      role: AIMessageRole.ASSISTANT,
      content: finalReply,
      toolResults:
        toolResults.length > 0
          ? (toolResults as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      provider: "WAQT_LOCAL",
      model: "deterministic-router",
    },
  });

  return {
    conversationId: params.conversationId,
    message: assistantMsg,
    toolResults,
    mode: "local" as const,
  };
}
