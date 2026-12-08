import { AIActionCategory, AIPermissionLevel, TransactionType } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: "Food & Dining", color: "#EA580C", icon: "utensils" },
  { name: "Transport", color: "#2563EB", icon: "car" },
  { name: "Education & Books", color: "#4F46E5", icon: "book-open" },
  { name: "Utilities & Internet", color: "#0D9488", icon: "zap" },
  { name: "Shopping", color: "#DB2777", icon: "shopping-bag" },
  { name: "Health & Fitness", color: "#16A34A", icon: "heart-pulse" },
  { name: "Travel", color: "#7C3AED", icon: "plane" },
  { name: "Other", color: "#64748B", icon: "circle" },
];

const DEFAULT_INCOME_CATEGORIES = [
  { name: "Salary & Stipend", color: "#16A34A", icon: "briefcase" },
  { name: "Freelance", color: "#4F46E5", icon: "laptop" },
  { name: "Allowance & Gift", color: "#0D9488", icon: "gift" },
  { name: "Other Income", color: "#64748B", icon: "wallet" },
];

export async function provisionNewUser(userId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.userPreferences.upsert({
      where: { userId },
      update: {},
      create: {
        userId,
        timezone: process.env.WAQT_DEFAULT_TIMEZONE || "Asia/Karachi",
        currency: process.env.WAQT_DEFAULT_CURRENCY || "PKR",
        dateFormat: process.env.WAQT_DEFAULT_DATE_FORMAT || "DD/MM/YYYY",
        timeFormat: process.env.WAQT_DEFAULT_TIME_FORMAT || "12h",
        weekStartsOn: Number(process.env.WAQT_DEFAULT_WEEK_START || "1"),
      },
    });

    const existingCal = await tx.calendar.findFirst({ where: { userId } });
    if (!existingCal) {
      await tx.calendar.create({
        data: {
          userId,
          name: "Personal",
          color: "#4F46E5",
          isDefault: true,
          isVisible: true,
        },
      });
    }

    for (const cat of DEFAULT_EXPENSE_CATEGORIES) {
      await tx.financeCategory.upsert({
        where: {
          userId_name_type: {
            userId,
            name: cat.name,
            type: TransactionType.EXPENSE,
          },
        },
        update: {},
        create: {
          userId,
          name: cat.name,
          type: TransactionType.EXPENSE,
          color: cat.color,
          icon: cat.icon,
        },
      });
    }

    for (const cat of DEFAULT_INCOME_CATEGORIES) {
      await tx.financeCategory.upsert({
        where: {
          userId_name_type: {
            userId,
            name: cat.name,
            type: TransactionType.INCOME,
          },
        },
        update: {},
        create: {
          userId,
          name: cat.name,
          type: TransactionType.INCOME,
          color: cat.color,
          icon: cat.icon,
        },
      });
    }

    const categories = Object.values(AIActionCategory);
    for (const category of categories) {
      await tx.aIPermission.upsert({
        where: { userId_category: { userId, category } },
        update: {},
        create: {
          userId,
          category,
          level:
            category === AIActionCategory.FINANCE ||
            category === AIActionCategory.EMAIL
              ? AIPermissionLevel.APPROVE
              : AIPermissionLevel.APPROVE,
        },
      });
    }
  });
}
