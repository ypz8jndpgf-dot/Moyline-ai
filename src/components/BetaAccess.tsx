"use client";

import { useState } from "react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

/**
 * Beta access block (fix-now batch, Dec 10 2026) — replaces the dead
 * "BETA — INVITE ONLY" pills. Signed-in nonmembers can request access
 * (stored server-side, no email sent) and sign out to switch accounts;
 * strangers can leave an email. Checkout stays dark while the beta is
 * invite-only, so this is the honest next step everywhere a pill sat.
 */

export function SignOutButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/" })}
      className={
        className ||
        "px-2.5 sm:px-3 py-1.5 rounded border border-line text-muted whitespace-nowrap shrink-0 hover:text-gold hover:border-gold/60"
      }
    >
      Sign out
    </button>
  );
}

export default function BetaAccess({
  email: emailProp,
}: {
  /** Server-known session email; falls back to the client session. */
  email?: string | null;
}) {
  const { data: session, status } = useSession();
  // emailProp null = server already knows signed-out (render the form
  // immediately); undefined = resolve from the client session.
  const email =
    emailProp !== undefined ? emailProp : session?.user?.email ?? null;
  const [input, setInput] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">(
    "idle"
  );
  const [error, setError] = useState("");

  async function requestAccess() {
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email || input.trim(), website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      setState("done");
    } catch (e) {
      setState("error");
      setError(
        e instanceof Error
          ? e.message
          : "Something went wrong — email support@moylineai.com and we'll add you manually."
      );
    }
  }

  if (state === "done") {
    return (
      <div className="max-w-md mx-auto text-center">
        <p className="text-goldsoft font-bold mb-1">You&apos;re on the list. ✦</p>
        <p className="text-sm text-muted">
          We&apos;ll reach out when a spot opens. Meanwhile, today&apos;s{" "}
          <Link href="/" className="underline hover:text-gold">
            Leans and Longshot of the Day
          </Link>{" "}
          are free on the home page.
        </p>
        {email && (
          <div className="mt-4">
            <SignOutButton />
          </div>
        )}
      </div>
    );
  }

  // Avoid flashing an email field at a signed-in member while the
  // client session resolves (only when the server didn't pass email).
  if (!email && emailProp === undefined && status === "loading") {
    return <div className="h-11" aria-hidden="true" />;
  }

  return (
    <div className="max-w-md mx-auto text-center">
      <p className="text-sm text-muted mb-3">
        MoyLine is in invite-only beta — the founding class is in. Request
        access and we&apos;ll reach out when a spot opens.
      </p>
      <div className="flex flex-col sm:flex-row gap-2 justify-center items-stretch sm:items-center">
        {!email && (
          <input
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") requestAccess();
            }}
            className="px-4 py-3 rounded-full bg-black/40 border border-line text-sm text-paper placeholder:text-muted focus:outline-none focus:border-gold/60 sm:w-64"
          />
        )}
        {/* Honeypot — bots fill it, people never see it. */}
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          className="hidden"
        />
        <button
          type="button"
          onClick={requestAccess}
          disabled={state === "sending" || (!email && !input.trim())}
          className="btn-gold px-8 py-3 font-bold rounded-full disabled:opacity-50"
        >
          {state === "sending" ? "Adding you…" : "Request access"}
        </button>
        {email && (
          <SignOutButton className="px-6 py-3 rounded-full border border-line text-muted font-bold hover:text-gold hover:border-gold/60" />
        )}
      </div>
      {email && (
        <p className="text-xs text-muted mt-2">
          Signed in as {email} — wrong account? Sign out and switch.
        </p>
      )}
      {state === "error" && <p className="text-down text-sm mt-3">{error}</p>}
    </div>
  );
}
