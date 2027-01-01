import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { LOCAL_UPLOAD_DIR } from "@/lib/server/storage";

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

/** Serves photos saved by the local storage driver (development only). */
export async function GET(_request: NextRequest, ctx: RouteContext<"/uploads/[...key]">) {
  await connection();
  const { key } = await ctx.params;
  const target = path.resolve(LOCAL_UPLOAD_DIR, ...key);
  if (!target.startsWith(LOCAL_UPLOAD_DIR + path.sep)) return new NextResponse("Not found", { status: 404 });
  const type = TYPES[path.extname(target).toLowerCase()];
  if (!type) return new NextResponse("Not found", { status: 404 });
  try {
    const bytes = await readFile(target);
    return new NextResponse(bytes, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
