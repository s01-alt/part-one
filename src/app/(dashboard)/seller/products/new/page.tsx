import { PageHeader } from "@/components/app/page-parts";
import { ProductEditor } from "@/components/seller/product-editor";
import { requireSeller } from "@/lib/auth/session";
import { getMyBrand } from "@/lib/data/account";

export const metadata = { title: "New product" };

export default async function NewProductPage() {
  const user = await requireSeller();
  const brand = await getMyBrand(user);
  return (
    <>
      <PageHeader title="New product" description="Add details, up to 5 images, and stock for each size and colour." />
      <ProductEditor defaultDeliveryCost={brand?.defaultDeliveryCost ?? 0} />
    </>
  );
}
