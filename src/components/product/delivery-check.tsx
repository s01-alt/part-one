"use client";

import { MapPin } from "lucide-react";
import { useDeliveryArea, useDeliveryAreaHydrated } from "@/lib/store/delivery-area";
import { LAGOS_AREAS, type LagosArea } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * "Deliver to" picker on the product page. Says whether this brand delivers to
 * the shopper's area. Checkout blocks orders the brand can't deliver (Lagos only at launch).
 */
export function DeliveryCheck({ brandName, deliveryAreas }: { brandName: string; deliveryAreas: LagosArea[] }) {
  const hydrated = useDeliveryAreaHydrated();
  const area = useDeliveryArea((s) => s.area);
  const setArea = useDeliveryArea((s) => s.setArea);
  const chosen = hydrated ? area : null;
  const delivers = chosen ? deliveryAreas.includes(chosen) : null;

  return (
    <div className="flex flex-col gap-2 rounded-sm bg-card p-3 text-sm shadow-sm ring-1 ring-black/5">
      <label htmlFor="delivery-area" className="flex items-center gap-2 font-medium">
        <MapPin className="size-4" aria-hidden /> Deliver to (Lagos)
      </label>
      <select
        id="delivery-area"
        value={chosen ?? ""}
        onChange={(e) => setArea((e.target.value || null) as LagosArea | null)}
        className="h-10 rounded-md border border-input bg-transparent px-3"
      >
        <option value="">Choose your area</option>
        {LAGOS_AREAS.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
      {delivers !== null && (
        <p role="status" className={cn(delivers ? "text-foreground" : "font-medium text-destructive")}>
          {delivers
            ? `${brandName} delivers to ${chosen}. Delivery is included in the price.`
            : `${brandName} doesn't deliver to ${chosen} yet, so you can't check out this item to that area.`}
        </p>
      )}
    </div>
  );
}
