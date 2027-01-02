/**
 * Photo storage behind one function, so the provider can change (D-001).
 *
 *  - STORAGE_DRIVER=local (default in development): files go to ./.uploads and
 *    are served by app/uploads/[...key]/route.ts. Not for production: hosts
 *    like Vercel have no persistent disk.
 *  - STORAGE_DRIVER=supabase: Supabase Storage's own upload API, using the
 *    project's secret key (SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_BUCKET).
 *    The bucket is public for reading; only the server can upload.
 *  - STORAGE_DRIVER=s3: any S3-compatible bucket (AWS S3, Cloudflare R2,
 *    Supabase Storage S3, Backblaze B2). Signed with AWS Signature V4 using
 *    Node crypto only.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const LOCAL_UPLOAD_DIR = path.join(process.cwd(), ".uploads");

export class UploadError extends Error {}

/** Checks the file by size, declared type and magic bytes (a renamed .exe is rejected). */
function sniff(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

/** Saves one photo and returns its public URL. `folder` is e.g. "products/brd_x". */
export async function savePhoto(file: File, folder: string): Promise<string> {
  if (!file || file.size === 0) throw new UploadError("Choose a photo to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("Photos must be 5 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type) throw new UploadError("Photos must be JPEG, PNG or WebP.");
  const key = `${folder.replace(/[^a-zA-Z0-9/_-]/g, "")}/${Date.now()}-${randomBytes(6).toString("hex")}.${TYPES[type]}`;

  const driver = process.env.STORAGE_DRIVER ?? "local";
  if (driver === "supabase" || driver === "s3") {
    try {
      return driver === "supabase" ? await putSupabase(key, bytes, type) : await putS3(key, bytes, type);
    } catch (err) {
      // A missing key or a storage outage: show a message instead of crashing the page.
      console.error("[storage] photo upload failed:", err);
      throw new UploadError("We couldn't upload your photo right now. Try again in a few minutes.");
    }
  }

  const target = path.join(LOCAL_UPLOAD_DIR, key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return `/uploads/${key}`;
}

async function putSupabase(key: string, body: Uint8Array, contentType: string): Promise<string> {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const secret = process.env.SUPABASE_SECRET_KEY;
  const bucket = process.env.SUPABASE_BUCKET || "photos";
  if (!base || !secret) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set");
  const headers: Record<string, string> = { apikey: secret, "Content-Type": contentType, "x-upsert": "false", "cache-control": "31536000" };
  // Older service_role keys are JWTs and also go in Authorization; new sb_secret_ keys use apikey only.
  if (secret.startsWith("eyJ")) headers.Authorization = `Bearer ${secret}`;
  const path = key.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`${base}/storage/v1/object/${bucket}/${path}`, { method: "POST", headers, body: Buffer.from(body) });
  if (!res.ok) throw new Error(`Photo upload failed (${res.status}): ${await res.text()}`);
  return `${base}/storage/v1/object/public/${bucket}/${path}`;
}

interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl: string;
}

function s3Config(): S3Config {
  const c = {
    endpoint: process.env.S3_ENDPOINT, // e.g. https://<account>.r2.cloudflarestorage.com
    region: process.env.S3_REGION || "auto",
    bucket: process.env.S3_BUCKET,
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
    publicUrl: process.env.S3_PUBLIC_URL, // e.g. https://photos.partone.ng
  };
  if (!c.endpoint || !c.bucket || !c.accessKeyId || !c.secretAccessKey || !c.publicUrl) {
    throw new Error("S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and S3_PUBLIC_URL must be set");
  }
  return c as S3Config;
}

const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) => createHmac("sha256", key).update(data).digest();

async function putS3(key: string, body: Uint8Array, contentType: string): Promise<string> {
  const c = s3Config();
  const url = new URL(`${c.endpoint.replace(/\/$/, "")}/${c.bucket}/${key}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256(body);
  const headers: Record<string, string> = {
    host: url.host,
    "content-type": contentType,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  const signedHeaders = Object.keys(headers).sort().join(";");
  const canonical = [
    "PUT",
    url.pathname.split("/").map(encodeURIComponent).join("/"),
    "",
    Object.keys(headers).sort().map((h) => `${h}:${headers[h]}\n`).join(""),
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = `${day}/${c.region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${c.secretAccessKey}`, day), c.region), "s3"), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(toSign).digest("hex");
  const res = await fetch(url, {
    method: "PUT",
    headers: { ...headers, Authorization: `AWS4-HMAC-SHA256 Credential=${c.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}` },
    body: Buffer.from(body),
  });
  if (!res.ok) throw new Error(`Photo upload failed (${res.status}): ${await res.text()}`);
  return `${c.publicUrl.replace(/\/$/, "")}/${key}`;
}
