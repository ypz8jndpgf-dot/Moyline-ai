import { NextResponse } from "next/server";
import { sendEmail, getMemberEmails, getFounderEmails, OWNER_ONLY_SENDS } from "@/lib/email";
import { unsubUrl } from "@/lib/unsub";
import { briefSignInUrl } from "@/lib/brief-signin";
import { replaceTailLinks } from "@/lib/tail-link";

export const dynamic = "force-dynamic";

/**
 * Send an email to ALL members (beta + subscribers + admin, minus unsubscribed).
 * Protected by PICKS_UPDATE_SECRET (same bearer as /api/email/send).
 * POST {subject, html} -> {ok, sent, total}
 * Replaces {{UNSUBSCRIBE_URL}} per-recipient.
 * Used for the daily brief broadcast.
 */
export async function POST(req: Request) {
  const secret = (process.env.PICKS_UPDATE_SECRET || "").trim();
  const auth = req.headers.get("authorization") || "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { subject?: string; html?: string; audience?: string; dryRun?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const subject = (body.subject || "").trim();
  const html = body.html || "";
  if (!subject || !html) {
    return NextResponse.json({ error: "subject, html required" }, { status: 400 });
  }

  // Audience (2026-11-30): "founders" resolves the founders/beta list ONLY
  // (getFounderEmails — no subscriber scan, no BRIEF_SEND_MODE involvement),
  // so a founders-only note never requires flipping the global brief switch.
  // Anything else keeps the default member resolution the briefs use.
  const audience = body.audience === "founders" ? "founders" : "members";
  const members =
    audience === "founders" ? await getFounderEmails() : await getMemberEmails();

  // Dry run: report the resolved audience size and send nothing. Lets a
  // caller verify the recipient count before a real send.
  if (body.dryRun) {
    return NextResponse.json({
      ok: true,
      dryRun: true,
      audience,
      ownerOnly: OWNER_ONLY_SENDS,
      total: members.length,
    });
  }
  let sent = 0;
  for (const to of members) {
    let perHtml = html.replace(/\{\{UNSUBSCRIBE_URL\}\}/g, unsubUrl(to));
    if (perHtml.includes("{{SIGNIN_URL}}")) {
      // Per-recipient one-click sign-in link (single-use, 24h) — minted only
      // when the email actually carries the placeholder.
      perHtml = perHtml.replace(/\{\{SIGNIN_URL\}\}/g, await briefSignInUrl(to));
    }
    if (perHtml.includes("{{TAIL_URL|")) {
      // Per-pick "Tailed it" links (optimization #31) — signed per recipient.
      perHtml = replaceTailLinks(perHtml, to);
    }
    try {
      if (await sendEmail(to, subject, perHtml)) sent++;
    } catch {
      /* continue to next recipient */
    }
  }
  return NextResponse.json({
    ok: true,
    sent,
    total: members.length,
    audience,
    // Owner-only mode (2026-11-08): recipients were hard-restricted to the
    // owner inside getMemberEmails; echoed so send logs prove the mode.
    ownerOnly: OWNER_ONLY_SENDS,
    recipients: members,
  });
}
