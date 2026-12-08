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
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface AIMessage {
  id: string;
  role: string;
  content: string;
  provider: string | null;
  model: string | null;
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
              <CardContent className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[420px]">
                {messages.length === 0 ? (
                  <div className="py-12 text-center space-y-3">
                    <p className="text-xs text-[var(--text-muted)]">
                      Ask WAQT AI to summarize your day, find open focus slots, schedule study, or create records.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {[
                        "Summarize my day and top priorities",
                        "When am I available for 60 minutes today?",
                        "Study AVL trees for two hours tomorrow",
                      ].map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => setInput(prompt)}
                          className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3 text-xs leading-relaxed whitespace-pre-line ${
                        m.role === "USER"
                          ? "ml-auto max-w-[80%] bg-[var(--accent)] text-white"
                          : "mr-auto max-w-[88%] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                      }`}
                    >
                      {m.content}
                      {m.model && (
                        <p className="mt-1.5 text-[10px] opacity-60">
                          {m.provider} · {m.model}
                        </p>
                      )}
                    </div>
                  ))
                )}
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
