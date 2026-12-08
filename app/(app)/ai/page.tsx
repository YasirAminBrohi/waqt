"use client";

import * as React from "react";
import {
  Sparkles,
  Send,
  Check,
  X,
  RotateCcw,
  Shield,
  MessageSquare,
  Volume2,
  Square,
  Copy,
  BookOpen,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MarkdownMessage } from "@/components/ai/markdown-message";

interface ToolResultEntry {
  name: string;
  result: unknown;
}

interface AIMessage {
  id: string;
  role: string;
  content: string;
  provider: string | null;
  model: string | null;
  toolResults?: ToolResultEntry[] | null;
  createdAt: string;
}

interface AIActionItem {
  id: string;
  actionName: string;
  category: string;
  trigger: string;
  status: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface AIPermissionItem {
  category: string;
  level: "SUGGEST" | "APPROVE" | "AUTO";
}

export default function AIPage() {
  const [conversations, setConversations] = React.useState<
    Array<{ id: string; title: string; contextModule: string | null }>
  >([]);
  const [conversationId, setConversationId] = React.useState<string>("");
  const [messages, setMessages] = React.useState<AIMessage[]>([]);
  const [actions, setActions] = React.useState<AIActionItem[]>([]);
  const [permissions, setPermissions] = React.useState<AIPermissionItem[]>([]);
  const [contextModule, setContextModule] = React.useState("dashboard");
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [speakingId, setSpeakingId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const chatEndRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function stripMarkdownForSpeech(markdown: string): string {
    return markdown
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#*_`>|~]/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
  }

  function toggleReadAloud(msg: AIMessage) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      stripMarkdownForSpeech(msg.content)
    );
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utterance);
  }

  async function copyMessage(msg: AIMessage) {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(msg.content);
    setCopiedId(msg.id);
    setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
  }

  const load = React.useCallback(async (convId?: string) => {
    const targetId = convId ?? conversationId;
    const url = targetId
      ? `/api/ai?conversationId=${encodeURIComponent(targetId)}`
      : "/api/ai";
    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      setConversations(json.conversations ?? []);
      setMessages(json.activeMessages ?? []);
      setActions(json.actions ?? []);
      setPermissions(json.permissions ?? []);
    }
  }, [conversationId]);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  React.useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "chat",
          message: input.trim(),
          conversationId: conversationId || undefined,
          contextModule,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setInput("");
        setConversationId(json.conversationId);
        await load(json.conversationId);
      }
    } finally {
      setSending(false);
    }
  }

  async function handleAction(
    type: "approve_action" | "reject_action" | "undo_action",
    actionId: string
  ) {
    await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: type, actionId }),
    });
    await load();
  }

  async function updatePermission(category: string, level: string) {
    await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_permission", category, level }),
    });
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--accent)]" />
            WAQT AI Engine
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Context-aware scheduling, natural-language actions, permission controls, and full audit trail.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Select
            value={contextModule}
            onChange={(e) => setContextModule(e.target.value)}
            className="w-40"
          >
            <option value="dashboard">Context: Dashboard</option>
            <option value="calendar">Context: Calendar</option>
            <option value="tasks">Context: Tasks</option>
            <option value="study">Context: Study</option>
            <option value="projects">Context: Projects</option>
            <option value="finance">Context: Finance</option>
          </Select>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setConversationId("");
              setMessages([]);
            }}
          >
            New Chat
          </Button>
        </div>
      </div>

      <Tabs defaultValue="chat">
        <TabsList>
          <TabsTrigger value="chat">Assistant Chat</TabsTrigger>
          <TabsTrigger value="actions">
            Activity & Approvals ({actions.filter((a) => a.status === "PENDING").length})
          </TabsTrigger>
          <TabsTrigger value="permissions">Autonomy Permissions</TabsTrigger>
        </TabsList>

        <TabsContent value="chat" className="mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Conversations</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 max-h-[420px] overflow-y-auto">
                {conversations.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                    Start a conversation below.
                  </p>
                ) : (
                  conversations.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setConversationId(c.id);
                        load(c.id);
                      }}
                      className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs cursor-pointer ${
                        conversationId === c.id
                          ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                          : "hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{c.title}</span>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-9 flex flex-col min-h-[480px]">
              <CardContent className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[520px]">
                {messages.length === 0 ? (
                  <div className="py-12 text-center space-y-3">
                    <p className="text-xs text-[var(--text-muted)]">
                      Ask WAQT AI to summarize your day, find open focus slots, schedule study, explain WAQT features, or create records.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {[
                        "Summarize my day and top priorities",
                        "When am I available for 60 minutes today?",
                        "Study AVL trees for two hours tomorrow",
                        "Give me a WAQT README overview of modules & shortcuts",
                      ].map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => setInput(prompt)}
                          className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer inline-flex items-center gap-1.5"
                        >
                          {prompt.includes("README") && (
                            <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
                          )}
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3 text-xs leading-relaxed ${
                        m.role === "USER"
                          ? "ml-auto max-w-[80%] bg-[var(--accent)] text-white whitespace-pre-line"
                          : "mr-auto max-w-[90%] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                      }`}
                    >
                      {m.role === "USER" ? (
                        m.content
                      ) : (
                        <>
                          <MarkdownMessage content={m.content} />
                          {Array.isArray(m.toolResults) && m.toolResults.length > 0 && (
                            <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {m.toolResults.map((tr, idx) => (
                                  <Badge key={`${m.id}-tr-${idx}`} variant="default">
                                    {tr.name}
                                  </Badge>
                                ))}
                              </div>
                              <details className="text-[10px] text-[var(--text-muted)]">
                                <summary className="cursor-pointer hover:text-[var(--text-secondary)]">
                                  Inspect tool payload
                                </summary>
                                <pre className="mt-1.5 max-h-40 overflow-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 font-mono text-[10px]">
                                  {JSON.stringify(m.toolResults, null, 2)}
                                </pre>
                              </details>
                            </div>
                          )}
                          <div className="mt-2 pt-1.5 border-t border-[var(--border-subtle)]/60 flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                            <span>
                              {m.model ? `${m.provider} · ${m.model}` : "WAQT AI"}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleReadAloud(m)}
                                className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                                title={speakingId === m.id ? "Stop reading" : "Read aloud"}
                              >
                                {speakingId === m.id ? (
                                  <>
                                    <Square className="h-3 w-3" />
                                    Stop
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="h-3 w-3" />
                                    Read
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => copyMessage(m)}
                                className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                                title="Copy Markdown"
                              >
                                {copiedId === m.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-500" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copy
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </CardContent>

              <form
                onSubmit={sendMessage}
                className="border-t border-[var(--border-subtle)] p-3 flex gap-2"
              >
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask WAQT AI or enter natural-language instruction..."
                />
                <Button type="submit" disabled={sending || !input.trim()}>
                  <Send className="h-4 w-4" />
                  {sending ? "Thinking..." : "Send"}
                </Button>
              </form>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="actions" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>AI Activity History & Approval Queue</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {actions.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No AI tool actions recorded yet.
                </p>
              ) : (
                actions.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg border border-[var(--border-subtle)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">{a.actionName}</span>
                        <Badge>{a.category}</Badge>
                        <Badge
                          variant={
                            a.status === "EXECUTED"
                              ? "success"
                              : a.status === "PENDING"
                                ? "warning"
                                : "default"
                          }
                        >
                          {a.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] font-mono text-[var(--text-muted)]">
                        {JSON.stringify(a.payload)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {a.status === "PENDING" && (
                        <>
                          <Button
                            size="sm"
                            onClick={() => handleAction("approve_action", a.id)}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleAction("reject_action", a.id)}
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </>
                      )}
                      {a.status === "EXECUTED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleAction("undo_action", a.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Undo
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="permissions" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[var(--accent)]" />
                Autonomy Permission Matrix
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {permissions.map((p) => (
                <div
                  key={p.category}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2.5"
                >
                  <span className="text-xs font-medium">{p.category}</span>
                  <Select
                    value={p.level}
                    onChange={(e) => updatePermission(p.category, e.target.value)}
                    className="w-28 h-8 text-xs"
                  >
                    <option value="SUGGEST">Suggest</option>
                    <option value="APPROVE">Approve</option>
                    <option value="AUTO">Auto</option>
                  </Select>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
