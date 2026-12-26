import type { Metadata } from "next";
export const metadata: Metadata = { title: "Privacy Policy — MoyLine AI" };
export default function Page() {
  return (<div className="max-w-3xl mx-auto py-10 px-2">
    <h1 className="font-display text-4xl mb-2">PRIVACY POLICY</h1>
    <p className="text-xs text-muted mb-6">Last updated December 26, 2026 · MoyLine AI is operated by MOYLINEAI LLC, 82 Wendell Ave, Ste 100, Pittsfield, MA 01201 · support@moylineai.com</p>
    <section><h2 className="font-display text-xl mt-6 mb-2">What we collect</h2><p className="text-muted leading-relaxed">Email address for magic-link sign-in and briefs, account/preferences, picks you tail, feedback, and basic technical/security logs. Payments, when checkout opens, are processed by Stripe; we never store full card numbers.</p></section>
<section><h2 className="font-display text-xl mt-6 mb-2">How we use it</h2><p className="text-muted leading-relaxed">To operate MoyLine, send sign-in links and briefs you requested, personalize your board, prevent abuse, and support you. We do not sell personal data.</p></section>
<section><h2 className="font-display text-xl mt-6 mb-2">Providers</h2><p className="text-muted leading-relaxed">Vercel (hosting), Upstash (storage), Resend/email and odds/data providers process only what they need to run the service.</p></section>
<section><h2 className="font-display text-xl mt-6 mb-2">Cookies and storage</h2><p className="text-muted leading-relaxed">Essential cookies/local storage for sign-in, preferences, and PWA function. No advertising trackers. Blocking essential storage may break sign-in.</p></section>
<section><h2 className="font-display text-xl mt-6 mb-2">Retention and deletion</h2><p className="text-muted leading-relaxed">We keep account data while your account is active and financial records where bookkeeping/tax law requires. Email support@moylineai.com to request deletion.</p></section>
<section><h2 className="font-display text-xl mt-6 mb-2">Children</h2><p className="text-muted leading-relaxed">MoyLine is for adults 21+ and is not directed at children.</p></section>
  </div>);
}
