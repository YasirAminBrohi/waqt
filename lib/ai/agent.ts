import { AIMessageRole, Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { buildScopedAIContext } from "./context";
import { callAIProvider, resolveUserAIProvider } from "./providers";
import { parseNaturalLanguageCapture } from "./nl-parser";
import { runAITool, WAQT_AI_TOOLS } from "./tools";
import type { AIChatMessage } from "./types";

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

  const provider = await resolveUserAIProvider(params.userId);
  const contextText = await buildScopedAIContext(
    params.userId,
    params.contextModule ?? conversation.contextModule ?? "dashboard"
  );

  // If no external AI provider key is configured, use built-in WAQT intelligence + tool runner
  if (!provider) {
    return runLocalIntelligenceFallback({
      userId: params.userId,
      conversationId: conversation.id,
      message: params.message,
    });
  }

  const history = await prisma.aIMessage.findMany({
    where: { conversationId: conversation.id },
    orderBy: { createdAt: "asc" },
    take: 16,
  });

  const systemPrompt = [
    "You are WAQT AI, the intelligent assistant inside the WAQT Personal Operating System.",
    "Help the user plan intentionally, protect focus blocks, avoid overlapping commitments, and organize tasks, study, projects, notes, finances, reading, and travel.",
    "Use the available tools when creating, scheduling, or querying WAQT records. Always respect user permissions.",
    "Here is the user's scoped live context:",
    contextText,
  ].join("\n\n");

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
      fallbackReason:
        err instanceof Error ? err.message : "External AI provider unreachable",
    });
  }

  const toolResults: Array<{
    name: string;
    result: unknown;
  }> = [];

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

  let finalText = firstResp.content;
  if (!finalText && toolResults.length > 0) {
    finalText = toolResults
      .map((r) => `• ${r.name}: ${JSON.stringify(r.result)}`)
      .join("\n");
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
      provider: firstResp.provider,
      model: firstResp.model,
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
  fallbackReason?: string;
}) {
  const lower = params.message.toLowerCase();
  let reply = "";
  const toolResults: Array<{ name: string; result: unknown }> = [];

  if (/\b(available|free|slot|when am i free)\b/.test(lower)) {
    const res = await runAITool({
      userId: params.userId,
      toolName: "find_available_slots",
      args: { durationMinutes: 60 },
      trigger: "CHAT",
      conversationId: params.conversationId,
    });
    toolResults.push({ name: "find_available_slots", result: res });
    const slots = (res.data as { slots: Array<{ start: string; durationMinutes: number }> }).slots;
    reply =
      slots.length > 0
        ? `Available focus blocks today:\n${slots
            .slice(0, 5)
            .map((s) => `- ${new Date(s.start).toLocaleTimeString()} (${s.durationMinutes}m free)`)
            .join("\n")}`
        : "No open 60-minute focus blocks remain within your configured work hours today.";
  } else if (/\b(summarize|briefing|today|schedule|plan my day)\b/.test(lower)) {
    const res = await runAITool({
      userId: params.userId,
      toolName: "summarize_day",
      args: {},
      trigger: "CHAT",
      conversationId: params.conversationId,
    });
    toolResults.push({ name: "summarize_day", result: res });
    const data = res.data as {
      eventCount: number;
      openTaskCount: number;
      studySessionsCount: number;
      topTasks: Array<{ title: string; priority: string }>;
    };
    reply = [
      `Here is your live WAQT briefing for today:`,
      `• **${data.eventCount}** scheduled calendar event(s)`,
      `• **${data.openTaskCount}** open task(s)`,
      `• **${data.studySessionsCount}** study session(s) planned`,
      data.topTasks.length > 0
        ? `\nTop priorities:\n${data.topTasks.map((t) => `- [${t.priority}] ${t.title}`).join("\n")}`
        : "\nNo open tasks right now — great time to plan intentionally.",
      `\n_Tip: Add an OpenAI, Gemini, Anthropic, or local compatible API key in Settings → AI Engine for full conversational reasoning._`,
    ].join("\n");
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
        : `Prepared **${parsed.title}** (${res.status.replace("_", " ")}). Review and approve it in your AI Actions queue.`;
  }

  const finalReply = params.fallbackReason
    ? `${reply}\n\n_(External provider fallback active: ${params.fallbackReason.slice(0, 140)})_`
    : reply;

  const assistantMsg = await prisma.aIMessage.create({
    data: {
      conversationId: params.conversationId,
      role: AIMessageRole.ASSISTANT,
      content: finalReply,
      toolResults: toolResults as unknown as Prisma.InputJsonValue,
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
