import { NextResponse } from "next/server";
import { MediaType, ReadingStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";

const postSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("book"),
    title: z.string().trim().min(1).max(200),
    author: z.string().optional(),
    mediaType: z.nativeEnum(MediaType).default(MediaType.BOOK),
    genre: z.string().optional(),
    readingList: z.string().optional(),
    url: z.string().optional(),
    status: z.nativeEnum(ReadingStatus).default(ReadingStatus.TO_READ),
    totalPages: z.number().int().positive().optional(),
    notes: z.string().optional(),
  }),
  z.object({
    kind: z.literal("session"),
    bookId: z.string().uuid(),
    durationMinutes: z.number().int().min(1).max(600),
    pagesRead: z.number().int().min(0).default(0),
    notes: z.string().optional(),
  }),
  z.object({
    kind: z.literal("highlight"),
    bookId: z.string().uuid(),
    content: z.string().trim().min(1),
    pageRef: z.string().optional(),
    note: z.string().optional(),
  }),
]);

export async function GET() {
  try {
    const user = await requireSessionUser();
    const books = await prisma.book.findMany({
      where: { userId: user.id },
      include: {
        sessions: { orderBy: { date: "desc" }, take: 10 },
        highlights: { orderBy: { createdAt: "desc" } },
      },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    });
    return NextResponse.json({ books });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const parsed = postSchema.parse(await req.json());

    if (parsed.kind === "book") {
      const book = await prisma.book.create({
        data: {
          userId: user.id,
          title: parsed.title,
          author: parsed.author,
          mediaType: parsed.mediaType,
          genre: parsed.genre,
          readingList: parsed.readingList,
          url: parsed.url,
          status: parsed.status,
          totalPages: parsed.totalPages,
          notes: parsed.notes,
        },
        include: { sessions: true, highlights: true },
      });
      return NextResponse.json({ book }, { status: 201 });
    }

    const book = await prisma.book.findFirst({
      where: { id: parsed.bookId, userId: user.id },
    });
    if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });

    if (parsed.kind === "session") {
      const session = await prisma.readingSession.create({
        data: {
          userId: user.id,
          bookId: book.id,
          durationMinutes: parsed.durationMinutes,
          pagesRead: parsed.pagesRead,
          notes: parsed.notes,
        },
      });
      const nextPage = Math.min(
        book.totalPages ?? Number.MAX_SAFE_INTEGER,
        book.currentPage + parsed.pagesRead
      );
      await prisma.book.update({
        where: { id: book.id },
        data: {
          currentPage: nextPage,
          status:
            book.totalPages && nextPage >= book.totalPages
              ? ReadingStatus.COMPLETED
              : ReadingStatus.READING,
        },
      });
      return NextResponse.json({ session }, { status: 201 });
    }

    const highlight = await prisma.highlight.create({
      data: {
        userId: user.id,
        bookId: book.id,
        content: parsed.content,
        pageRef: parsed.pageRef,
        note: parsed.note,
      },
    });
    return NextResponse.json({ highlight }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = z
      .object({
        id: z.string().uuid(),
        status: z.nativeEnum(ReadingStatus).optional(),
        currentPage: z.number().int().min(0).optional(),
        notes: z.string().optional(),
        rating: z.number().int().min(1).max(5).optional(),
      })
      .parse(await req.json());

    const existing = await prisma.book.findFirst({
      where: { id: body.id, userId: user.id },
    });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const book = await prisma.book.update({
      where: { id: existing.id },
      data: {
        status: body.status ?? existing.status,
        currentPage: body.currentPage ?? existing.currentPage,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        rating: body.rating ?? existing.rating,
      },
    });
    return NextResponse.json({ book });
  } catch (error) {
    return handleApiError(error);
  }
}
