import Link from "next/link";

import { getUser } from "@/lib/session";

// The header's account entry: "Account" when signed in, "Sign in" otherwise.
// It reads the session, so the header wraps it in <Suspense> (the fallback is a
// plain "Account" link) and the rest of the header stays in the static shell.
export async function AccountLink() {
  const user = await getUser();

  return (
    <Link
      href={user ? "/account" : "/sign-in"}
      className="link-quiet hidden lg:inline"
    >
      {user ? "Account" : "Sign in"}
    </Link>
  );
}
