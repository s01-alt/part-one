/** Prefixed random IDs (usr_, brd_, prd_ …) and URL slugs. Server-only. */
import { randomBytes } from "node:crypto";

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString("base64url")}`;
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item"
  );
}

/** A slug not yet used, found with `exists` (adds -2, -3 … or a short random tail). */
export async function uniqueSlug(base: string, exists: (slug: string) => Promise<boolean>): Promise<string> {
  const root = slugify(base);
  if (!(await exists(root))) return root;
  for (let i = 2; i < 6; i++) if (!(await exists(`${root}-${i}`))) return `${root}-${i}`;
  return `${root}-${randomBytes(3).toString("hex")}`;
}
