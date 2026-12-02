import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountSkeleton } from "@/components/account-info";
import { AdminStockForm } from "@/components/admin-stock-form";
import { listAdminStock, parseStockFilter } from "@/lib/admin-catalog";
import { sweepExpiredOrders } from "@/lib/orders";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Stock · Admin",
};

const filters = [
  { value: "all", label: "All" },
  { value: "low", label: "Low" },
  { value: "out", label: "Sold out" },
] as const;

export default function AdminStockPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  return (
    <>
      <h1 className="text-heading uppercase">Stock</h1>
      <p className="text-muted mt-2">
        Available to sell is what checkout can take. Held units sit in open
        payment holds for up to 10 minutes; on hand is available plus held.
      </p>
      <Suspense fallback={<AccountSkeleton rows={4} />}>
        <StockList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function StockList({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  await requireAdmin("/admin/stock");
  await sweepExpiredOrders();
  const query = await searchParams;
  const filter = parseStockFilter(query.filter);
  const list = await listAdminStock(filter);

  return (
    <>
      <nav
        aria-label="Stock filters"
        className="mt-8 flex flex-wrap gap-x-4 gap-y-2"
      >
        {filters.map((item) => {
          const active = filter === item.value;
          const href =
            item.value === "all"
              ? "/admin/stock"
              : `/admin/stock?filter=${item.value}`;
          return (
            <Link
              key={item.value}
              href={href}
              className={
                active
                  ? "text-label text-foreground uppercase"
                  : "text-label text-muted uppercase hover:text-foreground"
              }
              aria-current={active ? "page" : undefined}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {list.length === 0 ? (
        <>
          <p className="text-muted mt-8">
            {filter === "all"
              ? "No products to stock yet."
              : "No products match this filter."}
          </p>
          {filter === "all" && (
            <div className="mt-6">
              <Link href="/admin/products/new" className="btn btn-primary">
                Add product
              </Link>
            </div>
          )}
        </>
      ) : (
        <ul className="border-line divide-line mt-6 divide-y border-y">
          {list.map((product) => (
            <li key={product.id}>
              <AdminStockForm
                productId={product.id}
                name={product.name}
                slug={product.slug}
                available={product.available}
                held={product.held}
                onHand={product.onHand}
                statusLabel={product.statusLabel}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
