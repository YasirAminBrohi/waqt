"use client";

import * as React from "react";
import { signOut } from "next-auth/react";
import {
  Settings,
  Download,
  Trash2,
  KeyRound,
  Globe,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useTheme } from "@/components/providers/theme-provider";

interface ProviderRow {
  id: string;
  provider: string;
  label: string;
  model: string;
  baseUrl: string | null;
  isDefault: boolean;
  maskedKey: string | null;
}

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [timezone, setTimezone] = React.useState("Asia/Karachi");
  const [currency, setCurrency] = React.useState("PKR");
  const [dateFormat, setDateFormat] = React.useState("DD/MM/YYYY");
  const [timeFormat, setTimeFormat] = React.useState("12h");
  const [weekStartsOn, setWeekStartsOn] = React.useState("1");
  const [workStart, setWorkStart] = React.useState("9");
  const [workEnd, setWorkEnd] = React.useState("18");
  const [bufferMin, setBufferMin] = React.useState("15");
  const [savedMsg, setSavedMsg] = React.useState("");

  // Google integration
  const [googleStatus, setGoogleStatus] = React.useState<{
    oauthConfigured: boolean;
    integration: {
      status: string;
      externalAccountEmail: string | null;
      selectedCalendarIds: string[];
    } | null;
    remoteCalendars: Array<{ id: string; summary: string; primary: boolean }>;
  } | null>(null);

  // AI providers
  const [providers, setProviders] = React.useState<ProviderRow[]>([]);
  const [aiProvider, setAiProvider] = React.useState("GEMINI");
  const [aiLabel, setAiLabel] = React.useState("Primary Gemini");
  const [aiModel, setAiModel] = React.useState("gemini-3-flash-preview");
  const [aiKey, setAiKey] = React.useState("");
  const [aiBaseUrl, setAiBaseUrl] = React.useState("");

  const load = React.useCallback(async () => {
    const [pRes, gRes, aiRes] = await Promise.all([
      fetch("/api/preferences"),
      fetch("/api/integrations/google"),
      fetch("/api/ai"),
    ]);
    if (pRes.ok) {
      const { preferences } = await pRes.json();
      setTimezone(preferences.timezone);
      setCurrency(preferences.currency);
      setDateFormat(preferences.dateFormat);
      setTimeFormat(preferences.timeFormat);
      setWeekStartsOn(String(preferences.weekStartsOn));
      setWorkStart(String(preferences.workStartHour));
      setWorkEnd(String(preferences.workEndHour));
      setBufferMin(String(preferences.bufferMinutes));
    }
    if (gRes.ok) setGoogleStatus(await gRes.json());
    if (aiRes.ok) {
      const aiData = await aiRes.json();
      setProviders(aiData.providers ?? []);
    }
  }, []);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timezone,
        currency,
        dateFormat,
        timeFormat,
        weekStartsOn: Number(weekStartsOn),
        workStartHour: Number(workStart),
        workEndHour: Number(workEnd),
        bufferMinutes: Number(bufferMin),
      }),
    });
    if (res.ok) {
      setSavedMsg("Preferences saved.");
      setTimeout(() => setSavedMsg(""), 3000);
    }
  }

  async function connectGoogle() {
    const res = await fetch("/api/integrations/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "connect" }),
    });
    const json = await res.json();
    if (json.authUrl) {
      window.location.href = json.authUrl;
    } else {
      setSavedMsg(json.error || "Google OAuth credentials not set in .env");
    }
  }

  async function saveAIProvider(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_provider",
        provider: aiProvider,
        label: aiLabel,
        model: aiModel,
        apiKey: aiKey || undefined,
        baseUrl: aiBaseUrl || undefined,
        isDefault: true,
      }),
    });
    if (res.ok) {
      setAiKey("");
      setSavedMsg("AI provider configuration encrypted & saved.");
      await load();
    }
  }

  async function deleteAccount() {
    if (!confirm("Permanently delete your WAQT account and all personal data?")) {
      return;
    }
    const res = await fetch("/api/export", { method: "DELETE" });
    if (res.ok) {
      await signOut({ callbackUrl: "/auth/signin" });
    }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <Settings className="h-5 w-5 text-[var(--accent)]" />
          Settings & Security
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Regional defaults, working hours, Google OAuth sync, AI provider keys, and data ownership.
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          {savedMsg}
        </div>
      )}

      {/* Regional & Appearance */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--accent)]" />
            Regional & Scheduling Preferences
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={savePreferences} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label>Timezone</Label>
                <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  <option value="Asia/Karachi">Asia/Karachi (PKT)</option>
                  <option value="UTC">UTC</option>
                  <option value="Asia/Dubai">Asia/Dubai</option>
                  <option value="Europe/London">Europe/London</option>
                  <option value="America/New_York">America/New_York</option>
                </Select>
              </div>
              <div>
                <Label>Currency</Label>
                <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  <option value="PKR">PKR (Rs.)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="AED">AED</option>
                </Select>
              </div>
              <div>
                <Label>Theme</Label>
                <Select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as "light" | "dark" | "system")}
                >
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </Select>
              </div>
              <div>
                <Label>Date Format</Label>
                <Select value={dateFormat} onChange={(e) => setDateFormat(e.target.value)}>
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                </Select>
              </div>
              <div>
                <Label>Time Format</Label>
                <Select value={timeFormat} onChange={(e) => setTimeFormat(e.target.value)}>
                  <option value="12h">12-hour</option>
                  <option value="24h">24-hour</option>
                </Select>
              </div>
              <div>
                <Label>Week Starts</Label>
                <Select value={weekStartsOn} onChange={(e) => setWeekStartsOn(e.target.value)}>
                  <option value="1">Monday</option>
                  <option value="0">Sunday</option>
                </Select>
              </div>
              <div>
                <Label>Work Start Hour</Label>
                <Input
                  type="number"
                  min={0}
                  max={23}
                  value={workStart}
                  onChange={(e) => setWorkStart(e.target.value)}
                />
              </div>
              <div>
                <Label>Work End Hour</Label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={workEnd}
                  onChange={(e) => setWorkEnd(e.target.value)}
                />
              </div>
              <div>
                <Label>AI Scheduling Buffer (mins)</Label>
                <Input
                  type="number"
                  min={0}
                  max={120}
                  value={bufferMin}
                  onChange={(e) => setBufferMin(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit" size="sm">
              Save Preferences
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Google Ecosystem */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-[var(--accent)]" />
            Google Calendar, Gmail & Classroom Integration
          </CardTitle>
          <Badge
            variant={
              googleStatus?.integration?.status === "CONNECTED" ? "success" : "default"
            }
          >
            {googleStatus?.integration?.status || "DISCONNECTED"}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {googleStatus?.integration?.status === "CONNECTED" ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>
                Connected as{" "}
                <strong>{googleStatus.integration.externalAccountEmail}</strong>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const res = await fetch("/api/integrations/google", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "sync_classroom" }),
                    });
                    const json = await res.json();
                    setSavedMsg(
                      res.ok
                        ? `Classroom synced: ${json.summary.coursesSynced} course(s), ${json.summary.assignmentsSynced} assignment(s), ${json.summary.tasksSynced} task(s).`
                        : json.error || "Classroom sync failed"
                    );
                  }}
                >
                  Sync Classroom
                </Button>
                <Button variant="outline" size="sm" onClick={connectGoogle}>
                  Reconnect Scopes
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={async () => {
                    await fetch("/api/integrations/google", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "disconnect" }),
                    });
                    await load();
                  }}
                >
                  Disconnect Google
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-[var(--text-secondary)]">
                Connect Google OAuth 2.0 for bidirectional Calendar sync, Google Classroom assignments, and read-only Gmail extraction.
                {!googleStatus?.oauthConfigured &&
                  " (Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET to .env to authorize.)"}
              </p>
              <Button size="sm" onClick={connectGoogle}>
                Connect Google Account
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* AI Provider Config */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--accent)]" />
            AI Provider Architecture (Encrypted Credentials)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={saveAIProvider} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <Select
              value={aiProvider}
              onChange={(e) => {
                const p = e.target.value;
                setAiProvider(p);
                if (p === "OPENAI") setAiModel("gpt-4o-mini");
                else if (p === "GEMINI") setAiModel("gemini-3-flash-preview");
                else if (p === "ANTHROPIC") setAiModel("claude-sonnet-4-20250514");
                else setAiModel("llama3.1");
              }}
              className="sm:col-span-3"
            >
              <option value="GEMINI">Google Gemini</option>
              <option value="OPENAI">OpenAI</option>
              <option value="ANTHROPIC">Anthropic</option>
              <option value="COMPATIBLE">Compatible / Local</option>
            </Select>
            <Input
              value={aiLabel}
              onChange={(e) => setAiLabel(e.target.value)}
              placeholder="Label"
              className="sm:col-span-3"
              required
            />
            <Input
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              placeholder="Model ID"
              className="sm:col-span-3"
              required
            />
            <Input
              type="password"
              value={aiKey}
              onChange={(e) => setAiKey(e.target.value)}
              placeholder="API Key (AES-256 encrypted)"
              className="sm:col-span-3"
            />
            {aiProvider === "COMPATIBLE" && (
              <Input
                value={aiBaseUrl}
                onChange={(e) => setAiBaseUrl(e.target.value)}
                placeholder="Base URL (e.g. http://localhost:11434/v1)"
                className="sm:col-span-12"
              />
            )}
            <Button type="submit" size="sm" className="sm:col-span-3">
              Save AI Provider
            </Button>
          </form>

          {providers.length > 0 && (
            <div className="space-y-1.5">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold">{p.label}</span> ·{" "}
                    <span className="text-[var(--text-muted)]">
                      {p.provider} / {p.model}
                    </span>
                    {p.maskedKey && (
                      <span className="ml-2 font-mono text-[11px] text-[var(--text-muted)]">
                        ({p.maskedKey})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {p.isDefault && <Badge variant="accent">Default</Badge>}
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/ai", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "delete_provider", id: p.id }),
                        });
                        await load();
                      }}
                      className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Data Ownership */}
      <Card>
        <CardHeader>
          <CardTitle>Data Export & Account Privacy</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" asChild>
            <a href="/api/export">
              <Download className="h-3.5 w-3.5" />
              Export All WAQT Data (JSON)
            </a>
          </Button>
          <Button variant="destructive" size="sm" onClick={deleteAccount}>
            <Trash2 className="h-3.5 w-3.5" />
            Delete Account
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
