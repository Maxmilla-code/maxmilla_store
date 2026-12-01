// Where to send a visitor after they sign in. The `next` query parameter is
// user-controlled, so only a path on this site is accepted. Anything else
// (another host, a protocol-relative "//host", a backslash trick, a scheme)
// falls back, which closes the open-redirect hole.

const ORIGIN = "http://safe-path.invalid";

export function safeNextPath(
  raw: string | string[] | undefined,
  fallback = "/account",
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || value.length > 2000) return fallback;
  // Must start with exactly one "/". Reject "//host", "/\host" and control
  // characters before the URL parser (which treats "\" like "/") sees them.
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;

  try {
    const url = new URL(value, ORIGIN);
    if (url.origin !== ORIGIN) return fallback;
    // Never bounce back into the auth pages or the auth API.
    if (/^\/(sign-in|sign-up|api)(\/|$)/.test(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

/** The sign-in URL that returns the visitor to `returnTo` afterwards. */
export function signInHref(returnTo: string) {
  return `/sign-in?next=${encodeURIComponent(returnTo)}`;
}

/**
 * The link from one auth page to the other. `next` is kept unless it is the
 * default, so a visitor who switches pages still ends up where they were going.
 */
export function authPageHref(page: "sign-in" | "sign-up", next: string) {
  return next === "/account"
    ? `/${page}`
    : `/${page}?next=${encodeURIComponent(next)}`;
}
