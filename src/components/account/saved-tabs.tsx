"use client";

import { EmptyState } from "@/components/app/page-parts";
import { ProductGrid } from "@/components/product/product-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ProductWithBrand } from "@/lib/types";

/** Saved & liked lists, from the server. Only the owner sees them. */
export function SavedTabs({ saved: savedAll, liked: likedAll }: { saved: ProductWithBrand[]; liked: ProductWithBrand[] }) {
  return (
    <Tabs defaultValue="saved">
      <TabsList>
        <TabsTrigger value="saved">Saved ({savedAll.length})</TabsTrigger>
        <TabsTrigger value="liked">Liked ({likedAll.length})</TabsTrigger>
      </TabsList>
      <TabsContent value="saved" className="pt-6">
        {savedAll.length ? <ProductGrid products={savedAll} /> : <EmptyState title="Nothing saved yet" />}
      </TabsContent>
      <TabsContent value="liked" className="pt-6">
        {likedAll.length ? <ProductGrid products={likedAll} /> : <EmptyState title="No likes yet" />}
      </TabsContent>
    </Tabs>
  );
}
