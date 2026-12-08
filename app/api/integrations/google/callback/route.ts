import { NextResponse } from "next/server";
import { IntegrationProvider, IntegrationStatus } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { encryptSecret } from "@/lib/security/crypto";
import {
  createOAuthClient,
  GOOGLE_REQUIRED_SCOPES,
  verifyGoogleOAuthState,
} from "@/lib/google/oauth";
import { recordAuditLog } from "@/lib/security/audit";

export async function GET(req: Request) {
  const reqUrl = new URL(req.url);
  const { searchParams } = reqUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || reqUrl.origin;

  if (error || !code || !state) {
    return NextResponse.redirect(
      `${appUrl}/settings?google=error&reason=${encodeURIComponent(error || "missing_code")}`
    );
  }

  try {
    const { userId } = verifyGoogleOAuthState(state);
    const client = createOAuthClient(
      `${reqUrl.origin}/api/integrations/google/callback`
    );
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    let externalEmail: string | null = null;
    if (tokens.access_token) {
      const userInfoRes = await fetch(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        { headers: { Authorization: `Bearer ${tokens.access_token}` } }
      );
      if (userInfoRes.ok) {
        const info = (await userInfoRes.json()) as { email?: string };
        externalEmail = info.email ?? null;
      }
    }

    await prisma.integration.upsert({
      where: {
        userId_provider: { userId, provider: IntegrationProvider.GOOGLE },
      },
      update: {
        status: IntegrationStatus.CONNECTED,
        externalAccountEmail: externalEmail,
        scopes: tokens.scope ? tokens.scope.split(" ") : GOOGLE_REQUIRED_SCOPES,
        encryptedAccessToken: tokens.access_token
          ? encryptSecret(tokens.access_token)
          : "",
        encryptedRefreshToken: tokens.refresh_token
          ? encryptSecret(tokens.refresh_token)
          : undefined,
        tokenExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      },
      create: {
        userId,
        provider: IntegrationProvider.GOOGLE,
        status: IntegrationStatus.CONNECTED,
        externalAccountEmail: externalEmail,
        scopes: tokens.scope ? tokens.scope.split(" ") : GOOGLE_REQUIRED_SCOPES,
        encryptedAccessToken: tokens.access_token
          ? encryptSecret(tokens.access_token)
          : "",
        encryptedRefreshToken: tokens.refresh_token
          ? encryptSecret(tokens.refresh_token)
          : null,
        tokenExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      },
    });

    await recordAuditLog({
      userId,
      action: "GOOGLE_INTEGRATION_CONNECTED",
      resourceType: "Integration",
      metadata: { externalEmail },
    });

    return NextResponse.redirect(`${appUrl}/settings?google=connected`);
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return NextResponse.redirect(`${appUrl}/settings?google=error`);
  }
}
