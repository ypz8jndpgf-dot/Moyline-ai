import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { addToWaitlist } from "@/lib/waitlist";

export const dynamic = "force-dynamic";

/**
 * POST /api/waitlist — request beta access.
 *
 * Signed-in callers are waitlisted under their session email (the body
 * email is ignored, so nobody can waitlist someone else from a session).
 * Signed-out callers supply an email. Storage only — no email is sent
 * (member emails are paused). A honeypot field absorbs bots, matching
 * /api/feedback.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    // no body — fine for signed-in callers
  }

  // Honeypot: real users never see or fill this field.
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ ok: true });
  }

  let email = "";
  try {
    const session = await auth();
    email = session?.user?.email || "";
  } catch {
    /* anonymous request — fall through to the body email */
  }
  if (!email && typeof body.email === "string") {
    email = body.email.trim();
  }

  if (
    email.length < 3 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return NextResponse.json(
      { ok: false, error: "Enter a valid email and we'll add you to the list." },
      { status: 400 }
    );
  }

  const ok = await addToWaitlist(email);
  if (!ok) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "The waitlist is unavailable right now — email support@moylineai.com and we'll add you manually.",
      },
      { status: 503 }
    );
  }
  return NextResponse.json({ ok: true });
}
