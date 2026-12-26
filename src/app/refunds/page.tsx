import type { Metadata } from "next";
export const metadata: Metadata = { title: "Refund Policy — MoyLine AI" };
export default function Page() {
  return (<div className="max-w-3xl mx-auto py-10 px-2">
    <h1 className="font-display text-4xl mb-2">REFUND POLICY</h1>
    <p className="text-xs text-muted mb-6">Last updated December 26, 2026 · MoyLine AI is operated by MOYLINEAI LLC, 82 Wendell Ave, Ste 100, Pittsfield, MA 01201 · support@moylineai.com</p>
    <section><h2 className="font-display text-xl mt-6 mb-2">All sales final, with one exception</h2><p className="text-muted leading-relaxed">Passes are digital access. All sales are final except when the failure is ours: a duplicate charge, or a technical failure on our side that blocks paid access you bought. In those cases we restore access or refund the charge to your original payment method.</p></section>
<section><h2 className="font-display text-xl mt-6 mb-2">Monthly cancellation</h2><p className="text-muted leading-relaxed">Cancelling Monthly Pro stops future renewals; it does not refund the current period except under the our-failure exception above.</p></section>
<section><h2 className="font-display text-xl mt-6 mb-2">How to claim</h2><p className="text-muted leading-relaxed">Email support@moylineai.com within 30 days of the charge (duplicate-charge claims exempt). Approved refunds go to the original payment method via Stripe; banks typically take 5–10 business days.</p></section>
<section><h2 className="font-display text-xl mt-6 mb-2">Consumer rights</h2><p className="text-muted leading-relaxed">Nothing here limits rights under Massachusetts or other applicable consumer-protection law.</p></section>
  </div>);
}
