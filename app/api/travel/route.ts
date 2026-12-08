import { NextResponse } from "next/server";
import { BookingType, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import {
  getUserPreferences,
  handleApiError,
  requireSessionUser,
} from "@/lib/auth/session";
import { toDecimal } from "@/lib/utils/money";
import { upsertTargetReminder } from "@/lib/notifications/service";

const postSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("trip"),
    name: z.string().trim().min(1).max(200),
    destination: z.string().trim().min(1).max(200),
    startDate: z.string(),
    endDate: z.string(),
    budget: z.number().nonnegative().optional(),
    notes: z.string().optional(),
    placesToVisit: z.array(z.object({ name: z.string(), visited: z.boolean().default(false) })).optional(),
  }),
  z.object({
    kind: z.literal("itinerary"),
    tripId: z.string().uuid(),
    dayNumber: z.number().int().min(1),
    date: z.string(),
    time: z.string().optional(),
    title: z.string().trim().min(1),
    location: z.string().optional(),
    notes: z.string().optional(),
  }),
  z.object({
    kind: z.literal("booking"),
    tripId: z.string().uuid(),
    type: z.nativeEnum(BookingType),
    title: z.string().trim().min(1),
    provider: z.string().optional(),
    referenceCode: z.string().optional(),
    startDate: z.string().optional(),
    cost: z.number().nonnegative().optional(),
  }),
  z.object({
    kind: z.literal("packing"),
    tripId: z.string().uuid(),
    name: z.string().trim().min(1),
    category: z.string().default("General"),
    quantity: z.number().int().min(1).default(1),
  }),
]);

export async function GET() {
  try {
    const user = await requireSessionUser();
    const trips = await prisma.trip.findMany({
      where: { userId: user.id },
      include: {
        itineraryItems: { orderBy: [{ dayNumber: "asc" }, { sortOrder: "asc" }] },
        bookings: true,
        packingItems: { orderBy: { category: "asc" } },
        transactions: { orderBy: { date: "desc" } },
      },
      orderBy: { startDate: "asc" },
    });
    return NextResponse.json({ trips });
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

    if (parsed.kind === "trip") {
      const trip = await prisma.trip.create({
        data: {
          userId: user.id,
          name: parsed.name,
          destination: parsed.destination,
          startDate: new Date(parsed.startDate),
          endDate: new Date(parsed.endDate),
          budget:
            parsed.budget !== undefined
              ? new Prisma.Decimal(toDecimal(parsed.budget).toFixed(2))
              : null,
          currency,
          notes: parsed.notes,
          placesToVisit: parsed.placesToVisit
            ? (parsed.placesToVisit as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
        include: {
          itineraryItems: true,
          bookings: true,
          packingItems: true,
          transactions: true,
        },
      });
      await upsertTargetReminder({
        userId: user.id,
        targetType: "TRIP",
        targetId: trip.id,
        title: `Trip departure: ${trip.name} (${trip.destination})`,
        dueAt: trip.startDate,
      });
      return NextResponse.json({ trip }, { status: 201 });
    }

    const trip = await prisma.trip.findFirst({
      where: { id: parsed.tripId, userId: user.id },
    });
    if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });

    if (parsed.kind === "itinerary") {
      const item = await prisma.itineraryItem.create({
        data: {
          tripId: trip.id,
          dayNumber: parsed.dayNumber,
          date: new Date(parsed.date),
          time: parsed.time,
          title: parsed.title,
          location: parsed.location,
          notes: parsed.notes,
        },
      });
      return NextResponse.json({ item }, { status: 201 });
    }

    if (parsed.kind === "booking") {
      const booking = await prisma.booking.create({
        data: {
          tripId: trip.id,
          type: parsed.type,
          title: parsed.title,
          provider: parsed.provider,
          referenceCode: parsed.referenceCode,
          startDate: parsed.startDate ? new Date(parsed.startDate) : null,
          cost:
            parsed.cost !== undefined
              ? new Prisma.Decimal(toDecimal(parsed.cost).toFixed(2))
              : null,
          currency,
        },
      });
      if (booking.startDate) {
        await upsertTargetReminder({
          userId: user.id,
          targetType: "BOOKING",
          targetId: booking.id,
          title: `Travel booking: ${booking.title}`,
          dueAt: booking.startDate,
        });
      }
      return NextResponse.json({ booking }, { status: 201 });
    }

    const packingItem = await prisma.packingItem.create({
      data: {
        tripId: trip.id,
        name: parsed.name,
        category: parsed.category,
        quantity: parsed.quantity,
      },
    });
    return NextResponse.json({ packingItem }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = z
      .object({
        kind: z.literal("toggle_packing"),
        packingItemId: z.string().uuid(),
      })
      .parse(await req.json());

    const item = await prisma.packingItem.findFirst({
      where: { id: body.packingItemId, trip: { userId: user.id } },
    });
    if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const updated = await prisma.packingItem.update({
      where: { id: item.id },
      data: { isPacked: !item.isPacked },
    });
    return NextResponse.json({ packingItem: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
