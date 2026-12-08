import { AIActionCategory, AIProvider } from "@prisma/client";

export interface AIToolDefinition {
  name: string;
  description: string;
  category: AIActionCategory;
  isMutation: boolean;
  parameters: Record<string, unknown>; // JSON Schema
}

export interface AIToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AIChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  toolCallId?: string;
  toolName?: string;
}

export interface AICompletionRequest {
  provider: AIProvider;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  messages: AIChatMessage[];
  tools?: AIToolDefinition[];
  temperature?: number;
}

export interface AICompletionResponse {
  content: string;
  toolCalls: AIToolCall[];
  provider: AIProvider;
  model: string;
}
