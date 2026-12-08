"use client";

import * as React from "react";
import {
  Wallet,
  Plus,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Repeat,
  AlertTriangle,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatMoney } from "@/lib/utils/money";

interface FinancePayload {
  currency: string;
  categories: Array<{ id: string; name: string; type: "INCOME" | "EXPENSE"; color: string }>;
  transactions: Array<{
    id: string;
    type: "INCOME" | "EXPENSE";
    amount: string;
    currency: string;
    date: string;
    paymentMethod: string | null;
    description: string;
    category: { name: string; color: string } | null;
  }>;
  summary: {
    month: number;
    year: number;
    totalIncome: string;
    totalExpense: string;
    netBalance: string;
    budgetLimit: string | null;
    budgetRemaining: string | null;
    budgetPercentUsed: number;
  };
  allocationProgress: Array<{
    id: string;
    limitAmount: string;
    spent: string;
    remaining: string;
    percentUsed: number;
    isAlert: boolean;
    category: { name: string };
  }>;
  savingsGoals: Array<{
    id: string;
    name: string;
    targetAmount: string;
    currentAmount: string;
    currency: string;
    percent: number;
  }>;
  subscriptions: Array<{
    id: string;
    name: string;
    amount: string;
    currency: string;
    frequency: string;
    nextBillingDate: string;
  }>;
}

export default function FinancePage() {
  const [data, setData] = React.useState<FinancePayload | null>(null);

  // Transaction form
  const [txType, setTxType] = React.useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [txAmount, setTxAmount] = React.useState("");
  const [txDesc, setTxDesc] = React.useState("");
  const [txCatId, setTxCatId] = React.useState("");
  const [txMethod, setTxMethod] = React.useState("Card");

  // Budget form
  const [budgetLimit, setBudgetLimit] = React.useState("");

  // Savings goal form
  const [savName, setSavName] = React.useState("");
  const [savTarget, setSavTarget] = React.useState("");

  // Subscription form
  const [subName, setSubName] = React.useState("");
  const [subAmount, setSubAmount] = React.useState("");
  const [subNext, setSubNext] = React.useState("");

  const load = React.useCallback(async () => {
    const res = await fetch("/api/finance");
    if (res.ok) setData(await res.json());
  }, []);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  async function addTransaction(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "transaction",
        type: txType,
        amount: Number(txAmount),
        description: txDesc,
        categoryId: txCatId || null,
        paymentMethod: txMethod,
      }),
    });
    if (res.ok) {
      setTxAmount("");
      setTxDesc("");
      await load();
    }
  }

  async function saveBudget(e: React.FormEvent) {
    e.preventDefault();
    if (!budgetLimit || !data) return;
    await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "budget",
        month: data.summary.month,
        year: data.summary.year,
        totalLimit: Number(budgetLimit),
      }),
    });
    setBudgetLimit("");
    await load();
  }

  async function addSavingsGoal(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "savings",
        name: savName,
        targetAmount: Number(savTarget),
      }),
    });
    setSavName("");
    setSavTarget("");
    await load();
  }

  async function addSubscription(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "subscription",
        name: subName,
        amount: Number(subAmount),
        nextBillingDate: new Date(subNext).toISOString(),
      }),
    });
    setSubName("");
    setSubAmount("");
    setSubNext("");
    await load();
  }

  if (!data) {
    return (
      <div className="py-12 text-center text-xs text-[var(--text-muted)]">
        Loading Finance organizer...
      </div>
    );
  }

  const filteredCats = data.categories.filter((c) => c.type === txType);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <Wallet className="h-5 w-5 text-[var(--accent)]" />
          Personal Finance ({data.currency})
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Manual transaction ledger, exact decimal budgeting, savings goals, and recurring subscriptions.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
              Monthly Income
            </p>
            <p className="text-lg font-semibold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
              {formatMoney(data.summary.totalIncome, data.currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <TrendingDown className="h-3.5 w-3.5 text-red-500" />
              Monthly Expenses
            </p>
            <p className="text-lg font-semibold tabular-nums mt-1">
              {formatMoney(data.summary.totalExpense, data.currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)]">Net Balance</p>
            <p className="text-lg font-semibold tabular-nums mt-1">
              {formatMoney(data.summary.netBalance, data.currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)]">Monthly Budget</p>
            <p className="text-lg font-semibold tabular-nums mt-1">
              {data.summary.budgetLimit
                ? `${formatMoney(data.summary.budgetRemaining, data.currency)} left`
                : "Not set"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Ledger */}
        <div className="lg:col-span-7 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Record Transaction</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={addTransaction} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <Select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as "EXPENSE" | "INCOME")}
                  className="sm:col-span-2"
                >
                  <option value="EXPENSE">Expense</option>
                  <option value="INCOME">Income</option>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="Amount"
                  className="sm:col-span-2"
                  required
                />
                <Input
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  placeholder="Description"
                  className="sm:col-span-4"
                  required
                />
                <Select
                  value={txCatId}
                  onChange={(e) => setTxCatId(e.target.value)}
                  className="sm:col-span-2"
                >
                  <option value="">Category</option>
                  {filteredCats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Input
                  value={txMethod}
                  onChange={(e) => setTxMethod(e.target.value)}
                  placeholder="Method"
                  className="sm:col-span-1"
                />
                <Button type="submit" className="sm:col-span-1">
                  <Plus className="h-4 w-4" />
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Transactions</CardTitle>
              <Badge>{data.transactions.length}</Badge>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-[var(--border-subtle)]">
              {data.transactions.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No transactions recorded yet.
                </p>
              ) : (
                data.transactions.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-medium">{t.description}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {new Date(t.date).toLocaleDateString("en-GB")}
                        {t.category ? ` · ${t.category.name}` : ""}
                        {t.paymentMethod ? ` · ${t.paymentMethod}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-semibold tabular-nums ${
                          t.type === "INCOME"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : ""
                        }`}
                      >
                        {t.type === "INCOME" ? "+" : "-"}
                        {formatMoney(t.amount, t.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/finance?kind=transaction&id=${t.id}`, {
                            method: "DELETE",
                          });
                          await load();
                        }}
                        className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Budgets, Savings, Subscriptions */}
        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Monthly Budget</CardTitle>
              {data.summary.budgetLimit && (
                <Badge
                  variant={
                    data.summary.budgetPercentUsed >= 85 ? "warning" : "default"
                  }
                >
                  {data.summary.budgetPercentUsed}% used
                </Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={saveBudget} className="flex gap-2">
                <Input
                  type="number"
                  value={budgetLimit}
                  onChange={(e) => setBudgetLimit(e.target.value)}
                  placeholder={`Set monthly limit (${data.currency})`}
                />
                <Button type="submit" size="sm">
                  Set Limit
                </Button>
              </form>
              {data.allocationProgress.map((a) => (
                <div key={a.id} className="text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span>{a.category.name}</span>
                    <span className="tabular-nums">
                      {formatMoney(a.spent, data.currency)} /{" "}
                      {formatMoney(a.limitAmount, data.currency)}
                    </span>
                  </div>
                  {a.isAlert && (
                    <p className="text-[11px] text-amber-600 flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      Reached {a.percentUsed}% of allocation
                    </p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PiggyBank className="h-4 w-4 text-[var(--accent)]" />
                Savings Goals
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={addSavingsGoal} className="flex gap-2">
                <Input
                  value={savName}
                  onChange={(e) => setSavName(e.target.value)}
                  placeholder="Goal name..."
                  required
                />
                <Input
                  type="number"
                  value={savTarget}
                  onChange={(e) => setSavTarget(e.target.value)}
                  placeholder="Target"
                  className="w-28"
                  required
                />
                <Button type="submit" size="sm">
                  Add
                </Button>
              </form>
              {data.savingsGoals.map((sg) => (
                <div
                  key={sg.id}
                  className="rounded-lg border border-[var(--border-subtle)] p-2.5 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{sg.name}</span>
                    <span className="tabular-nums">{sg.percent}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${Math.min(100, sg.percent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>
                      {formatMoney(sg.currentAmount, sg.currency)} /{" "}
                      {formatMoney(sg.targetAmount, sg.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/finance", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            kind: "savings",
                            id: sg.id,
                            addAmount: 5000,
                          }),
                        });
                        await load();
                      }}
                      className="text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      +5,000
                    </button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Repeat className="h-4 w-4 text-[var(--accent)]" />
                Subscriptions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={addSubscription} className="grid grid-cols-3 gap-1.5">
                <Input
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Service"
                  required
                />
                <Input
                  type="number"
                  value={subAmount}
                  onChange={(e) => setSubAmount(e.target.value)}
                  placeholder="Amount"
                  required
                />
                <Input
                  type="date"
                  value={subNext}
                  onChange={(e) => setSubNext(e.target.value)}
                  required
                />
                <Button type="submit" size="sm" className="col-span-3">
                  Add Subscription & Reminder
                </Button>
              </form>

              {data.subscriptions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium">{s.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Next: {new Date(s.nextBillingDate).toLocaleDateString("en-GB")}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(s.amount, s.currency)}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
