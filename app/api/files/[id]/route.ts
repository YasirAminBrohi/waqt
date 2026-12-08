import { NextResponse } from "next/server";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { deleteStoredFile, readStoredFile } from "@/lib/storage/files";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const attachment = await prisma.attachment.findFirst({
      where: { id, userId: user.id },
    });
    if (!attachment) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }

    const { buffer } = await readStoredFile({
      storageKey: attachment.storageKey,
      storageProvider: attachment.storageProvider,
    });

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Disposition": `inline; filename="${encodeURIComponent(
          attachment.fileName
        )}"`,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const attachment = await prisma.attachment.findFirst({
      where: { id, userId: user.id },
    });
    if (!attachment) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }

    await deleteStoredFile({
      storageKey: attachment.storageKey,
      storageProvider: attachment.storageProvider,
    });
    await prisma.attachment.delete({ where: { id: attachment.id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
