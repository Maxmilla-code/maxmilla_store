import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountSkeleton } from "@/components/account-info";
import { listAdminProducts } from "@/lib/admin-catalog";
import { formatPrice } from "@/lib/catalog";
import { getStock } from "@/lib/products";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Products · Admin",
};

export default function AdminProductsPage() {
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="text-heading uppercase">Products</h1>
        <Link href="/admin/products/new" className="btn btn-primary btn-sm">
          Add product
        </Link>
      </div>
      <Suspense fallback={<AccountSkeleton rows={4} />}>
        <ProductList />
      </Suspense>
    </>
  );
}

async function ProductList() {
  await requireAdmin("/admin/products");
  const list = await listAdminProducts();

  if (list.length === 0) {
    return (
      <>
        <p className="text-muted mt-2">No products yet.</p>
        <div className="mt-6">
          <Link href="/admin/products/new" className="btn btn-primary">
            Add product
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <p className="text-muted mt-2">
        {list.length} {list.length === 1 ? "product" : "products"}
      </p>
      <ul className="border-line divide-line mt-8 divide-y border-y">
        {list.map((product) => {
          const stock = getStock(product.stockQuantity);
          return (
            <li key={product.id} className="py-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <div className="min-w-0">
                  <Link
                    href={`/admin/products/${product.id}/edit`}
                    className="text-title link-quiet break-words"
                  >
                    {product.name}
                  </Link>
                  <p className="text-caption text-muted mt-1">
                    {product.categoryName}
                    {" \u00b7 "}
                    {product.department}
                    {product.isNew ? " \u00b7 New" : ""}
                  </p>
                </div>
                <p className="text-title tabular-nums">
                  {formatPrice(product.priceCents)}
                </p>
              </div>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
                <p className="text-caption text-muted">
                  <span
                    className={
                      stock.status === "out-of-stock"
                        ? "text-danger"
                        : stock.status === "low-stock"
                          ? "text-foreground"
                          : ""
                    }
                  >
                    {stock.label}
                  </span>
                  {" \u00b7 "}
                  {product.stockQuantity}{" "}
                  {product.stockQuantity === 1 ? "unit" : "units"}
                </p>
                <div className="flex shrink-0 flex-wrap gap-x-4 gap-y-1">
                  <Link
                    href={`/products/${product.slug}`}
                    className="link-cta"
                  >
                    View
                  </Link>
                  <Link
                    href={`/admin/products/${product.id}/edit`}
                    className="link-cta"
                  >
                    Edit
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
