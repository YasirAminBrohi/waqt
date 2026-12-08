import { calendar as googleCalendarApi, type calendar_v3 } from "@googleapis/calendar";
import { EventSource, Prisma, SyncStatus } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { getAuthorizedGoogleClient } from "./oauth";

export interface CalendarSyncSummary {
  calendarsSynced: number;
  imported: number;
  updated: number;
  deleted: number;
  pushed: number;
  conflicts: number;
  errors: string[];
}

export async function listRemoteGoogleCalendars(userId: string) {
  const { client } = await getAuthorizedGoogleClient(userId);
  const api = googleCalendarApi({ version: "v3", auth: client });
  const res = await api.calendarList.list();
  return (res.data.items ?? []).map((cal) => ({
    id: cal.id!,
    summary: cal.summary || "Untitled Calendar",
    primary: Boolean(cal.primary),
    backgroundColor: cal.backgroundColor || "#4F46E5",
    accessRole: cal.accessRole || "reader",
  }));
}

export async function syncGoogleCalendars(
  userId: string
): Promise<CalendarSyncSummary> {
  const { client, integrationId } = await getAuthorizedGoogleClient(userId);
  const api = googleCalendarApi({ version: "v3", auth: client });

  const integration = await prisma.integration.findUniqueOrThrow({
    where: { id: integrationId },
  });

  const remoteList = await api.calendarList.list();
  const selectedIds =
    integration.selectedCalendarIds.length > 0
      ? new Set(integration.selectedCalendarIds)
      : new Set(
          (remoteList.data.items ?? [])
            .filter((c) => c.primary)
            .map((c) => c.id!)
        );

  const summary: CalendarSyncSummary = {
    calendarsSynced: 0,
    imported: 0,
    updated: 0,
    deleted: 0,
    pushed: 0,
    conflicts: 0,
    errors: [],
  };

  for (const remoteCal of remoteList.data.items ?? []) {
    if (!remoteCal.id || !selectedIds.has(remoteCal.id)) continue;

    try {
      // Ensure corresponding local WAQT calendar exists
      let localCal = await prisma.calendar.findFirst({
        where: { userId, externalCalendarId: remoteCal.id },
      });
      if (!localCal) {
        localCal = await prisma.calendar.create({
          data: {
            userId,
            name: remoteCal.summary || "Google Calendar",
            color: remoteCal.backgroundColor || "#4F46E5",
            externalCalendarId: remoteCal.id,
            isReadOnly: remoteCal.accessRole === "reader",
          },
        });
      }

      // Pull changes via incremental syncToken
      const syncState = await prisma.syncState.findUnique({
        where: {
          integrationId_resourceType_resourceKey: {
            integrationId,
            resourceType: "CALENDAR",
            resourceKey: remoteCal.id,
          },
        },
      });

      let nextSyncToken: string | undefined;
      let pageToken: string | undefined;
      let useSyncToken = syncState?.syncToken ?? undefined;

      do {
        try {
          const eventsRes = await api.events.list({
            calendarId: remoteCal.id,
            singleEvents: false,
            syncToken: useSyncToken,
            pageToken,
            maxResults: 250,
            timeMin: useSyncToken
              ? undefined
              : new Date(Date.now() - 90 * 86400_000).toISOString(),
          });

          for (const gEvent of eventsRes.data.items ?? []) {
            await reconcileRemoteEvent({
              userId,
              localCalendarId: localCal.id,
              remoteCalendarId: remoteCal.id,
              gEvent,
              summary,
            });
          }

          pageToken = eventsRes.data.nextPageToken ?? undefined;
          nextSyncToken = eventsRes.data.nextSyncToken ?? nextSyncToken;
        } catch (err: unknown) {
          const status = (err as { code?: number })?.code;
          // 410 GONE means syncToken expired — reset and do clean full sync
          if (status === 410 && useSyncToken) {
            useSyncToken = undefined;
            pageToken = undefined;
            continue;
          }
          throw err;
        }
      } while (pageToken);

      // Push local WAQT-originated or pending changes to Google if writable
      if (!localCal.isReadOnly) {
        await pushPendingEventsToGoogle({
          api,
          userId,
          localCalendarId: localCal.id,
          remoteCalendarId: remoteCal.id,
          summary,
        });
      }

      await prisma.syncState.upsert({
        where: {
          integrationId_resourceType_resourceKey: {
            integrationId,
            resourceType: "CALENDAR",
            resourceKey: remoteCal.id,
          },
        },
        update: {
          syncToken: nextSyncToken ?? syncState?.syncToken,
          lastSyncedAt: new Date(),
          lastError: null,
          retryCount: 0,
        },
        create: {
          integrationId,
          resourceType: "CALENDAR",
          resourceKey: remoteCal.id,
          syncToken: nextSyncToken,
          lastSyncedAt: new Date(),
        },
      });

      summary.calendarsSynced += 1;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      summary.errors.push(`${remoteCal.summary || remoteCal.id}: ${msg}`);
    }
  }

  return summary;
}

async function reconcileRemoteEvent(params: {
  userId: string;
  localCalendarId: string;
  remoteCalendarId: string;
  gEvent: calendar_v3.Schema$Event;
  summary: CalendarSyncSummary;
}) {
  const { userId, localCalendarId, remoteCalendarId, gEvent, summary } = params;
  if (!gEvent.id) return;

  const mapping = await prisma.googleCalendarMapping.findUnique({
    where: {
      externalCalendarId_externalEventId: {
        externalCalendarId: remoteCalendarId,
        externalEventId: gEvent.id,
      },
    },
    include: { event: true },
  });

  if (gEvent.status === "cancelled") {
    if (mapping?.eventId) {
      await prisma.calendarEvent.delete({ where: { id: mapping.eventId } });
      await prisma.googleCalendarMapping.delete({ where: { id: mapping.id } });
      summary.deleted += 1;
    }
    return;
  }

  const startStr = gEvent.start?.dateTime || gEvent.start?.date;
  const endStr = gEvent.end?.dateTime || gEvent.end?.date;
  if (!startStr || !endStr) return;

  const isAllDay = Boolean(gEvent.start?.date && !gEvent.start?.dateTime);
  const startTime = new Date(startStr);
  const endTime = new Date(endStr);
  const recurrenceRule = gEvent.recurrence?.find((r) =>
    r.startsWith("RRULE:")
  );

  if (mapping?.event) {
    // Conflict detection: if WAQT event has pending local push & remote etag changed
    if (
      mapping.syncStatus === SyncStatus.PENDING_PUSH &&
      mapping.etag &&
      gEvent.etag &&
      mapping.etag !== gEvent.etag
    ) {
      await prisma.googleCalendarMapping.update({
        where: { id: mapping.id },
        data: {
          syncStatus: SyncStatus.CONFLICT,
          conflictPayload: {
            remoteTitle: gEvent.summary,
            remoteStart: startStr,
            remoteEnd: endStr,
            remoteLocation: gEvent.location,
            remoteEtag: gEvent.etag,
          } as Prisma.InputJsonValue,
        },
      });
      summary.conflicts += 1;
      return;
    }

    await prisma.calendarEvent.update({
      where: { id: mapping.event.id },
      data: {
        title: gEvent.summary || "Untitled Event",
        description: gEvent.description ?? null,
        startTime,
        endTime,
        isAllDay,
        location: gEvent.location ?? null,
        meetingLink: gEvent.hangoutLink ?? null,
        recurrenceRule: recurrenceRule ?? null,
        timezone: gEvent.start?.timeZone || mapping.event.timezone,
      },
    });
    await prisma.googleCalendarMapping.update({
      where: { id: mapping.id },
      data: {
        etag: gEvent.etag ?? null,
        syncStatus: SyncStatus.SYNCED,
        lastSyncedAt: new Date(),
      },
    });
    summary.updated += 1;
    return;
  }

  const created = await prisma.calendarEvent.create({
    data: {
      userId,
      calendarId: localCalendarId,
      title: gEvent.summary || "Untitled Event",
      description: gEvent.description ?? null,
      startTime,
      endTime,
      isAllDay,
      location: gEvent.location ?? null,
      meetingLink: gEvent.hangoutLink ?? null,
      recurrenceRule: recurrenceRule ?? null,
      timezone: gEvent.start?.timeZone || "Asia/Karachi",
      source: EventSource.GOOGLE,
    },
  });

  await prisma.googleCalendarMapping.create({
    data: {
      calendarId: localCalendarId,
      eventId: created.id,
      externalCalendarId: remoteCalendarId,
      externalEventId: gEvent.id,
      etag: gEvent.etag ?? null,
      syncStatus: SyncStatus.SYNCED,
      lastSyncedAt: new Date(),
    },
  });
  summary.imported += 1;
}

async function pushPendingEventsToGoogle(params: {
  api: calendar_v3.Calendar;
  userId: string;
  localCalendarId: string;
  remoteCalendarId: string;
  summary: CalendarSyncSummary;
}) {
  const { api, userId, localCalendarId, remoteCalendarId, summary } = params;

  const pendingMappings = await prisma.googleCalendarMapping.findMany({
    where: {
      calendarId: localCalendarId,
      syncStatus: SyncStatus.PENDING_PUSH,
    },
    include: { event: true },
  });

  for (const mapping of pendingMappings) {
    if (!mapping.event || !mapping.externalEventId) continue;
    const ev = mapping.event;
    const updated = await api.events.patch({
      calendarId: remoteCalendarId,
      eventId: mapping.externalEventId,
      requestBody: {
        summary: ev.title,
        description: ev.description ?? undefined,
        location: ev.location ?? undefined,
        start: ev.isAllDay
          ? { date: ev.startTime.toISOString().slice(0, 10) }
          : { dateTime: ev.startTime.toISOString(), timeZone: ev.timezone },
        end: ev.isAllDay
          ? { date: ev.endTime.toISOString().slice(0, 10) }
          : { dateTime: ev.endTime.toISOString(), timeZone: ev.timezone },
      },
    });
    await prisma.googleCalendarMapping.update({
      where: { id: mapping.id },
      data: {
        etag: updated.data.etag ?? mapping.etag,
        syncStatus: SyncStatus.SYNCED,
        lastSyncedAt: new Date(),
      },
    });
    summary.pushed += 1;
  }

  // Push brand-new local events created in a Google-synced calendar
  const unmappedLocalEvents = await prisma.calendarEvent.findMany({
    where: {
      userId,
      calendarId: localCalendarId,
      googleMappings: { none: {} },
    },
  });

  for (const ev of unmappedLocalEvents) {
    const inserted = await api.events.insert({
      calendarId: remoteCalendarId,
      requestBody: {
        summary: ev.title,
        description: ev.description ?? undefined,
        location: ev.location ?? undefined,
        start: ev.isAllDay
          ? { date: ev.startTime.toISOString().slice(0, 10) }
          : { dateTime: ev.startTime.toISOString(), timeZone: ev.timezone },
        end: ev.isAllDay
          ? { date: ev.endTime.toISOString().slice(0, 10) }
          : { dateTime: ev.endTime.toISOString(), timeZone: ev.timezone },
        recurrence: ev.recurrenceRule ? [ev.recurrenceRule] : undefined,
      },
    });
    if (inserted.data.id) {
      await prisma.googleCalendarMapping.create({
        data: {
          calendarId: localCalendarId,
          eventId: ev.id,
          externalCalendarId: remoteCalendarId,
          externalEventId: inserted.data.id,
          etag: inserted.data.etag ?? null,
          syncStatus: SyncStatus.SYNCED,
          lastSyncedAt: new Date(),
        },
      });
      summary.pushed += 1;
    }
  }
}
