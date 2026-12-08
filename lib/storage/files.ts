import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "text/markdown",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

function getCloudinaryConfig(): CloudinaryConfig | null {
  const folder = process.env.CLOUDINARY_UPLOAD_FOLDER || "waqt-attachments";

  if (
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  ) {
    return {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
      apiSecret: process.env.CLOUDINARY_API_SECRET,
      folder,
    };
  }

  const rawUrl = process.env.CLOUDINARY_URL;
  if (rawUrl?.startsWith("cloudinary://")) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.hostname && parsed.username && parsed.password) {
        return {
          cloudName: parsed.hostname,
          apiKey: decodeURIComponent(parsed.username),
          apiSecret: decodeURIComponent(parsed.password),
          folder,
        };
      }
    } catch {
      return null;
    }
  }

  return null;
}

function signCloudinaryParams(
  params: Record<string, string>,
  apiSecret: string
): string {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== "")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return crypto
    .createHash("sha1")
    .update(`${toSign}${apiSecret}`)
    .digest("hex");
}

function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );
}

function getR2Client(): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

function getLocalStorageRoot(): string {
  return path.join(process.cwd(), ".waqt-storage");
}

export function validateUploadFile(mimeType: string, sizeBytes: number) {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(`Unsupported file type: ${mimeType}`);
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_FILE_BYTES) {
    throw new Error(
      `File size must be between 1 byte and ${MAX_FILE_BYTES / (1024 * 1024)} MB`
    );
  }
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
}

export async function storeFile(params: {
  userId: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{
  storageKey: string;
  storageProvider: "CLOUDINARY" | "R2" | "LOCAL";
}> {
  validateUploadFile(params.mimeType, params.buffer.length);
  const safeName = sanitizeFileName(params.fileName);

  const cloudinary = getCloudinaryConfig();
  if (cloudinary) {
    const resourceType = params.mimeType.startsWith("image/") ? "image" : "raw";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const publicId = `${params.userId}/${crypto.randomUUID()}-${safeName}`;
    const signature = signCloudinaryParams(
      {
        folder: cloudinary.folder,
        public_id: publicId,
        timestamp,
      },
      cloudinary.apiSecret
    );

    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(params.buffer)], { type: params.mimeType }),
      safeName
    );
    form.append("api_key", cloudinary.apiKey);
    form.append("timestamp", timestamp);
    form.append("folder", cloudinary.folder);
    form.append("public_id", publicId);
    form.append("signature", signature);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(
        cloudinary.cloudName
      )}/${resourceType}/upload`,
      { method: "POST", body: form }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Cloudinary upload failed (${res.status}): ${errText}`);
    }

    const uploaded = (await res.json()) as {
      public_id: string;
      resource_type: string;
      secure_url: string;
    };

    return {
      storageKey: JSON.stringify({
        publicId: uploaded.public_id,
        resourceType: uploaded.resource_type || resourceType,
        secureUrl: uploaded.secure_url,
      }),
      storageProvider: "CLOUDINARY",
    };
  }

  const storageKey = `${params.userId}/${crypto.randomUUID()}-${safeName}`;

  if (isR2Configured()) {
    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: storageKey,
        Body: params.buffer,
        ContentType: params.mimeType,
      })
    );
    return { storageKey, storageProvider: "R2" };
  }

  const fullPath = path.join(getLocalStorageRoot(), storageKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer);
  return { storageKey, storageProvider: "LOCAL" };
}

export async function readStoredFile(params: {
  storageKey: string;
  storageProvider: string;
}): Promise<{ buffer: Buffer; signedUrl?: string }> {
  if (params.storageProvider === "CLOUDINARY") {
    const meta = JSON.parse(params.storageKey) as { secureUrl: string };
    const res = await fetch(meta.secureUrl);
    if (!res.ok) {
      throw new Error(`Cloudinary read failed (${res.status})`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    return { buffer, signedUrl: meta.secureUrl };
  }

  if (params.storageProvider === "R2" && isR2Configured()) {
    const client = getR2Client();
    const cmd = new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: params.storageKey,
    });
    const signedUrl = await getSignedUrl(client, cmd, { expiresIn: 300 });
    const res = await client.send(cmd);
    const bytes = await res.Body?.transformToByteArray();
    return { buffer: Buffer.from(bytes ?? []), signedUrl };
  }

  const normalized = path.normalize(params.storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.join(getLocalStorageRoot(), normalized);
  const buffer = await fs.readFile(fullPath);
  return { buffer };
}

export async function deleteStoredFile(params: {
  storageKey: string;
  storageProvider: string;
}): Promise<void> {
  if (params.storageProvider === "CLOUDINARY") {
    const cloudinary = getCloudinaryConfig();
    if (!cloudinary) return;
    const meta = JSON.parse(params.storageKey) as {
      publicId: string;
      resourceType?: string;
    };
    const resourceType = meta.resourceType || "image";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = signCloudinaryParams(
      { public_id: meta.publicId, timestamp },
      cloudinary.apiSecret
    );
    await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(
        cloudinary.cloudName
      )}/${resourceType}/destroy`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          public_id: meta.publicId,
          timestamp,
          api_key: cloudinary.apiKey,
          signature,
        }),
      }
    );
    return;
  }

  if (params.storageProvider === "R2" && isR2Configured()) {
    const client = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: params.storageKey,
      })
    );
    return;
  }

  const normalized = path.normalize(params.storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.join(getLocalStorageRoot(), normalized);
  await fs.rm(fullPath, { force: true });
}
