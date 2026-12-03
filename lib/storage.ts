import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getDb } from "./db";

const MAX_SIZE = 50 * 1024 * 1024;

const ALLOWED_TYPES: Record<string, string[]> = {
  "application/pdf": ["pdf"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/gif": ["gif"],
  "image/webp": ["webp"],
  "text/plain": ["txt"],
  "text/csv": ["csv"],
  "text/markdown": ["md"],
  "application/json": ["json"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ["pptx"],
  "application/msword": ["doc"],
  "application/vnd.ms-excel": ["xls"],
  "application/vnd.ms-powerpoint": ["ppt"],
};

export interface StoredFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  key: string;
}

export function storageProvider(): "s3" | "local" {
  return process.env.STORAGE_PROVIDER === "s3" ? "s3" : "local";
}

export function storageRoot(): string {
  return path.resolve(process.cwd(), process.env.STORAGE_LOCAL_DIR || path.join("data", "storage"));
}

export function sanitizeFileName(name: string): string {
  const base = (name || "file").split(/[/\\]/).pop() || "file";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 120);
  return cleaned || "file";
}

export function validateFile(file: { name: string; type: string; size: number }): { valid: boolean; error?: string } {
  if (!file || file.size <= 0) return { valid: false, error: "Empty file" };
  if (file.size > MAX_SIZE) return { valid: false, error: "File too large (max 50MB)" };
  const extensions = ALLOWED_TYPES[file.type];
  if (!extensions) return { valid: false, error: "File type not allowed" };
  const safeName = sanitizeFileName(file.name);
  const extension = safeName.includes(".") ? safeName.split(".").pop()!.toLowerCase() : "";
  if (!extensions.includes(extension)) return { valid: false, error: "File extension does not match its type" };
  return { valid: true };
}

export function generateStorageKey(organizationId: string, fileName: string, folder = "uploads"): string {
  const safe = sanitizeFileName(fileName);
  const extension = safe.includes(".") ? safe.split(".").pop() : "bin";
  return `${folder}/${organizationId}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
}

function assertTenantKey(organizationId: string, key: string) {
  const normalized = key.replace(/\\/g, "/");
  if (!normalized.startsWith(`uploads/${organizationId}/`) || normalized.includes("..")) {
    throw new Error("Storage key is outside the tenant prefix");
  }
}

function localPath(key: string): string {
  const root = storageRoot();
  const full = path.resolve(/*turbopackIgnore: true*/ root, key);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return full;
}

function s3(): S3Client {
  if (!process.env.S3_BUCKET || !process.env.S3_ACCESS_KEY || !process.env.S3_SECRET_KEY) {
    throw new Error("S3 storage is not configured");
  }
  return new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint: process.env.S3_ENDPOINT || undefined,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY,
      secretAccessKey: process.env.S3_SECRET_KEY,
    },
  });
}

export async function scanUpload(size: number, mimeType: string): Promise<{ clean: boolean; scanner: string; error?: string }> {
  if (!process.env.MALWARE_SCAN_URL) {
    if (process.env.REQUIRE_MALWARE_SCAN === "true") {
      return { clean: false, scanner: "unconfigured", error: "Malware scanning is required but not configured" };
    }
    return { clean: true, scanner: "not_configured" };
  }
  const response = await fetch(process.env.MALWARE_SCAN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ size, mimeType }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) return { clean: false, scanner: "remote", error: "Malware scanner rejected the upload" };
  const body = await response.json().catch(() => ({}));
  return { clean: body.clean !== false, scanner: "remote", error: body.clean === false ? "Malware detected" : undefined };
}

export async function uploadFile(input: { key: string; body: Buffer; contentType: string; organizationId: string }): Promise<void> {
  assertTenantKey(input.organizationId, input.key);
  if (storageProvider() === "s3") {
    await s3().send(new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: input.key,
      Body: input.body,
      ContentType: input.contentType,
    }));
    return;
  }
  const destination = localPath(input.key);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, input.body);
}

export async function deleteStoredFile(key: string, organizationId: string): Promise<void> {
  assertTenantKey(organizationId, key);
  if (storageProvider() === "s3") {
    await s3().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
    return;
  }
  const destination = localPath(key);
  if (fs.existsSync(destination)) fs.unlinkSync(destination);
}

export async function signedDownloadUrl(key: string, organizationId: string): Promise<string | null> {
  assertTenantKey(organizationId, key);
  if (storageProvider() !== "s3") return null;
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }), { expiresIn: 900 });
}

export function readLocalFile(key: string, organizationId: string): Buffer {
  assertTenantKey(organizationId, key);
  return fs.readFileSync(localPath(key));
}

/**
 * Legacy upload-route API — implemented as thin wrappers over the canonical storage API.
 */
export async function getPresignedDownloadUrl(key: string, organizationId: string): Promise<string | null> {
  return signedDownloadUrl(key, organizationId);
}

export async function getPresignedUploadUrl(
  key: string,
  contentType: string,
  organizationId: string
): Promise<string> {
  assertTenantKey(organizationId, key);
  if (storageProvider() !== "s3") {
    throw new Error("Signed upload URLs require the S3 storage provider");
  }
  return getSignedUrl(s3(), new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, ContentType: contentType }), { expiresIn: 900 });
}

export async function deleteFile(key: string, organizationId: string): Promise<void> {
  await deleteStoredFile(key, organizationId);
}

/**
 * Multipart upload handler used by POST /api/upload: validates, scans, uploads to
 * storage, and returns a persisted reference (url + key) for the caller's DB insert.
 */
export async function handleFileUpload(
  req: Request,
  ctx: { id: string; organization_id: string }
): Promise<
  | { error: string; status: number }
  | { name: string; size: number; mimeType: string; url: string; key: string }
> {
  // Reject oversized uploads before reading the body into memory.
  const declaredLength = req.headers.get("content-length");
  if (declaredLength && Number(declaredLength) > MAX_SIZE) {
    return { error: "File too large (max 50MB)", status: 413 };
  }
  const form = await req.formData();
  const file = form.get("file") as File | null;
  if (!file) return { error: "No file provided", status: 400 };

  const name = sanitizeFileName(file.name || "file");
  const mimeType = file.type || "application/octet-stream";
  const body = Buffer.from(await file.arrayBuffer());

  const validation = validateFile({ name, type: mimeType, size: body.length });
  if (!validation.valid) return { error: validation.error || "Invalid file", status: 400 };
  const scan = await scanUpload(body.length, mimeType);
  if (!scan.clean) return { error: scan.error || "Upload blocked", status: 422 };

  const key = generateStorageKey(ctx.organization_id, name);
  await uploadFile({ key, body, contentType: mimeType, organizationId: ctx.organization_id });
  const url = (await signedDownloadUrl(key, ctx.organization_id)) || key;
  return { name, size: body.length, mimeType, url, key };
}

export async function saveUploadedFile(input: {
  organizationId: string;
  userId: string;
  name: string;
  type: string;
  bytes: Buffer;
}): Promise<StoredFile | { error: string; status: number }> {
  const validation = validateFile({ name: input.name, type: input.type, size: input.bytes.length });
  if (!validation.valid) return { error: validation.error || "Invalid file", status: 400 };
  const scan = await scanUpload(input.bytes.length, input.type);
  if (!scan.clean) return { error: scan.error || "Upload blocked", status: 422 };

  const db = getDb();
  const quota = Number(process.env.STORAGE_QUOTA_BYTES || 1_073_741_824);
  const used = db.prepare("SELECT COALESCE(SUM(size), 0) AS total FROM files WHERE organization_id = ?").get(input.organizationId) as { total: number };
  if (used.total + input.bytes.length > quota) return { error: "Storage quota exceeded", status: 413 };

  const key = generateStorageKey(input.organizationId, input.name);
  await uploadFile({ key, body: input.bytes, contentType: input.type, organizationId: input.organizationId });
  const id = crypto.randomUUID();
  const safeName = sanitizeFileName(input.name);
  db.prepare(
    "INSERT INTO files (id, organization_id, name, key, size, mime_type, uploaded_by, folder, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'uploads', datetime('now'))"
  ).run(id, input.organizationId, safeName, key, input.bytes.length, input.type, input.userId);
  return { id, name: safeName, size: input.bytes.length, mimeType: input.type, key };
}
