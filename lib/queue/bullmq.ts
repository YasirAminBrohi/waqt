import { Queue } from "bullmq";

export const WAQT_QUEUES = {
  REMINDERS: "waqt-reminders",
  GOOGLE_SYNC: "waqt-google-sync",
  AI_BRIEFING: "waqt-ai-briefing",
} as const;

let cachedConnection: { url: string } | null = null;

export function getRedisConnectionConfig(): { url: string } | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (!cachedConnection) {
    cachedConnection = { url };
  }
  return cachedConnection;
}

export async function enqueueJob<T extends Record<string, unknown>>(
  queueName: string,
  jobName: string,
  data: T,
  options?: { delayMs?: number }
): Promise<{ mode: "bullmq" | "inline"; id?: string }> {
  const redis = getRedisConnectionConfig();
  if (!redis) {
    return { mode: "inline" };
  }

  try {
    const queue = new Queue(queueName, {
      connection: { url: redis.url, maxRetriesPerRequest: null },
    });
    const job = await queue.add(jobName, data, {
      delay: options?.delayMs,
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    });
    await queue.close();
    return { mode: "bullmq", id: job.id };
  } catch (error) {
    console.warn(`BullMQ unavailable for ${queueName}, falling back:`, error);
    return { mode: "inline" };
  }
}
