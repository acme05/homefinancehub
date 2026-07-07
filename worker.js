/**
 * home-finance.info — click-link forwarder + static landing page.
 *
 * Runs in front of the static site. Two behaviors:
 *  1. SMS click-tracking paths (/t/abc123, /go/abc123, ... — the 15 short
 *     prefixes the SMS platform generates) are proxied to the SMS app on
 *     DigitalOcean, which records the click and answers with a 302 redirect
 *     to the campaign's destination URL. We pass that 302 straight back to
 *     the visitor's phone.
 *  2. Every other path (/, /about.html, /unsubscribe.html, images, ...)
 *     serves the existing static landing page, completely unchanged.
 */

// Must stay in sync with LINK_PATH_PREFIXES in the SMS platform
// (server/services/carrier-evasion.ts).
const CLICK_PREFIXES = new Set([
  "t", "r", "go", "l", "v", "s", "p", "u", "c", "n",
  "i", "x", "e", "d", "w",
]);

// The SMS platform's own DigitalOcean URL. Visitors never see this address —
// the Worker talks to it server-side and only the final 302 reaches the phone.
const SMS_APP_ORIGIN = "https://sms-app-oyeje.ondigitalocean.app";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const segments = url.pathname.split("/").filter(Boolean);

    // Click links always look like /<prefix>/<code> — exactly two segments.
    const isClickPath =
      segments.length === 2 &&
      CLICK_PREFIXES.has(segments[0]) &&
      segments[1].length >= 3 &&
      segments[1].length <= 64;

    if (isClickPath) {
      const headers = new Headers(request.headers);
      // Preserve the visitor's real IP for the app's bot detection.
      const visitorIp = request.headers.get("cf-connecting-ip");
      if (visitorIp) headers.set("x-forwarded-for", visitorIp);

      return fetch(SMS_APP_ORIGIN + url.pathname + url.search, {
        method: request.method,
        headers,
        // "manual" = hand the app's 302 back to the phone as-is instead of
        // following it ourselves.
        redirect: "manual",
      });
    }

    // Everything else: the normal landing page.
    return env.ASSETS.fetch(request);
  },
};
