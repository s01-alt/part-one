import Link from "next/link";
import { Logo } from "@/components/site/logo";

const COLUMNS = [
  {
    title: "Shop",
    links: [
      { href: "/shop", label: "All products" },
      { href: "/shop?sort=newest", label: "New in" },
      { href: "/shop?sort=rating", label: "Top rated" },
    ],
  },
  {
    title: "Discover",
    links: [
      { href: "/brands", label: "Brands" },
      { href: "/feed", label: "Community" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/terms#refunds", label: "Returns & refunds" },
      { href: "/terms", label: "Terms of Use" },
      { href: "/privacy", label: "Privacy Policy" },
    ],
  },
  {
    title: "Brands",
    links: [
      { href: "/sell", label: "Sell on Part One" },
      { href: "/seller", label: "Seller dashboard" },
    ],
  },
];

/** Card schemes Paystack accepts in Nigeria, shown as plain text chips (no third-party logos). */
const PAYMENTS = ["Visa", "Mastercard", "Verve", "Bank transfer", "USSD"];

/** Footer (brand inspo): wordmark + tagline, link columns, accepted payments. */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-ink-border bg-ink text-ink-foreground">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-12 sm:grid-cols-4 sm:px-6 lg:grid-cols-[1.6fr_repeat(4,1fr)_1.4fr]">
        <div className="col-span-2 flex flex-col gap-3 sm:col-span-4 lg:col-span-1">
          <Logo className="text-3xl" />
          <p className="max-w-xs text-xs leading-relaxed text-ink-muted">
            The home of Nigerian streetwear.
            <br />
            Discover. Shop. Represent.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title} className="flex flex-col gap-3">
            <h2 className="text-xs font-bold uppercase tracking-wider">{col.title}</h2>
            <ul className="flex flex-col gap-1.5 text-xs">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-ink-muted hover:text-ink-foreground">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="col-span-2 flex flex-col gap-3 sm:col-span-4 lg:col-span-1 lg:border-l lg:border-ink-border lg:pl-6">
          <h2 className="text-xs font-bold uppercase tracking-wider">We accept</h2>
          <ul className="flex flex-wrap gap-2">
            {PAYMENTS.map((p) => (
              <li
                key={p}
                className="rounded-sm bg-ink-foreground px-2 py-1 text-[11px] font-bold text-ink"
              >
                {p}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-ink-muted">Payments processed by Paystack. Prices in NGN.</p>
        </div>
      </div>
      <p className="border-t border-ink-border px-4 py-5 text-center text-xs text-ink-muted">
        © 2026 Part One. Made in Lagos.
      </p>
    </footer>
  );
}
