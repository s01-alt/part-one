/** Audit log and in-app notifications (v1 sends no email except sign-in codes, D-006). */
import { db } from "@/lib/db/client";
import { newId } from "@/lib/ids";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

export async function audit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  data?: Prisma.InputJsonValue,
  tx: Tx = db(),
) {
  await tx.auditLog.create({ data: { id: newId("aud"), actorId, action, targetType, targetId, data } });
}

export async function notify(
  userId: string | null | undefined,
  n: { type: string; title: string; body: string; href?: string | null },
  tx: Tx = db(),
) {
  if (!userId) return;
  await tx.notification.create({ data: { id: newId("ntf"), userId, href: n.href ?? null, type: n.type, title: n.title, body: n.body } });
}

/** Notifies the login that runs a brand (one login per brand, D-030). */
export async function notifyBrand(brandId: string, n: Parameters<typeof notify>[1], tx: Tx = db()) {
  const owner = await tx.user.findUnique({ where: { sellerBrandId: brandId }, select: { id: true } });
  await notify(owner?.id, n, tx);
}

/** Notifies every founder admin (e.g. a refund is due). */
export async function notifyFounders(n: Parameters<typeof notify>[1], tx: Tx = db()) {
  const founders = await tx.user.findMany({ where: { adminRole: "founder" }, select: { id: true } });
  for (const f of founders) await notify(f.id, n, tx);
}
