"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";

import { addToBag, type BagResult } from "@/app/bag/actions";

// The product page's "Add to bag" button. The Server Action checks live stock
// and sets the cookie; the header count updates in the same round trip. This
// component only shows what the server said.
export function AddToBagForm({ slug }: { slug: string }) {
  const [result, action, pending] = useActionState(addToBag, null);

  // With cacheComponents a visited page stays mounted (hidden), so the last
  // result would still be on screen when the customer comes back, possibly after
  // emptying the bag. Hiding the page runs the cleanup below, which marks the
  // current result as already seen.
  const [seen, setSeen] = useState<BagResult | null>(null);
  useEffect(() => () => setSeen(result), [result]);
  const message = result && result !== seen ? result : null;

  return (
    <form action={action} aria-busy={pending}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="quantity" value="1" />
      <button
        type="submit"
        className="btn btn-primary btn-block"
        aria-disabled={pending}
        onClick={(event) => {
          // aria-disabled does not stop a keyboard submit by itself.
          if (pending) event.preventDefault();
        }}
      >
        {pending ? (
          <>
            <Spinner />
            Adding
          </>
        ) : (
          "Add to bag"
        )}
      </button>

      {/* Always rendered so screen readers announce the change. */}
      <p
        role={message && !message.ok ? "alert" : "status"}
        className={`text-caption mt-3 min-h-[1.125rem] ${
          message && !message.ok ? "text-danger" : ""
        }`}
      >
        {message?.ok && (
          <>
            {message.message ?? "Added to your bag."}{" "}
            <Link href="/bag" className="link">
              View bag
            </Link>
          </>
        )}
        {message && !message.ok && message.message}
      </p>
    </form>
  );
}

function Spinner() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className="size-4 animate-spin motion-reduce:animate-none"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="3"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
