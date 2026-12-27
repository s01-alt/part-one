"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { confirmReceipt } from "@/lib/data/account";

/** Buyer confirms a delivered seller order arrived. Releases the brand's money (D-023). */
export async function confirmReceiptAction(formData: FormData) {
  const sellerOrderId = String(formData.get("sellerOrderId") ?? "");
  const orderId = String(formData.get("orderId") ?? "");
  const user = await requireUser(`/account/orders/${orderId}`);
  await confirmReceipt(user, sellerOrderId);
  revalidatePath(`/account/orders/${orderId}`);
}
