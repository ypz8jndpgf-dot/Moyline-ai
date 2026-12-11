import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import AlertsManager from "./alerts-manager";
import { getSubscription, hasAccess } from "@/lib/store";
import BetaAccess from "@/components/BetaAccess";

export const dynamic = "force-dynamic";
export const metadata = { title: "Line Alerts | MoyLine AI" };

export default async function AlertsPage() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/signin");
  }
  // Member gate (fix-now batch, Dec 10 2026): signed in is not member.
  const email = session.user.email;
  const sub = await getSubscription(email);
  if (!(await hasAccess(email, sub))) {
    return (
      <div className="max-w-xl mx-auto text-center py-10">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-2">
          Limit orders for betting
        </p>
        <h1 className="font-display text-4xl mb-4">
          LINE <span className="gold-text">ALERTS</span>
        </h1>
        <p className="text-muted mb-6">
          Line alerts are for members during the invite-only beta.
          You&apos;re signed in as {email} — that account doesn&apos;t have
          access yet.
        </p>
        <BetaAccess email={email} />
      </div>
    );
  }
  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-2">Limit orders for betting</p>
      <h1 className="font-display text-4xl sm:text-5xl mb-2">
        LINE <span className="gold-text">ALERTS</span>
      </h1>
      <p className="text-muted text-sm mb-8 max-w-2xl">
        Set a target line on any game — or on any player prop in the Lab&apos;s Cheatsheet. When the books hit your number, you get a push notification instantly. No more watching the screen.
      </p>
      <AlertsManager />
    </div>
  );
}
