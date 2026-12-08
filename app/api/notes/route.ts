import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";

const createNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().default(""),
  blocks: z.array(z.record(z.string(), z.unknown())).optional(),
  folderId: z.string().uuid().nullable().optional(),
  folderName: z.string().trim().min(1).optional(),
  tags: z.array(z.string()).default([]),
  isPinned: z.boolean().default(false),
  isFavorite: z.boolean().default(false),
  linkedType: z.string().nullable().optional(),
  linkedId: z.string().uuid().nullable().optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();
    const folderId = searchParams.get("folderId");

    const [folders, notes] = await Promise.all([
      prisma.noteFolder.findMany({
        where: { userId: user.id },
        orderBy: { name: "asc" },
      }),
      prisma.note.findMany({
        where: {
          userId: user.id,
          ...(folderId ? { folderId } : {}),
          ...(q
            ? {
                OR: [
                  { title: { contains: q, mode: "insensitive" } },
                  { content: { contains: q, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          folder: { select: { id: true, name: true } },
          attachments: true,
        },
        orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      }),
    ]);

    return NextResponse.json({ folders, notes });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = await req.json();

    if (body?.kind === "folder") {
      const folder = await prisma.noteFolder.create({
        data: {
          userId: user.id,
          name: z.string().trim().min(1).max(80).parse(body.name),
        },
      });
      return NextResponse.json({ folder }, { status: 201 });
    }

    const parsed = createNoteSchema.parse(body);

    const note = await prisma.note.create({
      data: {
        userId: user.id,
        title: parsed.title,
        content: parsed.content,
        blocks: parsed.blocks
          ? (parsed.blocks as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        folderId: parsed.folderId ?? null,
        tags: parsed.tags,
        isPinned: parsed.isPinned,
        isFavorite: parsed.isFavorite,
        linkedType: parsed.linkedType ?? null,
        linkedId: parsed.linkedId ?? null,
      },
      include: { folder: true, attachments: true },
    });

    return NextResponse.json({ note }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
