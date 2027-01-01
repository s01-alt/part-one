import { PageHeader } from "@/components/app/page-parts";
import { ProductEditor } from "@/components/seller/product-editor";
import { requireSeller } from "@/lib/auth/session";
import { getSettings } from "@/lib/server/settings";
import { getMyBrand } from "@/lib/data/account";

export const metadata = { title: "New product" };

export default async function NewProductPage() {
  const user = await requireSeller();
  const [brand, settings] = await Promise.all([getMyBrand(user), getSettings()]);
  return (
    <>
      <PageHeader title="New product" description="Add details, up to 5 images, and stock for each size and colour." />
      <ProductEditor defaultDeliveryCost={brand?.defaultDeliveryCost ?? 0} commissionRate={settings.defaultCommissionRate} />
    </>
  );
}
