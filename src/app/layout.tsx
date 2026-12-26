import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import PwaRegister from "@/components/PwaRegister";
import PushBell from "@/components/PushBell";
import FeedbackForm from "@/components/FeedbackForm";
import Providers from "@/components/Providers";
import { auth } from "@/lib/auth";
import { isFounder } from "@/lib/store";
import { SignOutButton } from "@/components/BetaAccess";

/** Founder sticker — shown only to founding (beta) members, who hold lifetime free access. */
function FounderPill() {
  return (
    <span
      className="px-2.5 sm:px-3 py-1.5 rounded-full bg-gold text-black whitespace-nowrap shrink-0 text-[10px] sm:text-xs font-extrabold tracking-wide"
      title="Founding member — free for life. Thanks for piloting the beta."
    >
      🏅 FOUNDER
    </span>
  );
}

/** Beta placeholder pill shown where the Go Pro CTA will live once Stripe is wired. */
function BetaPill() {
  return (
    <span className="px-2.5 sm:px-3 py-1.5 rounded-full border border-gold/40 text-gold/70 whitespace-nowrap shrink-0 text-[10px] sm:text-xs font-bold tracking-[0.25em]">
      BETA
    </span>
  );
}

export const metadata: Metadata = {
  title: "MoyLine AI — Live Sports Betting Lines",
  description: "Live odds aggregation across every major sportsbook. Opening vs current lines, steam alerts, and pro picks.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "MoyLine AI",
  },
  icons: {
    icon: "/icon",
    apple: "/apple-icon",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  width: "device-width",
  initialScale: 1,
};

async function Nav() {
  const session = await auth();
  const email = session?.user?.email || null;
  const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
  const isAdmin = !!email && !!adminEmail && email.toLowerCase() === adminEmail;
  const founder = email ? await isFounder(email) : false;
  const accountLink = email ? (
    <>
      <PushBell />
      <Link
        href="/my-tails"
        className="px-2 sm:px-3 py-1.5 rounded text-gold whitespace-nowrap shrink-0"
        title={email}
      >
        {email.split("@")[0]}
      </Link>
      <SignOutButton />
    </>
  ) : (
    <Link
      href="/signin"
      className="px-2.5 sm:px-3 py-1.5 rounded border border-gold/60 text-gold whitespace-nowrap shrink-0 hover:bg-gold/10"
    >
      Sign in
    </Link>
  );
  return (
    <header className="border-b border-line/70 bg-ink/90 backdrop-blur sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between flex-wrap gap-y-2">
        <Link href="/" className="font-display text-lg sm:text-2xl shrink-0 order-1">
          <span className="gold-text">MOYLINE</span>{" "}
          <span className="text-paper">AI</span>
        </Link>
        <div className="flex items-center gap-2 shrink-0 order-2 sm:order-3 text-xs sm:text-sm font-bold">
          {accountLink}
          {founder && <FounderPill />}
          <BetaPill />
        </div>
        <nav className="flex items-center gap-0.5 sm:gap-2 text-[11px] sm:text-sm font-bold overflow-x-auto whitespace-nowrap order-3 sm:order-2 w-full sm:w-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,black_88%,transparent)] sm:[mask-image:none]">
          <Link href="/ask" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Ask MoyAI ✨</Link>
          <Link href="/" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Lines</Link>
          <Link href="/picks" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Picks 🔒</Link>
          <Link href="/lab" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Lab 🔒</Link>
          <Link href="/builder" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Builder 🔒</Link>
          <Link href="/track-record" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Record</Link>
          {/* <Link href="/archive" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Archive</Link> — hidden until track record is ready for prime time */}
          <Link href="/my-tails" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Tails</Link>
          <Link href="/inbox" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Inbox</Link>
          <Link href="/alerts" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Alerts</Link>
          <Link href="/backpage" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Undercard 🔒</Link>
          <Link href="/leaderboard" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">🏆 Board</Link>
          {isAdmin && (
            <Link href="/paper" className="px-2 sm:px-3 py-1.5 rounded hover:text-gold shrink-0">Paper</Link>
          )}
        </nav>
      </div>
    </header>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PwaRegister />
        <Providers>
        <div className="hero-grid min-h-screen">
          <Nav />
          <main className="max-w-7xl mx-auto px-4 py-4 sm:py-6">{children}</main>
          <footer className="border-t border-line/70 mt-12">
            <div className="max-w-7xl mx-auto px-4 py-6 text-xs text-muted flex flex-col sm:flex-row gap-2 justify-between">
              <span>
                <span className="gold-text font-display">MOYLINE AI</span> — live lines, steam alerts, pro picks.
              </span>
              <span>21+ only. Analysis for entertainment — not financial advice, no outcome guaranteed. If gambling stops being fun, call/text 1-800-GAMBLER. <a href="/guide" className="underline hover:text-gold">Game-day guide</a> · <a href="/terms" className="underline hover:text-gold">Terms</a> · <a href="/privacy" className="underline hover:text-gold">Privacy</a> · <a href="/refunds" className="underline hover:text-gold">Refunds</a> · <a href="/whats-new" className="underline hover:text-gold">What&apos;s new</a> · <a href="mailto:support@moylineai.com" className="underline hover:text-gold">support@moylineai.com</a></span>
            </div>
            <div className="max-w-7xl mx-auto px-4 pb-6">
              <FeedbackForm />
            </div>
          </footer>
        </div>
        </Providers>
      </body>
    </html>
  );
}
