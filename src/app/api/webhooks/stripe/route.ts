import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { claimWelcome, setSubscription } from "@/lib/store";
import { OWNER_EMAIL, sendEmail } from "@/lib/email";
import type Stripe from "stripe";

export const dynamic = "force-dynamic";

/** The owner's own addresses never trigger a thank-you or a sale alert. */
function isOwnerEmail(email: string): boolean {
  const e = email.trim().toLowerCase();
  const admin = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  return e === OWNER_EMAIL.toLowerCase() || (!!admin && e === admin) || e.endsWith("@moylineai.com");
}

/**
 * On a genuine (non-owner) purchase: a personal thank-you to the buyer
 * and an alert to the owner — the house standard set at Noble Beast
 * (Dec 2, 2026), so a real sale can never land silently here either.
 * Send-once per checkout session via claimWelcome. Fail-soft by design:
 * callers wrap it so a mail problem never fails the webhook. While
 * checkout is dark this simply never fires; it activates on its own
 * when real checkouts do.
 */
async function notifyNewCustomer(args: {
  email: string;
  tierLabel: string;
  amountTotal: number | null;
  sessionId: string;
}): Promise<void> {
  if (isOwnerEmail(args.email)) return;
  if (!(await claimWelcome(args.sessionId))) return;
  const amount =
    typeof args.amountTotal === "number" ? `$${(args.amountTotal / 100).toFixed(2)}` : "—";
  await sendEmail(
    args.email,
    "Welcome to MoyLine AI — your pass is live",
    `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.55;color:#17202a">` +
      `<p>Hi there,</p>` +
      `<p>A personal note alongside your receipt: thank you. Your ${args.tierLabel} is live — ` +
      `today's full card, the track record, and every tool are open to you now:</p>` +
      `<p><a href="https://www.moylineai.com/picks">www.moylineai.com/picks</a></p>` +
      `<p>Three small favors, only if you have a moment. First: we'd genuinely love your ` +
      `feedback — what you think of the picks and the site, and what we could do better. ` +
      `Write to <a href="mailto:support@moylineai.com">support@moylineai.com</a>; a person ` +
      `reads every word — and if you say something kind, may we quote you? Second: follow ` +
      `along on Instagram, <a href="https://www.instagram.com/moylineai/">@moylineai</a> — ` +
      `the card, the results, and the receipts, every day. Third: if you ` +
      `know someone who'd like an edge of their own, we'd be grateful if you passed us along.</p>` +
      `<p>With gratitude,<br/>MoyLine AI<br/>moylineai.com</p></div>`
  );
  await sendEmail(
    OWNER_EMAIL,
    `🎉 Real sale — MoyLine AI (${amount})`,
    `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.55;color:#17202a">` +
      `<p>A genuine customer just paid.</p>` +
      `<p>Customer: ${args.email}<br/>Product: ${args.tierLabel}<br/>Total: ${amount}<br/>` +
      `Session: ${args.sessionId}</p>` +
      `<p>A personal thank-you has been sent to the customer automatically.</p></div>`
  );
}

/** Stripe webhook: keeps subscription status in sync. */
export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !webhookSecret) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const stripe = getStripe();
    const body = await req.text();
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (e) {
    return NextResponse.json(
      { error: `Signature verification failed: ${e instanceof Error ? e.message : e}` },
      { status: 400 }
    );
  }

  const stripe = getStripe();

  async function emailForCustomer(customerId: string): Promise<string | null> {
    try {
      const customer = (await stripe.customers.retrieve(customerId)) as Stripe.Customer;
      return customer.email || null;
    } catch {
      return null;
    }
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as Stripe.Checkout.Session;
        const email = s.metadata?.email || s.customer_email || (s.customer ? await emailForCustomer(s.customer as string) : null);
        if (email) {
          const tier = s.metadata?.tier || "monthly";
          if (s.mode === "payment") {
            // One-time day/week pass: grant time-limited access.
            const days = tier === "weekly" ? 7 : 1;
            const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
            await setSubscription(email, {
              status: "active",
              customerId: (s.customer as string) || undefined,
              updatedAt: new Date().toISOString(),
              expiresAt,
            });
          } else {
            await setSubscription(email, {
              status: "active",
              customerId: (s.customer as string) || undefined,
              subscriptionId: (s.subscription as string) || undefined,
              updatedAt: new Date().toISOString(),
            });
          }
          if (s.id) {
            const tierLabel =
              s.mode === "payment"
                ? tier === "weekly"
                  ? "Week Pass"
                  : "Day Pass"
                : "Monthly membership";
            await notifyNewCustomer({
              email,
              tierLabel,
              amountTotal: typeof s.amount_total === "number" ? s.amount_total : null,
              sessionId: s.id,
            }).catch(() => {});
          }
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const email = sub.metadata?.email || (await emailForCustomer(sub.customer as string));
        if (email) {
          const s = sub.status as string;
          const status: "active" | "trialing" | "past_due" | "canceled" =
            s === "active" || s === "trialing"
              ? s
              : s === "past_due"
                ? "past_due"
                : "canceled";
          await setSubscription(email, {
            status,
            customerId: sub.customer as string,
            subscriptionId: sub.id,
            updatedAt: new Date().toISOString(),
          });
        }
        break;
      }
    }
    return NextResponse.json({ received: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Webhook handler failed" },
      { status: 500 }
    );
  }
}
