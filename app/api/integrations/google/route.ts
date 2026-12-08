import { NextResponse } from "next/server";
import {
  GmailRefStatus,
  IntegrationProvider,
  IntegrationStatus,
  SyncStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import {
  generateGoogleAuthUrl,
  isGoogleOAuthConfigured,
  revokeGoogleIntegration,
} from "@/lib/google/oauth";
import {
  listRemoteGoogleCalendars,
  syncGoogleCalendars,
} from "@/lib/google/calendar-sync";
import { discoverRelevantGmailMessages } from "@/lib/google/gmail-sync";
import { syncGoogleClassroom } from "@/lib/google/classroom-sync";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const [integration, gmailRefs, conflicts] = await Promise.all([
      prisma.integration.findUnique({
        where: {
          userId_provider: {
            userId: user.id,
            provider: IntegrationProvider.GOOGLE,
          },
        },
        select: {
          id: true,
          status: true,
          externalAccountEmail: true,
          scopes: true,
          selectedCalendarIds: true,
          updatedAt: true,
          syncStates: true,
        },
      }),
      prisma.gmailReference.findMany({
        where: { userId: user.id },
        orderBy: { receivedAt: "desc" },
        take: 40,
      }),
      prisma.googleCalendarMapping.findMany({
        where: {
          calendar: { userId: user.id },
          syncStatus: SyncStatus.CONFLICT,
        },
        include: { event: true },
      }),
    ]);

    let remoteCalendars: Array<{
      id: string;
      summary: string;
      primary: boolean;
      backgroundColor: string;
      accessRole: string;
    }> = [];
    if (integration?.status === IntegrationStatus.CONNECTED) {
      try {
        remoteCalendars = await listRemoteGoogleCalendars(user.id);
      } catch {
        // Ignore transient remote list failure in status payload
      }
    }

    return NextResponse.json({
      oauthConfigured: isGoogleOAuthConfigured(),
      integration,
      remoteCalendars,
      gmailReferences: gmailRefs,
      conflicts,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const schema = z.discriminatedUnion("action", [
      z.object({ action: z.literal("connect") }),
      z.object({ action: z.literal("disconnect") }),
      z.object({
        action: z.literal("select_calendars"),
        calendarIds: z.array(z.string()),
      }),
      z.object({ action: z.literal("sync_calendar") }),
      z.object({ action: z.literal("sync_classroom") }),
      z.object({ action: z.literal("scan_gmail") }),
      z.object({
        action: z.literal("convert_gmail"),
        gmailRefId: z.string().uuid(),
        targetType: z.enum(["TASK", "EVENT"]),
      }),
      z.object({
        action: z.literal("dismiss_gmail"),
        gmailRefId: z.string().uuid(),
      }),
      z.object({
        action: z.literal("resolve_conflict"),
        mappingId: z.string().uuid(),
        resolution: z.enum(["KEEP_WAQT", "USE_GOOGLE"]),
      }),
    ]);

    const parsed = schema.parse(body);

    switch (parsed.action) {
      case "connect": {
        if (!isGoogleOAuthConfigured()) {
          return NextResponse.json(
            {
              error:
                "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured in .env",
            },
            { status: 400 }
          );
        }
        const { origin } = new URL(req.url);
        const { url } = generateGoogleAuthUrl(user.id, origin);
        return NextResponse.json({ authUrl: url });
      }

      case "disconnect": {
        await revokeGoogleIntegration(user.id);
        return NextResponse.json({ disconnected: true });
      }

      case "select_calendars": {
        await prisma.integration.update({
          where: {
            userId_provider: {
              userId: user.id,
              provider: IntegrationProvider.GOOGLE,
            },
          },
          data: { selectedCalendarIds: parsed.calendarIds },
        });
        return NextResponse.json({ updated: true });
      }

      case "sync_calendar": {
        const summary = await syncGoogleCalendars(user.id);
        return NextResponse.json({ summary });
      }

      case "sync_classroom": {
        try {
          const summary = await syncGoogleClassroom(user.id);
          return NextResponse.json({ summary });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Unable to sync Google Classroom";
          return NextResponse.json({ error: msg }, { status: 400 });
        }
      }

      case "scan_gmail": {
        const result = await discoverRelevantGmailMessages(user.id);
        return NextResponse.json(result);
      }

      case "convert_gmail": {
        const ref = await prisma.gmailReference.findFirst({
          where: { id: parsed.gmailRefId, userId: user.id },
        });
        if (!ref) {
          return NextResponse.json({ error: "Email reference not found" }, { status: 404 });
        }

        if (parsed.targetType === "TASK") {
          const task = await prisma.task.create({
            data: {
              userId: user.id,
              title: ref.subject,
              notes: `From Gmail (${ref.sender}): ${ref.snippet ?? ""}`,
            },
          });
          await prisma.gmailReference.update({
            where: { id: ref.id },
            data: {
              status: GmailRefStatus.CONVERTED,
              linkedRecordType: "Task",
              linkedRecordId: task.id,
            },
          });
          return NextResponse.json({ task });
        }

        let cal = await prisma.calendar.findFirst({
          where: { userId: user.id, isDefault: true },
        });
        if (!cal) {
          cal = await prisma.calendar.create({
            data: { userId: user.id, name: "Personal", isDefault: true },
          });
        }
        const start = new Date(Date.now() + 24 * 3600_000);
        const end = new Date(start.getTime() + 60 * 60_000);
        const event = await prisma.calendarEvent.create({
          data: {
            userId: user.id,
            calendarId: cal.id,
            title: ref.subject,
            description: `Extracted from Gmail (${ref.sender}): ${ref.snippet ?? ""}`,
            startTime: start,
            endTime: end,
          },
        });
        await prisma.gmailReference.update({
          where: { id: ref.id },
          data: {
            status: GmailRefStatus.CONVERTED,
            linkedRecordType: "CalendarEvent",
            linkedRecordId: event.id,
          },
        });
        return NextResponse.json({ event });
      }

      case "dismiss_gmail": {
        await prisma.gmailReference.updateMany({
          where: { id: parsed.gmailRefId, userId: user.id },
          data: { status: GmailRefStatus.DISMISSED },
        });
        return NextResponse.json({ dismissed: true });
      }

      case "resolve_conflict": {
        const mapping = await prisma.googleCalendarMapping.findFirst({
          where: { id: parsed.mappingId, calendar: { userId: user.id } },
          include: { event: true },
        });
        if (!mapping) return NextResponse.json({ error: "Not found" }, { status: 404 });

        if (parsed.resolution === "USE_GOOGLE" && mapping.event && mapping.conflictPayload) {
          const payload = mapping.conflictPayload as {
            remoteTitle?: string;
            remoteStart?: string;
            remoteEnd?: string;
            remoteLocation?: string;
            remoteEtag?: string;
          };
          await prisma.calendarEvent.update({
            where: { id: mapping.event.id },
            data: {
              title: payload.remoteTitle ?? mapping.event.title,
              startTime: payload.remoteStart
                ? new Date(payload.remoteStart)
                : mapping.event.startTime,
              endTime: payload.remoteEnd
                ? new Date(payload.remoteEnd)
                : mapping.event.endTime,
              location: payload.remoteLocation ?? mapping.event.location,
            },
          });
        }

        await prisma.googleCalendarMapping.update({
          where: { id: mapping.id },
          data: {
            syncStatus:
              parsed.resolution === "KEEP_WAQT"
                ? SyncStatus.PENDING_PUSH
                : SyncStatus.SYNCED,
            conflictPayload: undefined,
          },
        });
        return NextResponse.json({ resolved: true });
      }
    }
  } catch (error) {
    return handleApiError(error);
  }
}
