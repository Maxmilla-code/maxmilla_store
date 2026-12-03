import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BagLine } from "@/components/bag-line";
import { BAG_TITLE_ID, BagStatus } from "@/components/bag-status";
import { ProductCard } from "@/components/product-card";
import { SectionHeading } from "@/components/section-heading";
import { getBag } from "@/lib/bag";
import { formatPrice } from "@/lib/catalog";
import { getNewArrivals, getStock } from "@/lib/products";
import { getUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Bag",
  // A personal page; nothing to index.
  robots: { index: false },
};

// The heading is part of the static shell. The bag is read from a cookie, so
// the contents stream in behind <Suspense>.
export default function BagPage() {
  return (
    <BagStatus>
      <div className="page-container pt-8 pb-section md:pt-12">
        <h1
          id={BAG_TITLE_ID}
          tabIndex={-1}
          className="text-heading uppercase outline-none"
        >
          Bag
        </h1>
        <Suspense fallback={<BagSkeleton />}>
          <BagContents />
        </Suspense>
      </div>
    </BagStatus>
  );
}

async function BagContents() {
  const user = await getUser();
  // Admins do not shop; leftover cookie clears from the header BagLink.
  if (user?.role === "admin") redirect("/admin");

  const bag = await getBag();
  if (bag.lines.length === 0) return <EmptyBag />;

  const soldOut = bag.lines.filter((line) => line.status === "sold-out").length;
  const changed = bag.lines.some((line) => line.status !== "ok");

  return (
    <div className="mt-6 grid items-start gap-y-8 md:mt-8 lg:grid-cols-12 lg:gap-x-12 xl:gap-x-20">
      {changed && (
        <div className="border-foreground border p-4 lg:col-span-12">
          <p className="text-label uppercase">Availability changed</p>
          <p className="text-caption mt-1">
            Some items are no longer available in the quantity you chose. Your
            bag below shows what you can buy now.
          </p>
        </div>
      )}

      <ul className="border-line divide-line divide-y border-y lg:col-span-8">
        {bag.lines.map((line) => (
          <BagLine
            key={line.slug}
            line={line}
            lowStock={getStock(line.stock).status === "low-stock"}
          />
        ))}
      </ul>

      <section
        aria-labelledby="summary-title"
        className="border-line border p-6 lg:sticky lg:top-24 lg:col-span-4"
      >
        <h2 id="summary-title" className="text-label uppercase">
          Summary
        </h2>
        <p className="mt-4 flex items-baseline justify-between gap-4">
          <span>
            Subtotal
            <span className="text-muted text-caption ml-2">
              {bag.itemCount} {bag.itemCount === 1 ? "item" : "items"}
            </span>
          </span>
          <span className="text-title tabular-nums">
            {formatPrice(bag.subtotalCents)}
          </span>
        </p>
        <p className="text-caption text-muted mt-3">
          Shipping and taxes are not charged yet.
        </p>
        {soldOut > 0 && (
          <p className="text-caption mt-3">
            {soldOut === 1
              ? "1 sold-out item is not included in the subtotal."
              : `${soldOut} sold-out items are not included in the subtotal.`}
          </p>
        )}
        {bag.itemCount > 0 && (
          <Link href="/checkout" className="btn btn-primary btn-block mt-6">
            Checkout
          </Link>
        )}
        <Link href="/new" className="link-cta mt-4 inline-block py-2">
          Continue shopping
        </Link>
      </section>
    </div>
  );
}

// A way back into the catalogue rather than a dead end.
async function EmptyBag() {
  const arrivals = await getNewArrivals(4);

  return (
    <>
      <div className="py-section text-center">
        <p className="text-heading">Your bag is empty</p>
        <p className="text-muted mt-3">Items you add will wait here for you.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Link href="/new" className="btn btn-primary">
            New arrivals
          </Link>
          <Link href="/women" className="btn btn-secondary">
            Shop women
          </Link>
          <Link href="/men" className="btn btn-secondary">
            Shop men
          </Link>
        </div>
      </div>

      {arrivals.length > 0 && (
        <section aria-labelledby="bag-arrivals-title" className="pt-4">
          <SectionHeading
            id="bag-arrivals-title"
            title="New arrivals"
            href="/new"
          />
          <ul className="product-grid mt-6 md:mt-8">
            {arrivals.map((product, index) => (
              <li
                key={product.slug}
                // Keep the 3-column (md) grid full: show 3 of 4 there.
                className={index >= 3 ? "md:max-lg:hidden" : undefined}
              >
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

// The same footprint as a loaded bag with a couple of lines.
function BagSkeleton() {
  return (
    <div
      aria-hidden
      className="mt-6 grid animate-pulse items-start gap-y-8 md:mt-8 lg:grid-cols-12 lg:gap-x-12 xl:gap-x-20"
    >
      <div className="space-y-px lg:col-span-8">
        <div className="bg-surface h-36 sm:h-44" />
        <div className="bg-surface h-36 sm:h-44" />
      </div>
      <div className="bg-surface h-48 lg:col-span-4" />
    </div>
  );
}
