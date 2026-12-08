import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { IntegrationProvider, IntegrationStatus } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";

export const GOOGLE_REQUIRED_SCOPES = [
  "openid",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
  "https://www.googleapis.com/auth/classroom.announcements.readonly",
  "https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly",
];

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

export function createOAuthClient(redirectUriOverride?: string): OAuth2Client {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ||
    redirectUriOverride ||
    `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/integrations/google/callback`;

  if (!clientId || !clientSecret) {
    throw new Error(
      "Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured"
    );
  }
  return new OAuth2Client(clientId, clientSecret, redirectUri);
}

export function generateGoogleAuthUrl(
  userId: string,
  origin?: string
): {
  url: string;
  state: string;
} {
  const client = createOAuthClient(
    origin ? `${origin}/api/integrations/google/callback` : undefined
  );
  const nonce = crypto.randomBytes(16).toString("hex");
  const statePayload = JSON.stringify({ userId, nonce, ts: Date.now() });
  const state = Buffer.from(encryptSecret(statePayload)).toString("base64url");

  const url = client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_REQUIRED_SCOPES,
    state,
    include_granted_scopes: true,
  });

  return { url, state };
}

export function verifyGoogleOAuthState(stateParam: string): {
  userId: string;
  ts: number;
} {
  const encrypted = Buffer.from(stateParam, "base64url").toString("utf8");
  const parsed = JSON.parse(decryptSecret(encrypted)) as {
    userId: string;
    ts: number;
  };
  if (Date.now() - parsed.ts > 15 * 60 * 1000) {
    throw new Error("OAuth state expired");
  }
  return parsed;
}

export async function getAuthorizedGoogleClient(userId: string): Promise<{
  client: OAuth2Client;
  integrationId: string;
}> {
  const integration = await prisma.integration.findUnique({
    where: {
      userId_provider: { userId, provider: IntegrationProvider.GOOGLE },
    },
  });

  if (
    !integration ||
    integration.status !== IntegrationStatus.CONNECTED
  ) {
    throw new Error("Google account is not connected");
  }

  const client = createOAuthClient();
  const accessToken = decryptSecret(integration.encryptedAccessToken);
  const refreshToken = integration.encryptedRefreshToken
    ? decryptSecret(integration.encryptedRefreshToken)
    : undefined;

  client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
    expiry_date: integration.tokenExpiresAt?.getTime(),
  });

  const isExpiring =
    integration.tokenExpiresAt &&
    integration.tokenExpiresAt.getTime() < Date.now() + 60_000;

  if (isExpiring && refreshToken) {
    const { credentials } = await client.refreshAccessToken();
    await prisma.integration.update({
      where: { id: integration.id },
      data: {
        encryptedAccessToken: credentials.access_token
          ? encryptSecret(credentials.access_token)
          : integration.encryptedAccessToken,
        encryptedRefreshToken: credentials.refresh_token
          ? encryptSecret(credentials.refresh_token)
          : integration.encryptedRefreshToken,
        tokenExpiresAt: credentials.expiry_date
          ? new Date(credentials.expiry_date)
          : integration.tokenExpiresAt,
      },
    });
  }

  return { client, integrationId: integration.id };
}

export async function revokeGoogleIntegration(userId: string) {
  const integration = await prisma.integration.findUnique({
    where: {
      userId_provider: { userId, provider: IntegrationProvider.GOOGLE },
    },
  });
  if (!integration) return;

  try {
    if (isGoogleOAuthConfigured()) {
      const client = createOAuthClient();
      const token = decryptSecret(integration.encryptedAccessToken);
      await client.revokeToken(token);
    }
  } catch {
    // Token may already be expired/revoked remotely; proceed with local cleanup
  }

  await prisma.integration.update({
    where: { id: integration.id },
    data: {
      status: IntegrationStatus.REVOKED,
      encryptedAccessToken: "",
      encryptedRefreshToken: null,
      tokenExpiresAt: null,
    },
  });
}
