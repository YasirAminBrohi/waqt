import { NextResponse } from "next/server";
import {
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

    const [categories, transactions, budget, savingsGoals, subscriptions] =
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

    // Budget progress & category alerts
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
      },
      budget,
      allocationProgress,
      savingsGoals: savingsGoals.map((sg) => ({
        ...sg,
        percent: percentageOf(sg.currentAmount.toString(), sg.targetAmount.toString()),
      })),
      subscriptions,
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
      return NextResponse.json({ savingsGoal: goal }, { status: 201 });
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

    await prisma.reminder.create({
      data: {
        userId: user.id,
        targetType: "SUBSCRIPTION",
        targetId: sub.id,
        title: `Subscription renewal: ${sub.name} (${currency} ${sub.amount})`,
        remindAt: new Date(
          nextBilling.getTime() - parsed.reminderDaysBefore * 86400_000
        ),
      },
    });

    return NextResponse.json({ subscription: sub }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = z
      .object({
        kind: z.literal("savings"),
        id: z.string().uuid(),
        addAmount: z.number().positive(),
      })
      .parse(await req.json());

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
      await prisma.subscription.deleteMany({ where: { id, userId: user.id } });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
