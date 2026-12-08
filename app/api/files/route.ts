import { NextResponse } from "next/server";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { storeFile } from "@/lib/storage/files";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const attachments = await prisma.attachment.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ attachments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "file is required" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await storeFile({
      userId: user.id,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      buffer,
    });

    const category = formData.get("category")?.toString() || null;
    const chapterId = formData.get("chapterId")?.toString() || null;
    const noteId = formData.get("noteId")?.toString() || null;
    const taskId = formData.get("taskId")?.toString() || null;
    const projectId = formData.get("projectId")?.toString() || null;
    const transactionId = formData.get("transactionId")?.toString() || null;
    const calendarEventId = formData.get("calendarEventId")?.toString() || null;

    const attachment = await prisma.attachment.create({
      data: {
        userId: user.id,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: buffer.length,
        storageKey: stored.storageKey,
        storageProvider: stored.storageProvider,
        category,
        chapterId,
        noteId,
        taskId,
        projectId,
        transactionId,
        calendarEventId,
      },
    });

    return NextResponse.json({ attachment }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unsupported file type")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return handleApiError(error);
  }
}
