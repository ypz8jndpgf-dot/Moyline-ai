import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // One less fingerprinting header on every response (Dec 4, 2026 scan nit).
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Same value Vercel injects, plus includeSubDomains (Dec 4, 2026).
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          // Report-only since Dec 4, 2026: blocks nothing; browsers
          // evaluate the policy and log violations in the console (no
          // report endpoint wired yet). Enforcement is a later decision.
          {
            key: "Content-Security-Policy-Report-Only",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
          },
        ],
      },
      {
        // The promo video is a large, rarely-changing static asset; let
        // browsers keep it for a week instead of revalidating (and often
        // re-downloading ~5 MB) on every visit.
        source: "/video/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // The live record page is /track-record; /record 404'd for days
      // (showcase audits Oct 24–26) for anyone holding the old link.
      { source: "/record", destination: "/track-record", permanent: true },
    ];
  },
};

export default nextConfig;
