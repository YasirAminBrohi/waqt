"use client";

import * as React from "react";
import { Target, Flame, Plus, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

interface GoalItem {
  id: string;
  title: string;
  horizon: "DAILY" | "WEEKLY" | "MONTHLY" | "LONG_TERM";
  status: string;
  targetValue: number;
  currentValue: number;
  unit: string;
}

interface HabitItem {
  id: string;
  name: string;
  frequency: string;
  currentStreak: number;
  longestStreak: number;
  entries: Array<{ dateKey: string; completed: boolean }>;
}

export default function GoalsPage() {
  const [todayKey, setTodayKey] = React.useState("");
  const [goals, setGoals] = React.useState<GoalItem[]>([]);
  const [habits, setHabits] = React.useState<HabitItem[]>([]);

  const [goalTitle, setGoalTitle] = React.useState("");
  const [goalHorizon, setGoalHorizon] = React.useState("MONTHLY");
  const [goalTarget, setGoalTarget] = React.useState("100");
  const [goalUnit, setGoalUnit] = React.useState("%");

  const [habitName, setHabitName] = React.useState("");
  const [habitFreq, setHabitFreq] = React.useState("DAILY");

  const load = React.useCallback(async () => {
    const res = await fetch("/api/goals");
    if (res.ok) {
      const json = await res.json();
      setTodayKey(json.todayKey);
      setGoals(json.goals ?? []);
      setHabits(json.habits ?? []);
    }
  }, []);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  async function addGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "goal",
        title: goalTitle.trim(),
        horizon: goalHorizon,
        targetValue: Number(goalTarget) || 100,
        unit: goalUnit || "%",
      }),
    });
    setGoalTitle("");
    await load();
  }

  async function incrementGoal(g: GoalItem, delta: number) {
    const next = Math.min(g.targetValue, Math.max(0, g.currentValue + delta));
    await fetch("/api/goals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "goal",
        id: g.id,
        currentValue: next,
        status: next >= g.targetValue ? "COMPLETED" : "ACTIVE",
      }),
    });
    await load();
  }

  async function addHabit(e: React.FormEvent) {
    e.preventDefault();
    if (!habitName.trim()) return;
    await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "habit",
        name: habitName.trim(),
        frequency: habitFreq,
      }),
    });
    setHabitName("");
    await load();
  }

  async function toggleHabit(habitId: string) {
    await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "toggle_habit", habitId }),
    });
    await load();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <Target className="h-5 w-5 text-[var(--accent)]" />
          Goals & Habits
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Set intentional daily, weekly, monthly, and long-term targets alongside distraction-free habits.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Goals */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Goals</CardTitle>
            <Badge>{goals.length}</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={addGoal} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <Input
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="New goal title..."
                className="sm:col-span-5"
                required
              />
              <Select
                value={goalHorizon}
                onChange={(e) => setGoalHorizon(e.target.value)}
                className="sm:col-span-3"
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="LONG_TERM">Long-Term</option>
              </Select>
              <Input
                type="number"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                className="sm:col-span-2"
                placeholder="Target"
              />
              <Input
                value={goalUnit}
                onChange={(e) => setGoalUnit(e.target.value)}
                className="sm:col-span-1"
                placeholder="unit"
              />
              <Button type="submit" size="sm" className="sm:col-span-1">
                <Plus className="h-4 w-4" />
              </Button>
            </form>

            <div className="space-y-2.5">
              {goals.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  No goals added yet.
                </p>
              ) : (
                goals.map((g) => {
                  const pct =
                    g.targetValue > 0
                      ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100))
                      : 0;
                  return (
                    <div
                      key={g.id}
                      className="rounded-lg border border-[var(--border-subtle)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold">{g.title}</p>
                          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {g.currentValue} / {g.targetValue} {g.unit} ({pct}%)
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge>{g.horizon}</Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              incrementGoal(
                                g,
                                Math.max(1, Math.round(g.targetValue / 10))
                              )
                            }
                          >
                            +Progress
                          </Button>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>

        {/* Habits */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[var(--accent)]" />
              Habits & Streaks
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={addHabit} className="flex gap-2">
              <Input
                value={habitName}
                onChange={(e) => setHabitName(e.target.value)}
                placeholder="New daily or weekly habit..."
                required
              />
              <Select
                value={habitFreq}
                onChange={(e) => setHabitFreq(e.target.value)}
                className="w-28"
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
              </Select>
              <Button type="submit" size="sm">
                Add
              </Button>
            </form>

            <div className="space-y-2">
              {habits.map((h) => {
                const doneToday = h.entries.some(
                  (e) => e.dateKey === todayKey && e.completed
                );
                return (
                  <div
                    key={h.id}
                    className="rounded-lg border border-[var(--border-subtle)] p-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => toggleHabit(h.id)}
                      className="flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <CheckCircle2
                        className={`h-4 w-4 ${
                          doneToday ? "text-emerald-600" : "text-[var(--text-muted)]"
                        }`}
                      />
                      <div>
                        <p className="text-xs font-medium">{h.name}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {h.frequency} · Best {h.longestStreak}d
                        </p>
                      </div>
                    </button>
                    <Badge variant={doneToday ? "success" : "default"}>
                      {h.currentStreak}d streak
                    </Badge>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
