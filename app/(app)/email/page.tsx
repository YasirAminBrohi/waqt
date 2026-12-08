"use client";

import * as React from "react";
import Link from "next/link";
import { Mail, RefreshCw, CheckSquare, CalendarPlus, X, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface GmailRef {
  id: string;
  subject: string;
  sender: string;
  receivedAt: string;
  snippet: string | null;
  extractedType: string;
  status: string;
}

export default function EmailPage() {
  const [connected, setConnected] = React.useState(false);
  const [refs, setRefs] = React.useState<GmailRef[]>([]);
  const [scanning, setScanning] = React.useState(false);
  const [message, setMessage] = React.useState("");

  const load = React.useCallback(async () => {
    const res = await fetch("/api/integrations/google");
    if (res.ok) {
      const json = await res.json();
      setConnected(json.integration?.status === "CONNECTED");
      setRefs(json.gmailReferences ?? []);
    }
  }, []);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  async function scanGmail() {
    setScanning(true);
    setMessage("");
    try {
      const res = await fetch("/api/integrations/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "scan_gmail" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage(json.error || "Unable to scan Gmail.");
      } else {
        setMessage(`Scanned ${json.scanned} message(s), discovered ${json.discovered} actionable item(s).`);
        await load();
      }
    } finally {
      setScanning(false);
    }
  }

  async function convert(gmailRefId: string, targetType: "TASK" | "EVENT") {
    const res = await fetch("/api/integrations/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "convert_gmail", gmailRefId, targetType }),
    });
    if (res.ok) {
      setMessage(`Converted email into WAQT ${targetType.toLowerCase()}.`);
      await load();
    }
  }

  async function dismiss(gmailRefId: string) {
    await fetch("/api/integrations/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "dismiss_gmail", gmailRefId }),
    });
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Mail className="h-5 w-5 text-[var(--accent)]" />
            Smart Email Processing (Gmail)
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Read-only discovery of invites, deadlines, appointments, and action items — never a full inbox clone.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {connected ? (
            <Button size="sm" onClick={scanGmail} disabled={scanning}>
              <RefreshCw className={`h-3.5 w-3.5 ${scanning ? "animate-spin" : ""}`} />
              {scanning ? "Scanning..." : "Scan Relevant Emails"}
            </Button>
          ) : (
            <Button size="sm" asChild>
              <Link href="/settings">Connect Google in Settings</Link>
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="p-4 flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-2 text-[var(--text-secondary)]">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Gmail access uses read-only scope (`gmail.readonly`), stores only metadata references, and requires your approval before creating events or tasks.
          </span>
          <Badge variant={connected ? "success" : "default"}>
            {connected ? "Connected" : "Not Connected"}
          </Badge>
        </CardContent>
      </Card>

      {message && (
        <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent)]">
          {message}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Extracted Email References</CardTitle>
          <Badge>{refs.length}</Badge>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {refs.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--text-muted)]">
              No extracted email items yet. Connect Google in Settings and click &ldquo;Scan Relevant Emails&rdquo;.
            </p>
          ) : (
            refs.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border border-[var(--border-subtle)] p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="accent">{r.extractedType}</Badge>
                    <Badge>{r.status}</Badge>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {new Date(r.receivedAt).toLocaleDateString("en-GB")}
                    </span>
                  </div>
                  <p className="text-xs font-semibold truncate">{r.subject}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    From: {r.sender}
                  </p>
                  {r.snippet && (
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                      {r.snippet}
                    </p>
                  )}
                </div>

                {r.status === "NEW" && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => convert(r.id, "TASK")}>
                      <CheckSquare className="h-3.5 w-3.5" />
                      Create Task
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => convert(r.id, "EVENT")}>
                      <CalendarPlus className="h-3.5 w-3.5" />
                      Create Event
                    </Button>
                    <Button size="icon-sm" variant="ghost" onClick={() => dismiss(r.id)}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
