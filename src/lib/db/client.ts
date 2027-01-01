/**
 * Postgres access through Prisma (D-053). Server-only.
 * One client per server process; reused across hot reloads in development.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { pgConnectionOptions } from "@/lib/db/connection";

const globalForDb = globalThis as unknown as { db?: PrismaClient };

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set (see .env.example)");
  return new PrismaClient({ adapter: new PrismaPg(pgConnectionOptions(connectionString)) });
}

/** Lazily created so pages that never touch the database build without DATABASE_URL. */
export function db(): PrismaClient {
  globalForDb.db ??= createClient();
  return globalForDb.db;
}
