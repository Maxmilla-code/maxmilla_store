import "server-only";

import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { auth } from "@/lib/auth";
import type { Role } from "@/lib/roles";
import { signInHref } from "@/lib/safe-path";

// The Data Access Layer for authentication. Pages, Server Actions and Route
// Handlers read the signed-in user only through here, so the check lives in one
// place and no raw session or token reaches a component.
//
// Every function reads `headers()`, so each must be called inside a
// `<Suspense>` boundary (cacheComponents). Call `requireUser` / `requireAdmin`
// in the page or action itself, close to the data, not in a layout: layouts do
// not re-run on client navigation, so a layout-only check can be skipped.

/** What components get to see. Never the session row or its token. */
export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** When the account was created. */
  createdAt: Date;
};

// Deduplicated per request, so any number of components cost one database
// read. Deliberately not cached across requests: sign-out and role changes
// must apply at once.
//
// `connection()` keeps the lookup out of the embedded runtime-prefetch render
// that partialPrefetching runs after each request. That render has the real
// headers but aborts dynamic fetches, which Better Auth would log as errors.
const getSession = cache(async () => {
  const requestHeaders = await headers();
  await connection();
  return auth.api.getSession({ headers: requestHeaders });
});

/** The signed-in user, or null. */
export async function getUser(): Promise<User | null> {
  const session = await getSession();
  if (!session) return null;

  const { id, name, email, role, createdAt } = session.user;
  // Strict: anything but exactly "admin" is a customer.
  return {
    id,
    name,
    email,
    role: role === "admin" ? "admin" : "customer",
    createdAt,
  };
}

/**
 * The signed-in user. A visitor without a valid session is sent to sign in and
 * returned to `returnTo` afterwards.
 */
export async function requireUser(returnTo: string): Promise<User> {
  const user = await getUser();
  if (!user) redirect(signInHref(returnTo));
  return user;
}

/**
 * An admin. A visitor without a session is sent to sign in; a signed-in
 * customer gets the 403 page (`src/app/forbidden.tsx`).
 */
export async function requireAdmin(returnTo: string): Promise<User> {
  const user = await requireUser(returnTo);
  if (user.role !== "admin") forbidden();
  return user;
}
