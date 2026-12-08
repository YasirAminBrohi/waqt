import { AIProvider } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { decryptSecret } from "@/lib/security/crypto";
import type {
  AICompletionRequest,
  AICompletionResponse,
  AIToolCall,
  AIToolDefinition,
} from "./types";

export interface ResolvedAIProvider {
  provider: AIProvider;
  model: string;
  apiKey: string;
  baseUrl?: string;
}

export async function resolveUserAIProvider(
  userId: string
): Promise<ResolvedAIProvider | null> {
  const userConfig = await prisma.aIProviderConfig.findFirst({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
  });

  if (userConfig) {
    const apiKey = userConfig.encryptedApiKey
      ? decryptSecret(userConfig.encryptedApiKey)
      : "";
    if (apiKey || userConfig.provider === AIProvider.COMPATIBLE) {
      return {
        provider: userConfig.provider,
        model: userConfig.model,
        apiKey,
        baseUrl: userConfig.baseUrl ?? undefined,
      };
    }
  }

  // Fallback to server-side environment defaults
  if (process.env.GEMINI_API_KEY) {
    return {
      provider: AIProvider.GEMINI,
      model: process.env.GEMINI_DEFAULT_MODEL || "gemini-3-flash-preview",
      apiKey: process.env.GEMINI_API_KEY,
    };
  }
  if (process.env.OPENAI_API_KEY) {
    return {
      provider: AIProvider.OPENAI,
      model: process.env.OPENAI_DEFAULT_MODEL || "gpt-4o-mini",
      apiKey: process.env.OPENAI_API_KEY,
    };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      provider: AIProvider.ANTHROPIC,
      model: process.env.ANTHROPIC_DEFAULT_MODEL || "claude-sonnet-4-20250514",
      apiKey: process.env.ANTHROPIC_API_KEY,
      baseUrl: process.env.ANTHROPIC_BASE_URL,
    };
  }
  if (process.env.AI_COMPATIBLE_BASE_URL) {
    return {
      provider: AIProvider.COMPATIBLE,
      model: process.env.AI_COMPATIBLE_MODEL || "llama3.1",
      apiKey: process.env.AI_COMPATIBLE_API_KEY || "",
      baseUrl: process.env.AI_COMPATIBLE_BASE_URL,
    };
  }

  return null;
}

export async function callAIProvider(
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  switch (req.provider) {
    case AIProvider.OPENAI:
    case AIProvider.COMPATIBLE:
      return callOpenAICompatible(req);
    case AIProvider.GEMINI:
      return callGemini(req);
    case AIProvider.ANTHROPIC:
      return callAnthropic(req);
    default:
      throw new Error(`Unsupported AI provider: ${req.provider}`);
  }
}

async function callOpenAICompatible(
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  const baseUrl = (req.baseUrl || "https://api.openai.com/v1").replace(
    /\/+$/,
    ""
  );
  const endpoint = baseUrl.endsWith("/chat/completions")
    ? baseUrl
    : `${baseUrl}/chat/completions`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (req.apiKey) {
    headers["Authorization"] = `Bearer ${req.apiKey}`;
  }

  const tools = req.tools?.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: req.model,
      temperature: req.temperature ?? 0.3,
      messages: req.messages.map((m) => ({
        role: m.role === "tool" ? "tool" : m.role,
        content: m.content,
        ...(m.toolCallId ? { tool_call_id: m.toolCallId } : {}),
      })),
      ...(tools && tools.length > 0 ? { tools } : {}),
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI/Compatible error (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id: string;
          function: { name: string; arguments: string };
        }>;
      };
    }>;
  };

  const msg = data.choices?.[0]?.message;
  const toolCalls: AIToolCall[] = (msg?.tool_calls ?? []).map((tc) => ({
    id: tc.id,
    name: tc.function.name,
    arguments: safeJsonParse(tc.function.arguments),
  }));

  return {
    content: msg?.content || "",
    toolCalls,
    provider: req.provider,
    model: req.model,
  };
}

async function callGemini(
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  if (!req.apiKey) throw new Error("Gemini API key missing");
  const apiKey = req.apiKey;

  const systemParts = req.messages
    .filter((m) => m.role === "system")
    .map((m) => ({ text: m.content }));

  const contents = req.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const functionDeclarations = req.tools?.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));

  let activeModel = req.model;
  const invokeGemini = async (modelName: string) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelName
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(systemParts.length > 0
          ? { systemInstruction: { parts: systemParts } }
          : {}),
        contents,
        ...(functionDeclarations && functionDeclarations.length > 0
          ? { tools: [{ functionDeclarations }] }
          : {}),
        generationConfig: {
          temperature: req.temperature ?? 0.3,
        },
      }),
    });
  };

  let response = await invokeGemini(activeModel);
  if (
    response.status === 404 &&
    activeModel !== "gemini-3-flash-preview"
  ) {
    activeModel = "gemini-3-flash-preview";
    response = await invokeGemini(activeModel);
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          functionCall?: { name: string; args?: Record<string, unknown> };
        }>;
      };
    }>;
  };

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const textContent = parts
    .filter((p) => typeof p.text === "string")
    .map((p) => p.text)
    .join("\n");

  const toolCalls: AIToolCall[] = parts
    .filter((p) => p.functionCall)
    .map((p, idx) => ({
      id: `gemini-call-${idx}-${Date.now()}`,
      name: p.functionCall!.name,
      arguments: p.functionCall!.args ?? {},
    }));

  return {
    content: textContent,
    toolCalls,
    provider: AIProvider.GEMINI,
    model: activeModel,
  };
}

async function callAnthropic(
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  if (!req.apiKey) throw new Error("Anthropic API key missing");

  const baseUrl = (req.baseUrl || "https://api.anthropic.com").replace(
    /\/+$/,
    ""
  );
  const endpoint = baseUrl.endsWith("/messages")
    ? baseUrl
    : baseUrl.endsWith("/v1")
      ? `${baseUrl}/messages`
      : `${baseUrl}/v1/messages`;
  const systemText = req.messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");

  const messages = req.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: m.content,
    }));

  const tools = req.tools?.map((t: AIToolDefinition) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
  }));

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": req.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: req.model,
      max_tokens: 1500,
      ...(systemText ? { system: systemText } : {}),
      messages,
      ...(tools && tools.length > 0 ? { tools } : {}),
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as {
    content?: Array<
      | { type: "text"; text: string }
      | {
          type: "tool_use";
          id: string;
          name: string;
          input: Record<string, unknown>;
        }
    >;
  };

  const blocks = data.content ?? [];
  const textContent = blocks
    .filter((b): b is { type: "text"; text: string } => b.type === "text")
    .map((b) => b.text)
    .join("\n");

  const toolCalls: AIToolCall[] = blocks
    .filter(
      (
        b
      ): b is {
        type: "tool_use";
        id: string;
        name: string;
        input: Record<string, unknown>;
      } => b.type === "tool_use"
    )
    .map((b) => ({
      id: b.id,
      name: b.name,
      arguments: b.input ?? {},
    }));

  return {
    content: textContent,
    toolCalls,
    provider: AIProvider.ANTHROPIC,
    model: req.model,
  };
}

function safeJsonParse(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}
