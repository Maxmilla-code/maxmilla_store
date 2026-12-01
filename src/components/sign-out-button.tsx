"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { authClient } from "@/lib/auth-client";

// Deletes the session row and clears the cookie, then goes home and refreshes
// so nothing from the signed-in render is left on screen. If the request
// fails the session is still live, so say so instead of navigating away.
//
// The navigation runs in a transition so "Signing out" ends when it does.
// With cacheComponents a visited page stays mounted (hidden), so state left
// pending would still be there the next time the page is shown.
export function SignOutButton() {
  const router = useRouter();
  const [requesting, setRequesting] = useState(false);
  const [navigating, startNavigation] = useTransition();
  const [failed, setFailed] = useState(false);
  const pending = requesting || navigating;

  async function signOut() {
    if (pending) return;
    setRequesting(true);
    setFailed(false);
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.message);
    } catch {
      setFailed(true);
      setRequesting(false);
      return;
    }
    startNavigation(() => {
      router.push("/");
      router.refresh();
    });
    setRequesting(false);
  }

  return (
    <div>
      <button
        type="button"
        onClick={signOut}
        className="btn btn-secondary"
        aria-disabled={pending}
        aria-busy={pending}
      >
        {pending ? "Signing out" : "Sign out"}
      </button>
      <p role="alert" className="text-caption text-danger mt-3">
        {failed ? "We could not sign you out. Please try again." : null}
      </p>
    </div>
  );
}
