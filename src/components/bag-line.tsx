"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState } from "react";

import { removeFromBag, setQuantity } from "@/app/bag/actions";
import { focusBagTitle, useBagAnnounce } from "@/components/bag-status";
import {
  MAX_LINE_QUANTITY,
  type BagLine as BagLineData,
} from "@/lib/bag-model";
import { formatPrice } from "@/lib/catalog";

const stepButton =
  "border-foreground inline-flex size-12 cursor-pointer items-center justify-center rounded-sm border text-body aria-disabled:pointer-events-none aria-disabled:opacity-40 [@media(hover:hover)]:hover:bg-surface";

// One row of the bag. The quantity buttons carry the quantity they want and the
// server checks it against live stock, then answers with what it did. This
// component only shows that answer; it never works out stock or money itself.
export function BagLine({
  line,
  lowStock,
}: {
  line: BagLineData;
  /** Few enough left to say so (the product page's "Only N left" rule). */
  lowStock: boolean;
}) {
  const announce = useBagAnnounce();

  const [change, changeAction, changing] = useActionState(setQuantity, null);
  const [removal, removeAction, removing] = useActionState(
    async (previous: Awaited<ReturnType<typeof removeFromBag>> | null, formData: FormData) => {
      const result = await removeFromBag(previous, formData);
      if (result.ok) {
        // The row is about to leave the page, so say so and keep focus on the
        // page rather than letting it fall to the top of the document.
        announce(`${line.name} removed from your bag.`);
        focusBagTitle();
      }
      return result;
    },
    null,
  );

  const soldOut = line.status === "sold-out";
  const atMax = !soldOut && line.quantity >= line.maxQuantity;
  const busy = changing || removing;
  const problem = [change, removal].find((result) => result && !result.ok);
  const href = `/products/${line.slug}`;

  return (
    <li
      aria-busy={busy}
      className={`grid grid-cols-[6rem_1fr] gap-x-4 gap-y-3 py-6 transition-opacity sm:grid-cols-[8rem_1fr] sm:gap-x-6 ${
        busy ? "opacity-60" : ""
      }`}
    >
      <Link href={href} className="media-frame" tabIndex={-1} aria-hidden>
        <Image
          src={line.image}
          alt=""
          fill
          sizes="(min-width: 640px) 8rem, 6rem"
          className={`object-cover mix-blend-multiply ${soldOut ? "opacity-40" : ""}`}
        />
      </Link>

      <div className="flex min-w-0 flex-col">
        <div className="flex items-start justify-between gap-4">
          <h2 className={`text-title min-w-0 break-words ${soldOut ? "text-muted" : ""}`}>
            <Link href={href} className="link-quiet">
              {line.name}
            </Link>
          </h2>
          <p className="shrink-0 text-right">
            <span className={`text-title tabular-nums ${soldOut ? "text-muted line-through" : ""}`}>
              {formatPrice(line.priceCents)}
            </span>
            {line.quantity > 1 && (
              <span className="text-caption text-muted block">each</span>
            )}
          </p>
        </div>

        <Availability line={line} lowStock={lowStock} atMax={atMax} />

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-3">
          {soldOut ? (
            <span />
          ) : (
            <form action={changeAction} className="flex items-center">
              <input type="hidden" name="slug" value={line.slug} />
              <button
                type="submit"
                name="quantity"
                value={line.quantity - 1}
                className={stepButton}
                aria-label={`Decrease quantity of ${line.name}`}
                aria-disabled={line.quantity <= 1 || busy}
                onClick={(event) => {
                  if (line.quantity <= 1 || busy) event.preventDefault();
                }}
              >
                <span aria-hidden>&minus;</span>
              </button>
              <span
                role="status"
                aria-label={`Quantity of ${line.name}`}
                className="text-body min-w-12 text-center tabular-nums"
              >
                {line.quantity}
              </span>
              <button
                type="submit"
                name="quantity"
                value={line.quantity + 1}
                className={stepButton}
                aria-label={`Increase quantity of ${line.name}`}
                aria-disabled={atMax || busy}
                onClick={(event) => {
                  if (atMax || busy) event.preventDefault();
                }}
              >
                <span aria-hidden>+</span>
              </button>
            </form>
          )}

          <div className="flex items-center gap-6">
            {!soldOut && (
              <p className="text-title tabular-nums">
                <span className="sr-only">Line total </span>
                {formatPrice(line.lineTotalCents)}
              </p>
            )}
            <form action={removeAction}>
              <input type="hidden" name="slug" value={line.slug} />
              <button
                type="submit"
                className="link-cta inline-flex min-h-12 cursor-pointer items-center"
                aria-label={`Remove ${line.name} from bag`}
                aria-disabled={busy}
                onClick={(event) => {
                  if (busy) event.preventDefault();
                }}
              >
                {removing ? "Removing" : "Remove"}
              </button>
            </form>
          </div>
        </div>

        <p role="alert" className="text-caption text-danger mt-1 empty:hidden">
          {problem?.message}
        </p>
      </div>
    </li>
  );
}

// What the customer needs to know about stock for this line, in order of how
// much it matters: gone, cut down, nearly gone, or capped.
function Availability({
  line,
  lowStock,
  atMax,
}: {
  line: BagLineData;
  lowStock: boolean;
  atMax: boolean;
}) {
  if (line.status === "sold-out") {
    return (
      <p className="text-caption text-danger mt-1 flex items-start gap-2">
        <Dot className="bg-danger" />
        {line.notice}
      </p>
    );
  }

  if (line.status === "reduced") {
    return (
      <p className="text-caption mt-1 flex items-start gap-2">
        <Dot className="bg-danger" />
        {line.notice}
      </p>
    );
  }

  if (lowStock) {
    return (
      <p className="text-caption mt-1 flex items-start gap-2">
        <Dot className="bg-foreground" />
        {atMax
          ? `Only ${line.stock} left, and all of them are in your bag.`
          : `Only ${line.stock} left.`}
      </p>
    );
  }

  if (atMax) {
    return (
      <p className="text-caption text-muted mt-1">
        {line.maxQuantity < MAX_LINE_QUANTITY
          ? "That is everything we have."
          : `You can buy up to ${MAX_LINE_QUANTITY} of each product.`}
      </p>
    );
  }

  return null;
}

function Dot({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      className={`mt-[0.4375rem] size-2 shrink-0 rounded-full ${className}`}
    />
  );
}
