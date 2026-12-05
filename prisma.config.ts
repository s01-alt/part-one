import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env itself; use Node's built-in loader (no dotenv dependency).
try {
  process.loadEnvFile(".env");
} catch {
  // No .env file — rely on the real environment.
}

/**
 * Prisma CLI config (migrations, generate). Migrations use the direct
 * (non-pooled) connection; the app connects through DATABASE_URL in
 * src/lib/db/client.ts.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  ...(process.env.DIRECT_URL ? { datasource: { url: process.env.DIRECT_URL } } : {}),
});
