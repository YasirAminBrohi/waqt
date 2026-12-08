import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";

const createCalSchema = z.object({
  name: z.string().trim().min(1).max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#4F46E5"),
});

const patchCalSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(60).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  isVisible: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    const calendars = await prisma.calendar.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ calendars });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const parsed = createCalSchema.parse(body);

    const calendar = await prisma.calendar.create({
      data: {
        userId: user.id,
        name: parsed.name,
        color: parsed.color,
      },
    });
    return NextResponse.json({ calendar }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();
    const parsed = patchCalSchema.parse(body);

    const existing = await prisma.calendar.findFirst({
      where: { id: parsed.id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Calendar not found" }, { status: 404 });
    }

    const calendar = await prisma.calendar.update({
      where: { id: existing.id },
      data: {
        name: parsed.name ?? existing.name,
        color: parsed.color ?? existing.color,
        isVisible: parsed.isVisible ?? existing.isVisible,
      },
    });
    return NextResponse.json({ calendar });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const existing = await prisma.calendar.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing || existing.isDefault) {
      return NextResponse.json(
        { error: "Cannot delete default or non-existent calendar" },
        { status: 400 }
      );
    }

    await prisma.calendar.delete({ where: { id: existing.id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
