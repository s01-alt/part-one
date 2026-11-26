import type { Metadata } from "next";
import { PageHero } from "@/components/site/page-hero";
import { WaitlistForm } from "@/components/waitlist/waitlist-form";

export const metadata: Metadata = {
  title: "Join the waitlist",
  description: "Get early access to Part One — the home of Nigerian streetwear.",
};

export default function WaitlistPage() {
  return (
    <>
      <PageHero
        title="Get in early"
        description="Part One opens in Lagos first, in phases. Join the list and we'll invite you as doors open."
      />
      <section className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <div className="rounded-sm bg-card p-6 shadow-sm ring-1 ring-black/5 sm:p-8">
          <WaitlistForm />
        </div>
      </section>
    </>
  );
}
