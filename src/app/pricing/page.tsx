import { auth } from "@/lib/auth";
import BetaAccess from "@/components/BetaAccess";

export const dynamic = "force-dynamic";

/**
 * Pricing — beta state (fix-now batch, Dec 10 2026).
 *
 * Checkout is dark while MoyLine is invite-only beta, so this page no
 * longer shows live buy buttons promising a purchase nobody can
 * complete. Prices stay published for launch transparency; the call
 * to action is requesting access. When checkout opens, restore the
 * buy buttons (the /api/stripe/checkout route is unchanged).
 */

const TIERS = [
  {
    id: "daily",
    name: "Day Pass",
    price: "$9.99",
    per: "24 hours",
    sub: "Try it for a day",
    blurb: "Full access for a day. Perfect for trying it out.",
    featured: false,
  },
  {
    id: "weekly",
    name: "Week Pass",
    price: "$19.99",
    per: "7 days",
    sub: null as string | null,
    blurb: "A full week of cards. One-time payment, no subscription.",
    featured: false,
  },
  {
    id: "monthly",
    name: "Monthly Pro",
    price: "$49.99",
    per: "per month",
    sub: null as string | null,
    blurb: "Every card, all season. Cancel anytime.",
    featured: true,
  },
];

const PERKS = [
  "The full card, whenever plays clear the bar — never padded",
  "★ biggest-edge play with reasoning",
  "Parlay Lab ticket builder",
  "Teaser & parlay when they clear the bar",
  "Full verified track record",
];

export default async function PricingPage() {
  const session = await auth();
  const email = session?.user?.email || null;

  return (
    <div className="max-w-4xl mx-auto text-center py-10">
      <h1 className="font-display text-5xl mb-3">
        GO <span className="gold-text">PRO</span>
      </h1>
      <p className="text-muted mb-4">
        MoyLine is in invite-only beta — checkout isn&apos;t open yet, so
        there&apos;s nothing to buy today. Here&apos;s what passes will cost
        at public launch.
      </p>
      <div className="mb-8">
        <span className="inline-block px-4 py-1.5 rounded-full border border-gold/40 bg-gold/10 text-gold text-[11px] font-bold uppercase tracking-[0.25em]">
          ✦ Founding Members
        </span>
        <p className="text-sm text-muted mt-3">
          The founding class is in — join them before public launch.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3 mb-8">
        {TIERS.map((t) => (
          <div
            key={t.id}
            className={`card p-6 flex flex-col ${t.featured ? "card-glow gold-border md:scale-[1.03]" : ""}`}
          >
            {t.featured && (
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold mb-2">
                Best value
              </p>
            )}
            <p className="font-display text-2xl mb-1">{t.name}</p>
            <p className="font-display text-5xl mb-1">
              {t.price}
              <span className="text-sm text-muted"> / {t.per}</span>
            </p>
            {t.sub && <p className="text-xs font-bold text-gold mb-2">{t.sub}</p>}
            <p className="text-muted text-sm mb-6 min-h-[40px]">{t.blurb}</p>
            <span className="px-6 py-3 mt-auto rounded-full border border-gold/40 text-gold/70 font-bold text-xs tracking-[0.25em]">
              OPENS AT LAUNCH
            </span>
          </div>
        ))}
      </div>

      <div className="card p-6 max-w-xl mx-auto mb-8">
        <BetaAccess email={email} />
      </div>

      <div className="card p-6 max-w-xl mx-auto text-left">
        <p className="text-xs font-bold uppercase tracking-widest text-gold mb-3">
          Every plan includes
        </p>
        <ul className="text-sm space-y-2">
          {PERKS.map((p) => (
            <li key={p}>✅ {p}</li>
          ))}
        </ul>
      </div>
      <p className="text-[11px] text-muted mt-6">
        At launch: day and week passes are one-time payments; monthly is a
        subscription you can cancel anytime before renewal. All sales final except our failure — see <a href="/refunds" className="underline">Refund Policy</a>. Until then, today&apos;s Leans
        and Longshot of the Day are free on the home page.
      </p>
    </div>
  );
}
