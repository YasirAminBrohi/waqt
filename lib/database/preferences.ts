import { prisma } from "./prisma";

export async function getUserPreferences(userId: string) {
  const prefs = await prisma.userPreferences.findUnique({ where: { userId } });
  return (
    prefs ?? {
      timezone: "Asia/Karachi",
      currency: "PKR",
      dateFormat: "DD/MM/YYYY",
      timeFormat: "12h",
      weekStartsOn: 1,
      language: "en",
      theme: "SYSTEM" as const,
      workStartHour: 9,
      workEndHour: 18,
      bufferMinutes: 15,
      dailyHydrationGoalMl: 2500,
      dailySleepGoalMin: 480,
      dashboardLayout: null,
    }
  );
}
