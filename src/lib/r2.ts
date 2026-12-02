import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  AdminSettings,
  AdminSettingsSchema,
  DEFAULT_ADMIN_SETTINGS,
} from "./adminSettings";

const SETTINGS_KEY = "config/admin-settings.json";

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_BUCKET &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY
  );
}

export function getR2Client(): S3Client {
  if (!isR2Configured()) {
    throw new Error(
      "Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY."
    );
  }
  return new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

export async function getAdminSettings(): Promise<{
  settings: AdminSettings;
  persistedInR2: boolean;
}> {
  if (!isR2Configured()) {
    return { settings: DEFAULT_ADMIN_SETTINGS, persistedInR2: false };
  }
  try {
    const client = getR2Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: SETTINGS_KEY,
      })
    );
    const raw = await res.Body?.transformToString();
    if (!raw) {
      return { settings: DEFAULT_ADMIN_SETTINGS, persistedInR2: true };
    }
    const parsed = AdminSettingsSchema.parse(JSON.parse(raw));
    return { settings: parsed, persistedInR2: true };
  } catch {
    return { settings: DEFAULT_ADMIN_SETTINGS, persistedInR2: false };
  }
}

export async function saveAdminSettings(
  input: AdminSettings
): Promise<AdminSettings> {
  const validated = AdminSettingsSchema.parse({
    ...input,
    zeroExtraAccountMode: true,
    updatedAt: new Date().toISOString(),
  });
  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: SETTINGS_KEY,
      Body: JSON.stringify(validated, null, 2),
      ContentType: "application/json",
    })
  );
  return validated;
}

export async function putJsonToR2(key: string, data: unknown): Promise<void> {
  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
      Body: JSON.stringify(data, null, 2),
      ContentType: "application/json",
    })
  );
}

export async function putBufferToR2(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<void> {
  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );
}

export async function getJsonFromR2<T>(key: string): Promise<T | null> {
  if (!isR2Configured()) return null;
  try {
    const client = getR2Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: key,
      })
    );
    const text = await res.Body?.transformToString();
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

export async function objectExistsInR2(key: string): Promise<boolean> {
  if (!isR2Configured()) return false;
  try {
    const client = getR2Client();
    await client.send(
      new HeadObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: key,
      })
    );
    return true;
  } catch {
    return false;
  }
}

export async function createPresignedPutUrl(
  key: string,
  contentType: string
): Promise<string> {
  const client = getR2Client();
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn: 900 }
  );
}

export async function createPresignedGetUrl(key: string): Promise<string> {
  if (process.env.R2_PUBLIC_URL) {
    return `${process.env.R2_PUBLIC_URL.replace(/\/$/, "")}/${key}`;
  }
  const client = getR2Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
    }),
    { expiresIn: 3600 }
  );
}
