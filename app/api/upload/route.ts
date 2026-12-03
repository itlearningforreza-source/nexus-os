import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/client-ip";
import { getDb } from "@/lib/db";
import {
  deleteStoredFile,
  readLocalFile,
  saveUploadedFile,
  signedDownloadUrl,
  storageProvider,
} from "@/lib/storage";

export async function POST(req: Request) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(user.role, "files.file.create")) {
    return NextResponse.json({ error: "Forbidden", permission: "files.file.create" }, { status: 403 });
  }
  const limited = await rateLimit(`${clientIp(req)}:${user.id}`, {
    limit: 20,
    windowMs: 60_000,
    key: "upload",
    fail: "closed",
  });
  if (!limited.allowed) return NextResponse.json({ error: "Too many uploads" }, { status: 429 });

  const contentType = req.headers.get("content-type") || "";
  let name = req.headers.get("x-filename") || "upload.bin";
  let type = contentType.split(";")[0].trim() || "application/octet-stream";
  let bytes: Buffer;
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });
      name = file.name;
      type = file.type || type;
      bytes = Buffer.from(await file.arrayBuffer());
    } else {
      bytes = Buffer.from(await req.arrayBuffer());
    }
  } catch {
    return NextResponse.json({ error: "Upload failed" }, { status: 400 });
  }

  const saved = await saveUploadedFile({
    organizationId: user.organization_id,
    userId: user.id,
    name,
    type,
    bytes,
  });
  if ("error" in saved) return NextResponse.json({ error: saved.error }, { status: saved.status });
  const url = await signedDownloadUrl(saved.key, user.organization_id);
  return NextResponse.json({
    id: saved.id,
    name: saved.name,
    size: saved.size,
    mimeType: saved.mimeType,
    url,
    storage: storageProvider(),
  });
}

export async function GET(req: Request) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(user.role, "files.file.read")) {
    return NextResponse.json({ error: "Forbidden", permission: "files.file.read" }, { status: 403 });
  }
  const url = new URL(req.url);
  const fileId = url.searchParams.get("id");
  const action = url.searchParams.get("action");
  const db = getDb();

  if (!fileId) {
    const limit = Math.min(parseInt(url.searchParams.get("limit") || "50", 10) || 50, 200);
    const offset = parseInt(url.searchParams.get("offset") || "0", 10) || 0;
    const files = db.prepare(
      "SELECT id, name, size, mime_type, folder, created_at FROM files WHERE organization_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?"
    ).all(user.organization_id, limit, offset);
    const total = db.prepare("SELECT COUNT(*) AS count FROM files WHERE organization_id = ?").get(user.organization_id) as { count: number };
    return NextResponse.json({ files, total: total.count, limit, offset });
  }

  const file = db.prepare("SELECT * FROM files WHERE id = ? AND organization_id = ?").get(fileId, user.organization_id) as {
    id: string;
    name: string;
    key: string;
    mime_type: string;
    size: number;
  } | undefined;
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (action === "download") {
    if (storageProvider() === "s3") {
      const signed = await signedDownloadUrl(file.key, user.organization_id);
      if (!signed) return NextResponse.json({ error: "Download unavailable" }, { status: 502 });
      return NextResponse.redirect(signed);
    }
    const body = readLocalFile(file.key, user.organization_id);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": file.mime_type || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${file.name.replace(/"/g, "")}"`,
      },
    });
  }

  return NextResponse.json({
    file,
    url: await signedDownloadUrl(file.key, user.organization_id),
    storage: storageProvider(),
  });
}

export async function DELETE(req: Request) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(user.role, "files.file.delete")) {
    return NextResponse.json({ error: "Forbidden", permission: "files.file.delete" }, { status: 403 });
  }
  const fileId = new URL(req.url).searchParams.get("id");
  if (!fileId) return NextResponse.json({ error: "File ID required" }, { status: 400 });
  const db = getDb();
  const file = db.prepare("SELECT key FROM files WHERE id = ? AND organization_id = ?").get(fileId, user.organization_id) as { key: string } | undefined;
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await deleteStoredFile(file.key, user.organization_id);
  db.prepare("DELETE FROM files WHERE id = ? AND organization_id = ?").run(fileId, user.organization_id);
  return NextResponse.json({ ok: true });
}
