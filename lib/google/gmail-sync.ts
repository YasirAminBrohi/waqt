import { gmail as googleGmailApi } from "@googleapis/gmail";
import { GmailExtractedType, GmailRefStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { getAuthorizedGoogleClient } from "./oauth";

const RELEVANT_QUERY =
  "(meeting OR invite OR deadline OR assignment OR appointment OR exam OR schedule OR flight OR booking) newer_than:14d";

export function classifyEmailSnippet(
  subject: string,
  snippet: string
): {
  extractedType: GmailExtractedType;
  suggestedTitle: string;
} {
  const combined = `${subject} ${snippet}`.toLowerCase();

  if (/\b(invite|meeting|zoom|google meet|teams|call with)\b/.test(combined)) {
    return {
      extractedType: GmailExtractedType.MEETING_INVITE,
      suggestedTitle: subject || "Meeting Invite",
    };
  }
  if (/\b(deadline|due|submission|assignment|exam|quiz)\b/.test(combined)) {
    return {
      extractedType: GmailExtractedType.DEADLINE,
      suggestedTitle: subject || "Upcoming Deadline",
    };
  }
  if (/\b(appointment|doctor|interview|reservation|check-in)\b/.test(combined)) {
    return {
      extractedType: GmailExtractedType.APPOINTMENT,
      suggestedTitle: subject || "Appointment",
    };
  }
  if (/\b(action required|follow up|please review|todo|task|confirm)\b/.test(combined)) {
    return {
      extractedType: GmailExtractedType.TASK,
      suggestedTitle: subject || "Follow-up Task",
    };
  }

  return {
    extractedType: GmailExtractedType.NONE,
    suggestedTitle: subject,
  };
}

export async function discoverRelevantGmailMessages(userId: string) {
  const { client, integrationId } = await getAuthorizedGoogleClient(userId);
  const api = googleGmailApi({ version: "v1", auth: client });

  const listRes = await api.users.messages.list({
    userId: "me",
    q: RELEVANT_QUERY,
    maxResults: 20,
  });

  const messages = listRes.data.messages ?? [];
  let discovered = 0;

  for (const msg of messages) {
    if (!msg.id) continue;
    const existing = await prisma.gmailReference.findUnique({
      where: {
        userId_gmailMessageId: { userId, gmailMessageId: msg.id },
      },
    });
    if (existing) continue;

    const full = await api.users.messages.get({
      userId: "me",
      id: msg.id,
      format: "metadata",
      metadataHeaders: ["Subject", "From", "Date"],
    });

    const headers = full.data.payload?.headers ?? [];
    const subject =
      headers.find((h) => h.name === "Subject")?.value || "(No Subject)";
    const sender = headers.find((h) => h.name === "From")?.value || "Unknown";
    const dateStr = headers.find((h) => h.name === "Date")?.value;
    const receivedAt = dateStr ? new Date(dateStr) : new Date();
    const snippet = full.data.snippet || "";

    const classification = classifyEmailSnippet(subject, snippet);
    if (classification.extractedType === GmailExtractedType.NONE) continue;

    await prisma.gmailReference.create({
      data: {
        userId,
        gmailMessageId: msg.id,
        threadId: full.data.threadId || msg.id,
        subject,
        sender,
        receivedAt: Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt,
        snippet,
        extractedType: classification.extractedType,
        extractedPayload: {
          suggestedTitle: classification.suggestedTitle,
          sender,
          receivedAt: receivedAt.toISOString(),
        } as Prisma.InputJsonValue,
        status: GmailRefStatus.NEW,
      },
    });
    discovered += 1;
  }

  await prisma.syncState.upsert({
    where: {
      integrationId_resourceType_resourceKey: {
        integrationId,
        resourceType: "GMAIL",
        resourceKey: "inbox-relevant",
      },
    },
    update: { lastSyncedAt: new Date(), lastError: null },
    create: {
      integrationId,
      resourceType: "GMAIL",
      resourceKey: "inbox-relevant",
      lastSyncedAt: new Date(),
    },
  });

  return { discovered, scanned: messages.length };
}
