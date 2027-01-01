/**
 * Connection options for node-postgres.
 *
 * node-postgres treats `sslmode=require` as full certificate verification, and
 * Supabase signs its database certificates with its own CA. So in production
 * set DATABASE_CA_CERT to Supabase's CA certificate (Dashboard → Database →
 * Settings → SSL configuration → Download certificate), pasted as one line with
 * \n for line breaks. The connection stays encrypted and verified.
 */
export function pgConnectionOptions(connectionString: string): { connectionString: string; ssl?: { ca: string; rejectUnauthorized: true } } {
  const url = new URL(connectionString);
  // `pgbouncer=true` is for Prisma's old query engine; node-postgres would send it to the server.
  url.searchParams.delete("pgbouncer");
  const ca = process.env.DATABASE_CA_CERT?.trim().replace(/\\n/g, "\n");
  if (!ca) return { connectionString: url.toString() };
  // The URL's sslmode would override our ssl settings, so drop it.
  url.searchParams.delete("sslmode");
  return { connectionString: url.toString(), ssl: { ca, rejectUnauthorized: true } };
}
