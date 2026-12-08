"use client";

import * as React from "react";
import { HeartPulse, Droplets, Moon, Activity, Smile } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface WellnessPayload {
  goals: { hydrationMl: number; sleepMin: number };
  hydrationTotalMl: number;
  activities: Array<{
    id: string;
    activityType: string;
    durationMinutes: number;
    date: string;
  }>;
  sleepLogs: Array<{
    id: string;
    durationMinutes: number;
    quality: number | null;
    sleepEnd: string;
  }>;
  checkIns: Array<{
    id: string;
    dateKey: string;
    mood: number;
    energy: number;
    stress: number;
  }>;
}

export default function HealthPage() {
  const [data, setData] = React.useState<WellnessPayload | null>(null);
  const [actType, setActType] = React.useState("");
  const [actMin, setActMin] = React.useState("30");
  const [sleepStart, setSleepStart] = React.useState("");
  const [sleepEnd, setSleepEnd] = React.useState("");
  const [mood, setMood] = React.useState("4");
  const [energy, setEnergy] = React.useState("4");
  const [stress, setStress] = React.useState("2");

  const load = React.useCallback(async () => {
    const res = await fetch("/api/health/wellness");
    if (res.ok) setData(await res.json());
  }, []);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  async function logHydration(amountMl: number) {
    await fetch("/api/health/wellness", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "hydration", amountMl }),
    });
    await load();
  }

  async function logActivity(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/health/wellness", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "activity",
        activityType: actType,
        durationMinutes: Number(actMin) || 30,
      }),
    });
    setActType("");
    await load();
  }

  async function logSleep(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/health/wellness", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "sleep",
        sleepStart: new Date(sleepStart).toISOString(),
        sleepEnd: new Date(sleepEnd).toISOString(),
        quality: 4,
      }),
    });
    setSleepStart("");
    setSleepEnd("");
    await load();
  }

  async function submitCheckIn(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/health/wellness", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "checkin",
        mood: Number(mood),
        energy: Number(energy),
        stress: Number(stress),
      }),
    });
    await load();
  }

  if (!data) {
    return (
      <div className="py-12 text-center text-xs text-[var(--text-muted)]">
        Loading Wellness tracker...
      </div>
    );
  }

  const hydrationPct = Math.min(
    100,
    Math.round((data.hydrationTotalMl / data.goals.hydrationMl) * 100)
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <HeartPulse className="h-5 w-5 text-[var(--accent)]" />
          Health & Wellness
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Simple personal wellness tracking for exercise, sleep, hydration, and daily check-ins.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Hydration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Droplets className="h-4 w-4 text-sky-500" />
              Hydration Today
            </CardTitle>
            <Badge>{hydrationPct}%</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-lg font-semibold tabular-nums">
              {data.hydrationTotalMl} ml{" "}
              <span className="text-xs font-normal text-[var(--text-muted)]">
                / {data.goals.hydrationMl} ml goal
              </span>
            </p>
            <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all"
                style={{ width: `${hydrationPct}%` }}
              />
            </div>
            <div className="flex gap-2">
              {[250, 500, 750].map((ml) => (
                <Button
                  key={ml}
                  size="sm"
                  variant="outline"
                  onClick={() => logHydration(ml)}
                >
                  +{ml} ml
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Daily Check-in */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Smile className="h-4 w-4 text-[var(--accent)]" />
              Daily Check-in (1–5)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitCheckIn} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label>Mood</Label>
                  <Input
                    type="number"
                    min={1}
                    max={5}
                    value={mood}
                    onChange={(e) => setMood(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Energy</Label>
                  <Input
                    type="number"
                    min={1}
                    max={5}
                    value={energy}
                    onChange={(e) => setEnergy(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Stress</Label>
                  <Input
                    type="number"
                    min={1}
                    max={5}
                    value={stress}
                    onChange={(e) => setStress(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" size="sm">
                Save Today&apos;s Check-in
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Exercise & Activity */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-600" />
              Exercise & Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={logActivity} className="flex gap-2">
              <Input
                value={actType}
                onChange={(e) => setActType(e.target.value)}
                placeholder="Walk, Run, Gym..."
                required
              />
              <Input
                type="number"
                value={actMin}
                onChange={(e) => setActMin(e.target.value)}
                className="w-24"
                placeholder="Mins"
                required
              />
              <Button type="submit" size="sm">
                Log
              </Button>
            </form>
            <div className="space-y-1.5">
              {data.activities.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                >
                  <span className="font-medium">{a.activityType}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {a.durationMinutes} min
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Sleep Logs */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-[var(--accent)]" />
              Sleep Log
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={logSleep} className="grid grid-cols-2 gap-2">
              <div>
                <Label>Bedtime</Label>
                <Input
                  type="datetime-local"
                  value={sleepStart}
                  onChange={(e) => setSleepStart(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>Wake Up</Label>
                <Input
                  type="datetime-local"
                  value={sleepEnd}
                  onChange={(e) => setSleepEnd(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" size="sm" className="col-span-2">
                Log Sleep
              </Button>
            </form>
            <div className="space-y-1.5">
              {data.sleepLogs.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                >
                  <span>{new Date(s.sleepEnd).toLocaleDateString("en-GB")}</span>
                  <span className="tabular-nums font-medium">
                    {(s.durationMinutes / 60).toFixed(1)} hrs
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
