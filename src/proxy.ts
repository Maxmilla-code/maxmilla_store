import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

import { signInHref } from "@/lib/safe-path";

// An optimistic check, not security. It only looks for a session cookie, which
// anyone can forge, and never touches the database. Its job is the clean
// redirect: a `redirect()` inside a streamed page can only emit a meta refresh
// with status 200, whereas this answers with a real 307 before anything renders.
//
// The real check is `requireUser` / `requireAdmin` (src/lib/session.ts), which
// every protected page, Server Action and Route Handler calls itself. A matcher
// can silently stop covering a path (Server Actions post to the page they live
// on), so never rely on this file alone.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(
    new URL(signInHref(pathname + search), request.url),
  );
}

export const config = {
  // Exact `/account` and `/admin` are listed separately: `:path*` alone does
  // not always match the section root. Cookie check only — role is verified
  // in each page/action via requireAdmin / requireUser.
  matcher: [
    "/account",
    "/account/:path*",
    "/admin",
    "/admin/:path*",
    "/checkout",
  ],
};
