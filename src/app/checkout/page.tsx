import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { CheckoutForm } from "@/components/checkout-form";
import { CheckoutSteps } from "@/components/checkout-steps";
import { getBag } from "@/lib/bag";
import { formatPrice } from "@/lib/catalog";
import { HOLD_MINUTES } from "@/lib/order-model";
import { getOpenOrder, paymentsConfigured } from "@/lib/orders";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Checkout",
  // A personal page; nothing to index.
  robots: { index: false },
};

// The heading is part of the static shell. Everything below reads the session
// and the bag cookie, so it streams in behind <Suspense>.
export default function CheckoutPage() {
  return (
    <div className="page-container pt-8 pb-section md:pt-12">
      <h1 className="text-heading uppercase">Checkout</h1>
      <CheckoutSteps current={2} />
      <Suspense fallback={<CheckoutSkeleton />}>
        <CheckoutContents />
      </Suspense>
    </div>
  );
}

async function CheckoutContents() {
  // Checking out needs an account: the order, its payment and its stock hold
  // belong to someone. The bag itself stays open to guests.
  const user = await requireUser("/checkout");
  const bag = await getBag();
  const open = await getOpenOrder(user.id);
  const ready = paymentsConfigured();

  if (bag.lines.length === 0) {
    return (
      <div className="py-section text-center">
        <p className="text-heading">Your bag is empty</p>
        <p className="text-muted mt-3">Add something before checking out.</p>
        {open && (
          <div className="mx-auto mt-6 max-w-md text-left">
            <OpenOrderNotice order={open} />
          </div>
        )}
        <Link href="/new" className="btn btn-primary mt-8">
          New arrivals
        </Link>
      </div>
    );
  }

  const soldOut = bag.lines.filter((line) => line.status === "sold-out");
  const reduced = bag.lines.some((line) => line.status === "reduced");

  return (
    <div className="mt-6 grid items-start gap-y-8 md:mt-8 lg:grid-cols-12 lg:gap-x-12 xl:gap-x-20">
      <section aria-labelledby="order-title" className="lg:col-span-7">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="order-title" className="text-label uppercase">
            Order summary
          </h2>
          <Link href="/bag" className="link text-caption text-foreground">
            Edit bag
          </Link>
        </div>

        <ul className="border-line divide-line mt-4 divide-y border-y">
          {bag.lines.map((line) => {
            const out = line.status === "sold-out";
            return (
              <li
                key={line.slug}
                className="grid grid-cols-[4rem_1fr_auto] items-center gap-x-4 py-4"
              >
                <div className="media-frame">
                  <Image
                    src={line.image}
                    alt=""
                    fill
                    sizes="4rem"
                    className={`object-cover mix-blend-multiply ${out ? "opacity-40" : ""}`}
                  />
                </div>
                <div className="min-w-0">
                  <p className={`text-title break-words ${out ? "text-muted line-through" : ""}`}>
                    {line.name}
                  </p>
                  {out ? (
                    <p className="text-caption text-danger">Sold out</p>
                  ) : (
                    <p className="text-caption text-muted">
                      Qty {line.quantity} &times; {formatPrice(line.priceCents)}
                    </p>
                  )}
                  {line.status === "reduced" && (
                    <p className="text-caption">
                      Only {line.maxQuantity} left, so the quantity was reduced.
                    </p>
                  )}
                </div>
                <p className="text-title tabular-nums">
                  {out ? "\u2014" : formatPrice(line.lineTotalCents)}
                </p>
              </li>
            );
          })}
        </ul>

        <dl className="mt-4 space-y-2">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted">
              Subtotal
              <span className="text-caption ml-2">
                {bag.itemCount} {bag.itemCount === 1 ? "item" : "items"}
              </span>
            </dt>
            <dd className="tabular-nums">{formatPrice(bag.subtotalCents)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted">Shipping</dt>
            <dd className="text-muted">Not charged yet</dd>
          </div>
          <div className="border-line flex items-baseline justify-between gap-4 border-t pt-3">
            <dt className="text-label uppercase">Total</dt>
            <dd className="text-title tabular-nums">
              {formatPrice(bag.subtotalCents)}
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="payment-title"
        className="border-line border p-6 lg:sticky lg:top-24 lg:col-span-5"
      >
        <h2 id="payment-title" className="text-label uppercase">
          Pay with M-Pesa
        </h2>

        {open && (
          <div className="mt-4">
            <OpenOrderNotice order={open} />
          </div>
        )}

        {reduced && soldOut.length === 0 && (
          <p className="text-caption border-foreground mt-4 border p-4">
            Some quantities were reduced to what is in stock. The total shown is
            what you will pay.
          </p>
        )}

        {soldOut.length > 0 ? (
          <div className="mt-4">
            <p role="alert" className="text-caption border-danger border p-4">
              <span className="text-danger">
                {soldOut.length === 1
                  ? "1 item in your bag is sold out."
                  : `${soldOut.length} items in your bag are sold out.`}
              </span>{" "}
              Remove {soldOut.length === 1 ? "it" : "them"} to continue.
            </p>
            <Link href="/bag" className="btn btn-primary btn-block mt-4">
              Review bag
            </Link>
          </div>
        ) : !ready ? (
          <div className="mt-4">
            <p role="alert" className="text-caption border-foreground border p-4">
              Payments are not available right now. Your bag is saved; please try
              again later.
            </p>
            <Link href="/bag" className="btn btn-secondary btn-block mt-4">
              Back to bag
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <CheckoutForm
              totalCents={bag.subtotalCents}
              totalLabel={formatPrice(bag.subtotalCents)}
            />
            <ol className="text-caption text-muted list-decimal space-y-1 pl-5">
              <li>We send an M-Pesa request to your phone.</li>
              <li>Enter your M-Pesa PIN to approve it.</li>
              <li>We hold your items for {HOLD_MINUTES} minutes while you pay.</li>
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}

function OpenOrderNotice({ order }: { order: { id: string; number: number } }) {
  return (
    <p className="text-caption border-foreground border p-4">
      Order {order.number} is waiting for payment.{" "}
      <Link href={`/account/orders/${order.id}`} className="link text-foreground">
        View it
      </Link>
      .
    </p>
  );
}

function CheckoutSkeleton() {
  return (
    <div
      aria-hidden
      className="mt-6 grid animate-pulse items-start gap-y-8 md:mt-8 lg:grid-cols-12 lg:gap-x-12 xl:gap-x-20"
    >
      <div className="space-y-px lg:col-span-7">
        <div className="bg-surface h-20" />
        <div className="bg-surface h-20" />
        <div className="bg-surface mt-4 h-24" />
      </div>
      <div className="bg-surface h-72 lg:col-span-5" />
    </div>
  );
}
