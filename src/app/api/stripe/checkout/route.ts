import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getStripe, getPriceId, getAppUrl, PriceTier } from "@/lib/stripe";

export const dynamic = "force-dynamic";

const TIERS: PriceTier[] = ["daily", "weekly", "monthly"];

/**
 * Create a Stripe Checkout session.
 * - daily/weekly: one-time payment (24h / 7d access via webhook expiry).
 * - monthly: recurring subscription.
 */
export async function POST(req: Request) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) {
    return NextResponse.json(
      {
        error:
          "Sign in first — and heads up, MoyLine is invite-only beta right now, so checkout isn't open yet. You can request access from the pricing page.",
      },
      { status: 401 }
    );
  }

  // Checkout is dark during the invite-only beta (no Stripe env in prod).
  // Say so plainly instead of leaking a raw config error.
  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      {
        error:
          "Checkout isn't open yet — MoyLine is in invite-only beta and the founding class is in. Request access and we'll reach out when spots open.",
        code: "beta",
      },
      { status: 503 }
    );
  }

  // Owner never pays
  const admin = (process.env.ADMIN_EMAIL || "").toLowerCase();
  if (admin && email.toLowerCase() === admin) {
    return NextResponse.json({ error: "Owner account already has full access" }, { status: 400 });
  }

  let tier: PriceTier = "monthly";
  try {
    const body = await req.json();
    if (body && TIERS.includes(body.tier)) tier = body.tier;
  } catch {
    // no body — default to monthly
  }

  try {
    const stripe = getStripe();
    const isRecurring = tier === "monthly";
    const checkout = await stripe.checkout.sessions.create({
      mode: isRecurring ? "subscription" : "payment",
      customer_email: email,
      line_items: [{ price: getPriceId(tier), quantity: 1 }],
      success_url: `${getAppUrl()}/picks?subscribed=1`,
      cancel_url: `${getAppUrl()}/pricing`,
      metadata: { email, tier },
    });
    return NextResponse.json({ url: checkout.url });
  } catch {
    // Never surface raw provider/config errors to the buyer.
    return NextResponse.json(
      {
        error:
          "Checkout couldn't start just now. If this keeps happening, email support@moylineai.com and we'll sort it out.",
      },
      { status: 500 }
    );
  }
}
