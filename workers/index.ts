import { Worker } from "bullmq";
import { getRedisConnectionConfig, WAQT_QUEUES } from "@/lib/queue/bullmq";
import { dispatchDueReminders } from "@/lib/notifications/service";
import { syncGoogleCalendars } from "@/lib/google/calendar-sync";

const redis = getRedisConnectionConfig();

if (!redis) {
  console.log(
    "[WAQT Worker] REDIS_URL not configured. Workers run in inline mode inside the Next.js server."
  );
  process.exit(0);
}

const connection = { url: redis.url, maxRetriesPerRequest: null };

const reminderWorker = new Worker(
  WAQT_QUEUES.REMINDERS,
  async (job) => {
    const { userId } = job.data as { userId: string };
    const count = await dispatchDueReminders(userId);
    return { dispatched: count };
  },
  { connection }
);

const syncWorker = new Worker(
  WAQT_QUEUES.GOOGLE_SYNC,
  async (job) => {
    const { userId } = job.data as { userId: string };
    return syncGoogleCalendars(userId);
  },
  { connection }
);

console.log("[WAQT Worker] Listening for BullMQ jobs...");

process.on("SIGINT", async () => {
  await Promise.all([reminderWorker.close(), syncWorker.close()]);
  process.exit(0);
});
