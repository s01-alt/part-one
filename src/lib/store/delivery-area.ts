"use client";

/**
 * The shopper's chosen Lagos delivery area, remembered on this device.
 * Product pages use it to say whether a brand delivers there; checkout
 * starts from it, but the checkout address is what counts.
 */
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { LagosArea } from "@/lib/types";

interface DeliveryAreaState {
  area: LagosArea | null;
  setArea: (area: LagosArea | null) => void;
}

export const useDeliveryArea = create<DeliveryAreaState>()(
  persist(
    (set) => ({ area: null, setArea: (area) => set({ area }) }),
    { name: "partone-area-v1", storage: createJSONStorage(() => localStorage), skipHydration: true },
  ),
);

/** True once the saved area has loaded on the client. */
export function useDeliveryAreaHydrated(): boolean {
  return useSyncExternalStore(
    (cb) => useDeliveryArea.persist.onFinishHydration(cb),
    () => useDeliveryArea.persist.hasHydrated(),
    () => false,
  );
}
