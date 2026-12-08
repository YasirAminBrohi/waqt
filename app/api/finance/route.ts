import { NextResponse } from "next/server";
import {
  LoanDirection,
  LoanStatus,
  Prisma,
  SubscriptionFrequency,
  TransactionType,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import {
  getUserPreferences,
  handleApiError,
  requireSessionUser,
} from "@/lib/auth/session";
import { addMoney, percentageOf, subtractMoney, toDecimal } from "@/lib/utils/money";
import { getMonthBoundsUtc } from "@/lib/utils/date";
import {
  cancelTargetReminders,
  upsertTargetReminder,
} from "@/lib/notifications/service";

const postSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("transaction"),
    type: z.nativeEnum(TransactionType),
    amount: z.number().positive(),
    currency: z.string().min(3).max(5).optional(),
    categoryId: z.string().uuid().nullable().optional(),
    tripId: z.string().uuid().nullable().optional(),
    date: z.string().optional(),
    paymentMethod: z.string().optional(),
    description: z.string().trim().min(1).max(200),
    notes: z.string().optional(),
  }),
  z.object({
    kind: z.literal("budget"),
    month: z.number().int().min(1).max(12),
    year: z.number().int().min(2020).max(2100),
    totalLimit: z.number().positive(),
    allocations: z
      .array(
        z.object({
          categoryId: z.string().uuid(),
          limitAmount: z.number().positive(),
          alertThresholdPercent: z.number().int().min(10).max(100).default(80),
        })
      )
      .optional(),
  }),
  z.object({
    kind: z.literal("savings"),
    name: z.string().trim().min(1).max(120),
    targetAmount: z.number().positive(),
    currentAmount: z.number().min(0).default(0),
    targetDate: z.string().nullable().optional(),
  }),
  z.object({
    kind: z.literal("subscription"),
    name: z.string().trim().min(1).max(120),
    amount: z.number().positive(),
    frequency: z.nativeEnum(SubscriptionFrequency).default(SubscriptionFrequency.MONTHLY),
    nextBillingDate: z.string(),
    reminderDaysBefore: z.number().int().min(0).max(30).default(3),
  }),
  z.object({
    kind: z.literal("loan"),
    direction: z.nativeEnum(LoanDirection),
    personName: z.string().trim().min(1).max(120),
    amount: z.number().positive(),
    currency: z.string().min(3).max(5).optional(),
    givenAt: z.string().optional(),
    dueDate: z.string().nullable().optional(),
    notes: z.string().max(1000).optional(),
    reminderMinutesBefore: z.number().int().min(0).max(10080).optional(),
  }),
]);

export async function GET() {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    const { start: monthStart, end: monthEnd } = getMonthBoundsUtc(
      now,
      prefs.timezone
    );

    const [categories, transactions, budget, savingsGoals, subscriptions, loans] =
      await Promise.all([
        prisma.financeCategory.findMany({
          where: { userId: user.id },
          orderBy: { name: "asc" },
        }),
        prisma.transaction.findMany({
          where: { userId: user.id },
          include: { category: true, trip: { select: { id: true, name: true } } },
          orderBy: { date: "desc" },
          take: 100,
        }),
        prisma.budget.findUnique({
          where: {
            userId_month_year: {
              userId: user.id,
              month: currentMonth,
              year: currentYear,
            },
          },
          include: { allocations: { include: { category: true } } },
        }),
        prisma.savingsGoal.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
        }),
        prisma.subscription.findMany({
          where: { userId: user.id },
          orderBy: { nextBillingDate: "asc" },
        }),
        prisma.loanRecord.findMany({
          where: { userId: user.id },
          orderBy: [{ status: "asc" }, { dueDate: "asc" }, { givenAt: "desc" }],
        }),
      ]);

    const monthTxs = transactions.filter(
      (t) => t.date >= monthStart && t.date <= monthEnd
    );

    const totalIncome = addMoney(
      ...monthTxs
        .filter((t) => t.type === "INCOME")
        .map((t) => t.amount.toString())
    );
    const totalExpense = addMoney(
      ...monthTxs
        .filter((t) => t.type === "EXPENSE")
        .map((t) => t.amount.toString())
    );

    const openLoans = loans.filter((l) => l.status !== LoanStatus.SETTLED);
    const totalLentOpen = addMoney(
      ...openLoans
        .filter((l) => l.direction === LoanDirection.LENT)
        .map((l) => subtractMoney(l.amount.toString(), l.returnedAmount.toString()).toFixed(2))
    );
    const totalBorrowedOpen = addMoney(
      ...openLoans
        .filter((l) => l.direction === LoanDirection.BORROWED)
        .map((l) => subtractMoney(l.amount.toString(), l.returnedAmount.toString()).toFixed(2))
    );

    const allocationProgress = (budget?.allocations ?? []).map((alloc) => {
      const spent = addMoney(
        ...monthTxs
          .filter(
            (t) => t.type === "EXPENSE" && t.categoryId === alloc.categoryId
          )
          .map((t) => t.amount.toString())
      );
      const pct = percentageOf(spent, alloc.limitAmount.toString());
      return {
        ...alloc,
        spent: spent.toFixed(2),
        remaining: subtractMoney(alloc.limitAmount.toString(), spent).toFixed(2),
        percentUsed: pct,
        isAlert: pct >= alloc.alertThresholdPercent,
      };
    });

    return NextResponse.json({
      currency: prefs.currency || "PKR",
      categories,
      transactions,
      summary: {
        month: currentMonth,
        year: currentYear,
        totalIncome: totalIncome.toFixed(2),
        totalExpense: totalExpense.toFixed(2),
        netBalance: subtractMoney(totalIncome, totalExpense).toFixed(2),
        budgetLimit: budget?.totalLimit.toString() ?? null,
        budgetRemaining: budget
          ? subtractMoney(budget.totalLimit.toString(), totalExpense).toFixed(2)
          : null,
        budgetPercentUsed: budget
          ? percentageOf(totalExpense, budget.totalLimit.toString())
          : 0,
        totalLentOpen: totalLentOpen.toFixed(2),
        totalBorrowedOpen: totalBorrowedOpen.toFixed(2),
        netLoanPosition: subtractMoney(totalLentOpen, totalBorrowedOpen).toFixed(2),
      },
      budget,
      allocationProgress,
      savingsGoals: savingsGoals.map((sg) => ({
        ...sg,
        percent: percentageOf(sg.currentAmount.toString(), sg.targetAmount.toString()),
      })),
      subscriptions,
      loans: loans.map((l) => ({
        ...l,
        remainingAmount: subtractMoney(
          l.amount.toString(),
          l.returnedAmount.toString()
        ).toFixed(2),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const prefs = await getUserPreferences(user.id);
    const parsed = postSchema.parse(await req.json());
    const currency = prefs.currency || "PKR";

    if (parsed.kind === "transaction") {
      const tx = await prisma.transaction.create({
        data: {
          userId: user.id,
          type: parsed.type,
          amount: new Prisma.Decimal(toDecimal(parsed.amount).toFixed(2)),
          currency: parsed.currency || currency,
          categoryId: parsed.categoryId ?? null,
          tripId: parsed.tripId ?? null,
          date: parsed.date ? new Date(parsed.date) : new Date(),
          paymentMethod: parsed.paymentMethod,
          description: parsed.description,
          notes: parsed.notes,
        },
        include: { category: true },
      });
      return NextResponse.json({ transaction: tx }, { status: 201 });
    }

    if (parsed.kind === "budget") {
      const budget = await prisma.budget.upsert({
        where: {
          userId_month_year: {
            userId: user.id,
            month: parsed.month,
            year: parsed.year,
          },
        },
        update: {
          totalLimit: new Prisma.Decimal(toDecimal(parsed.totalLimit).toFixed(2)),
          currency,
        },
        create: {
          userId: user.id,
          month: parsed.month,
          year: parsed.year,
          totalLimit: new Prisma.Decimal(toDecimal(parsed.totalLimit).toFixed(2)),
          currency,
        },
      });

      if (parsed.allocations) {
        for (const alloc of parsed.allocations) {
          await prisma.budgetAllocation.upsert({
            where: {
              budgetId_categoryId: {
                budgetId: budget.id,
                categoryId: alloc.categoryId,
              },
            },
            update: {
              limitAmount: new Prisma.Decimal(toDecimal(alloc.limitAmount).toFixed(2)),
              alertThresholdPercent: alloc.alertThresholdPercent,
            },
            create: {
              budgetId: budget.id,
              categoryId: alloc.categoryId,
              limitAmount: new Prisma.Decimal(toDecimal(alloc.limitAmount).toFixed(2)),
              alertThresholdPercent: alloc.alertThresholdPercent,
            },
          });
        }
      }

      return NextResponse.json({ budget }, { status: 201 });
    }

    if (parsed.kind === "savings") {
      const goal = await prisma.savingsGoal.create({
        data: {
          userId: user.id,
          name: parsed.name,
          targetAmount: new Prisma.Decimal(toDecimal(parsed.targetAmount).toFixed(2)),
          currentAmount: new Prisma.Decimal(toDecimal(parsed.currentAmount).toFixed(2)),
          currency,
          targetDate: parsed.targetDate ? new Date(parsed.targetDate) : null,
        },
      });
      if (goal.targetDate) {
        await upsertTargetReminder({
          userId: user.id,
          targetType: "SAVINGS",
          targetId: goal.id,
          title: `Savings target: ${goal.name}`,
          dueAt: goal.targetDate,
        });
      }
      return NextResponse.json({ savingsGoal: goal }, { status: 201 });
    }

    if (parsed.kind === "loan") {
      const givenAt = parsed.givenAt ? new Date(parsed.givenAt) : new Date();
      const dueDate = parsed.dueDate ? new Date(parsed.dueDate) : null;
      const loanCurrency = parsed.currency || currency;
      const loan = await prisma.loanRecord.create({
        data: {
          userId: user.id,
          direction: parsed.direction,
          personName: parsed.personName,
          amount: new Prisma.Decimal(toDecimal(parsed.amount).toFixed(2)),
          currency: loanCurrency,
          givenAt,
          dueDate,
          notes: parsed.notes,
        },
      });

      if (dueDate) {
        await upsertTargetReminder({
          userId: user.id,
          targetType: "LOAN",
          targetId: loan.id,
          title:
            loan.direction === LoanDirection.LENT
              ? `Collect ${loanCurrency} ${loan.amount} from ${loan.personName}`
              : `Repay ${loanCurrency} ${loan.amount} to ${loan.personName}`,
          dueAt: dueDate,
          reminderMinutesBefore: parsed.reminderMinutesBefore,
        });
      }

      return NextResponse.json({ loan }, { status: 201 });
    }

    const nextBilling = new Date(parsed.nextBillingDate);
    const sub = await prisma.subscription.create({
      data: {
        userId: user.id,
        name: parsed.name,
        amount: new Prisma.Decimal(toDecimal(parsed.amount).toFixed(2)),
        currency,
        frequency: parsed.frequency,
        nextBillingDate: nextBilling,
        reminderDaysBefore: parsed.reminderDaysBefore,
      },
    });

    await upsertTargetReminder({
      userId: user.id,
      targetType: "SUBSCRIPTION",
      targetId: sub.id,
      title: `Subscription renewal: ${sub.name} (${currency} ${sub.amount})`,
      dueAt: nextBilling,
      reminderMinutesBefore:
        parsed.reminderDaysBefore > 0 ? parsed.reminderDaysBefore * 1440 : undefined,
    });

    return NextResponse.json({ subscription: sub }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const patchSchema = z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("savings"),
        id: z.string().uuid(),
        addAmount: z.number().positive(),
      }),
      z.object({
        kind: z.literal("loan"),
        id: z.string().uuid(),
        addReturnedAmount: z.number().positive().optional(),
        markSettled: z.boolean().optional(),
      }),
    ]);

    const body = patchSchema.parse(await req.json());

    if (body.kind === "savings") {
      const existing = await prisma.savingsGoal.findFirst({
        where: { id: body.id, userId: user.id },
      });
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

      const next = addMoney(existing.currentAmount.toString(), body.addAmount);
      const updated = await prisma.savingsGoal.update({
        where: { id: existing.id },
        data: { currentAmount: new Prisma.Decimal(next.toFixed(2)) },
      });
      return NextResponse.json({ savingsGoal: updated });
    }

    const existingLoan = await prisma.loanRecord.findFirst({
      where: { id: body.id, userId: user.id },
    });
    if (!existingLoan) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const totalDec = toDecimal(existingLoan.amount.toString());
    let nextReturned = toDecimal(existingLoan.returnedAmount.toString());
    if (body.markSettled) {
      nextReturned = totalDec;
    } else if (body.addReturnedAmount !== undefined) {
      nextReturned = addMoney(nextReturned, body.addReturnedAmount);
      if (nextReturned.greaterThan(totalDec)) {
        nextReturned = totalDec;
      }
    }

    const nextStatus = nextReturned.greaterThanOrEqualTo(totalDec)
      ? LoanStatus.SETTLED
      : nextReturned.greaterThan(0)
        ? LoanStatus.PARTIAL
        : LoanStatus.OPEN;

    const updatedLoan = await prisma.loanRecord.update({
      where: { id: existingLoan.id },
      data: {
        returnedAmount: new Prisma.Decimal(nextReturned.toFixed(2)),
        status: nextStatus,
      },
    });

    if (nextStatus === LoanStatus.SETTLED) {
      await cancelTargetReminders(user.id, "LOAN", existingLoan.id);
    }

    return NextResponse.json({ loan: updatedLoan });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get("kind");
    const id = searchParams.get("id");
    if (!id || !kind) {
      return NextResponse.json({ error: "kind and id required" }, { status: 400 });
    }
    if (kind === "transaction") {
      await prisma.transaction.deleteMany({ where: { id, userId: user.id } });
    } else if (kind === "subscription") {
      await cancelTargetReminders(user.id, "SUBSCRIPTION", id);
      await prisma.subscription.deleteMany({ where: { id, userId: user.id } });
    } else if (kind === "loan") {
      await cancelTargetReminders(user.id, "LOAN", id);
      await prisma.loanRecord.deleteMany({ where: { id, userId: user.id } });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
