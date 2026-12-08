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
  ArrowLeftRight,
  CheckCircle2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatMoney } from "@/lib/utils/money";

interface LoanItem {
  id: string;
  direction: "LENT" | "BORROWED";
  personName: string;
  amount: string;
  returnedAmount: string;
  remainingAmount: string;
  currency: string;
  givenAt: string;
  dueDate: string | null;
  status: "OPEN" | "PARTIAL" | "SETTLED";
  notes: string | null;
}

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
    totalLentOpen: string;
    totalBorrowedOpen: string;
    netLoanPosition: string;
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
  loans: LoanItem[];
}

function nowLocalInput(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function FinancePage() {
  const [data, setData] = React.useState<FinancePayload | null>(null);

  // Transaction form
  const [txType, setTxType] = React.useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [txAmount, setTxAmount] = React.useState("");
  const [txDesc, setTxDesc] = React.useState("");
  const [txCatId, setTxCatId] = React.useState("");
  const [txMethod, setTxMethod] = React.useState("Card");

  // Lending & Borrowing form
  const [loanDir, setLoanDir] = React.useState<"LENT" | "BORROWED">("LENT");
  const [loanPerson, setLoanPerson] = React.useState("");
  const [loanAmount, setLoanAmount] = React.useState("");
  const [loanGivenAt, setLoanGivenAt] = React.useState(nowLocalInput);
  const [loanDueAt, setLoanDueAt] = React.useState("");
  const [loanNotes, setLoanNotes] = React.useState("");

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

  async function addLoan(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "loan",
        direction: loanDir,
        personName: loanPerson.trim(),
        amount: Number(loanAmount),
        givenAt: loanGivenAt ? new Date(loanGivenAt).toISOString() : undefined,
        dueDate: loanDueAt ? new Date(loanDueAt).toISOString() : null,
        notes: loanNotes.trim() || undefined,
      }),
    });
    if (res.ok) {
      setLoanPerson("");
      setLoanAmount("");
      setLoanDueAt("");
      setLoanNotes("");
      setLoanGivenAt(nowLocalInput());
      window.dispatchEvent(new Event("waqt:refresh-notifications"));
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
          Manual transaction ledger, lending &amp; borrowing with timestamps, budgets, savings, and subscriptions.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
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
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--accent)]" />
              Lent / Borrowed
            </p>
            <p className="text-xs font-semibold tabular-nums mt-1.5">
              <span className="text-emerald-600 dark:text-emerald-400">
                +{formatMoney(data.summary.totalLentOpen, data.currency)}
              </span>
              {" · "}
              <span className="text-amber-600 dark:text-amber-400">
                -{formatMoney(data.summary.totalBorrowedOpen, data.currency)}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Ledger + Lending & Borrowing */}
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

          {/* Lending & Borrowing */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-[var(--accent)]" />
                Lending &amp; Borrowing
              </CardTitle>
              <Badge>{data.loans.length}</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addLoan} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-4">
                  <Label>Type</Label>
                  <Select
                    value={loanDir}
                    onChange={(e) => setLoanDir(e.target.value as "LENT" | "BORROWED")}
                  >
                    <option value="LENT">I Lent (To Person)</option>
                    <option value="BORROWED">I Borrowed (From Person)</option>
                  </Select>
                </div>
                <div className="sm:col-span-5">
                  <Label>{loanDir === "LENT" ? "Lent To" : "Borrowed From"}</Label>
                  <Input
                    value={loanPerson}
                    onChange={(e) => setLoanPerson(e.target.value)}
                    placeholder="Person name..."
                    required
                  />
                </div>
                <div className="sm:col-span-3">
                  <Label>Amount ({data.currency})</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(e.target.value)}
                    placeholder="5000"
                    required
                  />
                </div>
                <div className="sm:col-span-5">
                  <Label>Date &amp; Time</Label>
                  <Input
                    type="datetime-local"
                    value={loanGivenAt}
                    onChange={(e) => setLoanGivenAt(e.target.value)}
                    required
                  />
                </div>
                <div className="sm:col-span-5">
                  <Label>Repayment Due (2h reminder)</Label>
                  <Input
                    type="datetime-local"
                    value={loanDueAt}
                    onChange={(e) => setLoanDueAt(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2 flex items-end">
                  <Button type="submit" className="w-full">
                    Add
                  </Button>
                </div>
                <div className="sm:col-span-12">
                  <Input
                    value={loanNotes}
                    onChange={(e) => setLoanNotes(e.target.value)}
                    placeholder="Optional note (reason, bank/cash transfer ref)..."
                  />
                </div>
              </form>

              <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
                {data.loans.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                    No lending or borrowing records yet.
                  </p>
                ) : (
                  data.loans.map((l) => (
                    <div
                      key={l.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              l.direction === "LENT" ? "success" : "warning"
                            }
                          >
                            {l.direction === "LENT" ? "Lent To" : "Borrowed From"}
                          </Badge>
                          <span className="font-semibold">{l.personName}</span>
                          <Badge
                            variant={
                              l.status === "SETTLED"
                                ? "success"
                                : l.status === "PARTIAL"
                                  ? "warning"
                                  : "default"
                            }
                          >
                            {l.status}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Time: {new Date(l.givenAt).toLocaleString("en-GB", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: true,
                          })}
                          {l.dueDate &&
                            ` · Due: ${new Date(l.dueDate).toLocaleString("en-GB", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: true,
                            })}`}
                        </p>
                        {l.notes && (
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {l.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <p className="font-semibold tabular-nums">
                            {formatMoney(l.remainingAmount, l.currency)}
                          </p>
                          {l.status === "PARTIAL" && (
                            <p className="text-[10px] text-[var(--text-muted)] tabular-nums">
                              of {formatMoney(l.amount, l.currency)}
                            </p>
                          )}
                        </div>
                        {l.status !== "SETTLED" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={async () => {
                                const input = window.prompt(
                                  `Amount ${l.direction === "LENT" ? "received back" : "repaid"} (${l.currency})?`,
                                  l.remainingAmount
                                );
                                if (!input) return;
                                const amt = Number(input);
                                if (!Number.isFinite(amt) || amt <= 0) return;
                                await fetch("/api/finance", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    kind: "loan",
                                    id: l.id,
                                    addReturnedAmount: amt,
                                  }),
                                });
                                await load();
                              }}
                            >
                              Pay
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Mark settled"
                              onClick={async () => {
                                await fetch("/api/finance", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    kind: "loan",
                                    id: l.id,
                                    markSettled: true,
                                  }),
                                });
                                await load();
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            </Button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/finance?kind=loan&id=${l.id}`, {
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
              </div>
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
                  Add Subscription &amp; Reminder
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
