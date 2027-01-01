import Link from "next/link";
import { RECORD_START } from "@/lib/record-epoch";
import type { PicksFeed } from "@/lib/picks";
import { getTrackRecord } from "@/lib/store";
import { pickWinEdge } from "@/lib/winprob";
import BetaAccess from "@/components/BetaAccess";
import LeansStrip from "@/components/LeansStrip";
import LongshotStrip from "@/components/LongshotStrip";

/**
 * Marketing paywall page for non-members.
 * Sells the product: value prop, proof, features, pricing, CTA.
 * Includes one free pick as a taste.
 */
export default async function MarketingPaywall({
  feed,
  ctaHref,
  ctaLabel,
  subline,
  betaPlaceholder,
  signedInEmail,
}: {
  feed: PicksFeed | null;
  ctaHref: string;
  ctaLabel: string;
  subline: string;
  betaPlaceholder?: boolean;
  signedInEmail?: string | null;
}) {
  const picks = feed?.picks || [];
  const freePick = picks.find((p) => p.star) || picks[0] || null;
  const lockedCount = picks.filter((p) => p !== freePick).length;

  // Pull track record highlights for social proof
  let starRecord: string | null = null;
  let winPct: string | null = null;
  try {
    const rec = await getTrackRecord();
    const stars = rec.picks.filter(
      (p) => p.star && p.result !== "Pending" && p.date >= RECORD_START
    );
    const w = stars.filter((p) => p.result === "Win").length;
    const l = stars.filter((p) => p.result === "Loss").length;
    if (w + l > 0) {
      starRecord = `${w}-${l}`;
      winPct = ((w / (w + l)) * 100).toFixed(1);
    }
  } catch {
    // Non-critical
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Hero */}
      <div className="text-center pt-2 pb-10 sm:py-12 px-4">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-4">
          MoyLine AI Pro
        </p>
        <h1 className="font-display text-5xl sm:text-6xl mb-4 leading-tight">
          {picks.length === 0 ? (
            <>
              No edge today.<br />
              <span className="gold-text">No filler either.</span>
            </>
          ) : (
            <>
              Every edge that clears the bar.<br />
              <span className="gold-text">Nothing padded.</span>
            </>
          )}
        </h1>
        <div className="mb-5">
          <span className="inline-block px-4 py-1.5 rounded-full border border-gold/40 bg-gold/10 text-gold text-[11px] font-bold uppercase tracking-[0.25em]">
            ✦ Founding Members
          </span>
          <p className="text-sm text-goldsoft mt-3">
            The founding class is in — join them before public launch.
          </p>
        </div>
        <p className="text-muted text-lg mb-2 max-w-2xl mx-auto">
          {subline}
        </p>
        <p className="text-muted mb-8 max-w-2xl mx-auto">
          Our desk grinds every slate — spreads, totals, props, weather, injuries,
          line movement — and distills it into one card of only the plays that
          clear a strict quantified edge bar. No filler. No forced plays.
        </p>
        {betaPlaceholder ? (
          <BetaAccess email={signedInEmail} />
        ) : (
          <>
            <Link href={ctaHref} className="btn-gold px-10 py-4 inline-block text-lg font-bold rounded-full">
              {ctaLabel}
            </Link>
            <p className="text-xs text-muted mt-3 mb-6">
              Invite-only beta — checkout opens at public launch. No invite yet?
            </p>
            <BetaAccess />
          </>
        )}
      </div>

      {/* Empty grid, honestly (fix-now batch, Dec 10 2026): on zero-pick
          days strangers used to get only the paywall pitch. Say the card
          is empty because nothing cleared the bar, and point at the
          free Leans / Longshot surfaces instead. */}
      {picks.length === 0 && (
        <div className="mb-8">
          <div className="card p-6 mb-4 text-center">
            <p className="font-display text-2xl mb-2">
              No plays cleared the bar today.
            </p>
            <p className="text-sm text-muted max-w-xl mx-auto">
              The full slate was researched and the card is empty rather
              than padded — that discipline is the product. The ⭐ Play of
              the Day (Best Lean, lean-tier) headlines instead. Free today,
              no invite needed: the Leans and the Longshot of the Day.
            </p>
          </div>
          <LeansStrip />
          <LongshotStrip />
        </div>
      )}

      {/* Social proof */}
      {starRecord && (
        <div className="card card-glow p-6 mb-8 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-2">
            ★ Featured plays · verified record
          </p>
          <p className="font-display text-5xl mb-1">
            <span className="text-emerald-400">{starRecord.split("-")[0]}</span>
            <span className="text-muted">–</span>
            <span className="text-red-400">{starRecord.split("-")[1]}</span>
            {winPct && <span className="text-gold text-3xl ml-3">{winPct}%</span>}
          </p>
          <p className="text-xs text-muted">Every pick graded and published — wins and losses</p>
        </div>
      )}

      {/* What members get */}
      <div className="grid sm:grid-cols-2 gap-4 mb-8">
        {[
          ["🎯 Daily card", "Every play that clears our edge bar, stamped with its model win% and edge. Never padded."],
          ["🎁 Teaser + Parlay", "Wong-rule teaser and quantified parlay when they clear the bar — never forced."],
          ["🧪 Parlay Lab", "Build your own tickets from today's edges — we find the best combos."],
          ["🔨 Ticket Builder", "DIY parlay builder with AI verdict on your ticket's true edge."],
          ["🔔 Line alerts", "Set target lines, get pushed the instant books hit your number."],
          ["📊 Track record", "Full verified history. We publish losers too — that's the point."],
        ].map(([title, desc]) => (
          <div key={title} className="card p-5">
            <p className="font-bold mb-1">{title}</p>
            <p className="text-sm text-muted">{desc}</p>
          </div>
        ))}
      </div>

      {/* Free pick teaser */}
      {freePick && (
        <div className="mb-8">
          <h2 className="font-display text-3xl mb-4 text-center">
            Today's free pick <span className="text-lg">🎁</span>
          </h2>
          <div className="card card-glow p-6 max-w-2xl mx-auto">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-widest text-gold">
                Free {freePick.star && "★"}
              </span>
              <span className="text-xs text-muted">{pickWinEdge(freePick)}</span>
            </div>
            <h3 className="font-display text-2xl mb-2">{freePick.game}</h3>
            <p className="text-xl font-bold text-goldsoft mb-2">
              {freePick.play} <span className="text-sm text-muted">{freePick.price}</span>
            </p>
            {freePick.reasoning && <p className="text-sm text-muted">{freePick.reasoning}</p>}
          </div>
          {lockedCount > 0 && (
            <p className="text-center text-muted text-sm mt-4">
              Plus {lockedCount} more locked picks on today's card 🔒
            </p>
          )}
        </div>
      )}

      {/* Pricing preview — hidden until Stripe is live */}
      {!betaPlaceholder && (
      <div className="card p-8 mb-8 text-center">
        <h2 className="font-display text-3xl mb-6">Simple pricing</h2>
        <div className="grid sm:grid-cols-3 gap-4 max-w-3xl mx-auto items-stretch">
          {[
            { name: "Day Pass", price: "$9.99", per: "One-time", desc: "Full card for a day", sub: "Try it for a day", badge: null as string | null, featured: false },
            { name: "Week Pass", price: "$19.99", per: "One-time", desc: "Seven days of edges", sub: null as string | null, badge: null as string | null, featured: false },
            { name: "Monthly", price: "$49.99", per: "/month", desc: "Every pick, every day", sub: null as string | null, badge: "Best value", featured: true },
          ].map((t) => (
            <div
              key={t.name}
              className={`relative rounded-lg p-5 ${
                t.featured
                  ? "border-2 border-gold bg-gold/10 shadow-[0_0_25px_rgba(212,175,55,0.2)]"
                  : "border border-line"
              }`}
            >
              {t.badge && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-gold text-black text-[10px] font-black uppercase tracking-[0.2em] whitespace-nowrap">
                  {t.badge}
                </span>
              )}
              <p className="font-bold mb-1">{t.name}</p>
              <p className="font-display text-3xl text-gold mb-1">{t.price}</p>
              <p className="text-xs text-muted mb-2">{t.per}</p>
              <p className="text-sm text-muted">{t.desc}</p>
              {t.sub && <p className="text-xs font-bold text-goldsoft mt-2">{t.sub}</p>}
            </div>
          ))}
        </div>
        <p className="text-xs text-muted mt-6">
          Prices at public launch — checkout isn&apos;t open during the
          invite-only beta. Request access above and we&apos;ll reach out
          when a spot opens.
        </p>
      </div>
      )}

      {/* Honesty note */}
      <p className="text-center text-xs text-muted max-w-2xl mx-auto mb-8">
        We publish every pick — winners and losers. No cherry-picked records,
        no deleted tweets. The track record is the product.
      </p>
    </div>
  );
}
