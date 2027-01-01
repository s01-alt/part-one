import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHero } from "@/components/site/page-hero";
import { SellerApplicationForm } from "@/components/seller/application-form";
import { requireUser } from "@/lib/auth/session";
import { getMyApplication } from "@/lib/data/account";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Apply to sell" };

export default function ApplyPage() {
  return (
    <>
      <PageHero
        title="Apply to sell"
        description="Tell us about your brand. We review every application and reply with an in-app notification."
      />
      <div className="mx-auto max-w-3xl px-4 pb-12 sm:px-6">
        <Suspense fallback={<div className="mt-10 h-96 animate-pulse rounded-sm bg-muted" />}>
          <ApplyGate />
        </Suspense>
      </div>
    </>
  );
}

async function ApplyGate() {
  const user = await requireUser("/sell/apply");
  if (user.sellerBrandId) redirect("/seller");
  const app = await getMyApplication(user);
  return (
    <SellerApplicationForm
      contactName={user.name}
      email={user.email}
      application={app && { brandName: app.brandName, submittedAt: app.submittedAt, status: app.status, note: app.reviewNote }}
    />
  );
}
