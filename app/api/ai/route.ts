import { NextResponse } from "next/server";
import {
  AIActionCategory,
  AIActionStatus,
  AIPermissionLevel,
  AIProvider,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/database/prisma";
import { handleApiError, requireSessionUser } from "@/lib/auth/session";
import { processAIChatTurn } from "@/lib/ai/agent";
import { parseNaturalLanguageCapture } from "@/lib/ai/nl-parser";
import {
  approveAndExecuteAIAction,
  runAITool,
  undoAIAction,
} from "@/lib/ai/tools";
import { encryptSecret, maskSecret, decryptSecret } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function GET(req: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(req.url);
    const conversationId = searchParams.get("conversationId");

    const [conversations, actions, permissions, providers, activeMessages] =
      await Promise.all([
        prisma.aIConversation.findMany({
          where: { userId: user.id },
          orderBy: { updatedAt: "desc" },
          take: 20,
        }),
        prisma.aIAction.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: 40,
        }),
        prisma.aIPermission.findMany({
          where: { userId: user.id },
          orderBy: { category: "asc" },
        }),
        prisma.aIProviderConfig.findMany({
          where: { userId: user.id },
          orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        }),
        conversationId
          ? prisma.aIMessage.findMany({
              where: {
                conversationId,
                conversation: { userId: user.id },
              },
              orderBy: { createdAt: "asc" },
            })
          : Promise.resolve([]),
      ]);

    const maskedProviders = providers.map((p) => ({
      id: p.id,
      provider: p.provider,
      label: p.label,
      model: p.model,
      baseUrl: p.baseUrl,
      isDefault: p.isDefault,
      maskedKey: p.encryptedApiKey
        ? maskSecret(decryptSecret(p.encryptedApiKey))
        : null,
    }));

    return NextResponse.json({
      conversations,
      activeMessages,
      actions,
      permissions,
      providers: maskedProviders,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const limit = checkRateLimit(`ai:${user.id}`, 40, 60_000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "AI rate limit exceeded" }, { status: 429 });
    }

    const body = await req.json();
    const schema = z.discriminatedUnion("action", [
      z.object({
        action: z.literal("chat"),
        message: z.string().trim().min(1).max(4000),
        conversationId: z.string().uuid().optional(),
        contextModule: z.string().optional(),
      }),
      z.object({
        action: z.literal("parse_nl"),
        input: z.string().trim().min(1).max(1000),
      }),
      z.object({
        action: z.literal("commit_nl"),
        toolName: z.string().min(1),
        payload: z.record(z.string(), z.unknown()),
        forceApprove: z.boolean().default(true),
      }),
      z.object({
        action: z.literal("approve_action"),
        actionId: z.string().uuid(),
      }),
      z.object({
        action: z.literal("reject_action"),
        actionId: z.string().uuid(),
      }),
      z.object({
        action: z.literal("undo_action"),
        actionId: z.string().uuid(),
      }),
      z.object({
        action: z.literal("set_permission"),
        category: z.nativeEnum(AIActionCategory),
        level: z.nativeEnum(AIPermissionLevel),
      }),
      z.object({
        action: z.literal("save_provider"),
        provider: z.nativeEnum(AIProvider),
        label: z.string().trim().min(1).max(80),
        model: z.string().trim().min(1).max(120),
        apiKey: z.string().optional(),
        baseUrl: z.string().optional(),
        isDefault: z.boolean().default(true),
      }),
      z.object({
        action: z.literal("delete_provider"),
        id: z.string().uuid(),
      }),
    ]);

    const parsed = schema.parse(body);

    switch (parsed.action) {
      case "chat": {
        const result = await processAIChatTurn({
          userId: user.id,
          conversationId: parsed.conversationId,
          message: parsed.message,
          contextModule: parsed.contextModule,
        });
        return NextResponse.json(result);
      }

      case "parse_nl": {
        const preview = parseNaturalLanguageCapture(parsed.input);
        return NextResponse.json({ preview });
      }

      case "commit_nl": {
        const result = await runAITool({
          userId: user.id,
          toolName: parsed.toolName,
          args: parsed.payload,
          trigger: "QUICK_CAPTURE",
          forceApprove: parsed.forceApprove,
        });
        return NextResponse.json(result, { status: 201 });
      }

      case "approve_action": {
        const res = await approveAndExecuteAIAction(user.id, parsed.actionId);
        return NextResponse.json(res);
      }

      case "reject_action": {
        await prisma.aIAction.updateMany({
          where: {
            id: parsed.actionId,
            userId: user.id,
            status: AIActionStatus.PENDING,
          },
          data: { status: AIActionStatus.REJECTED },
        });
        return NextResponse.json({ rejected: true });
      }

      case "undo_action": {
        const undone = await undoAIAction(user.id, parsed.actionId);
        return NextResponse.json({ action: undone });
      }

      case "set_permission": {
        const perm = await prisma.aIPermission.upsert({
          where: {
            userId_category: { userId: user.id, category: parsed.category },
          },
          update: { level: parsed.level },
          create: {
            userId: user.id,
            category: parsed.category,
            level: parsed.level,
          },
        });
        return NextResponse.json({ permission: perm });
      }

      case "save_provider": {
        if (parsed.isDefault) {
          await prisma.aIProviderConfig.updateMany({
            where: { userId: user.id },
            data: { isDefault: false },
          });
        }
        const config = await prisma.aIProviderConfig.create({
          data: {
            userId: user.id,
            provider: parsed.provider,
            label: parsed.label,
            model: parsed.model,
            baseUrl: parsed.baseUrl || null,
            encryptedApiKey: parsed.apiKey
              ? encryptSecret(parsed.apiKey)
              : null,
            isDefault: parsed.isDefault,
          },
        });
        return NextResponse.json({ id: config.id }, { status: 201 });
      }

      case "delete_provider": {
        await prisma.aIProviderConfig.deleteMany({
          where: { id: parsed.id, userId: user.id },
        });
        return NextResponse.json({ deleted: true });
      }
    }
  } catch (error) {
    return handleApiError(error);
  }
}
