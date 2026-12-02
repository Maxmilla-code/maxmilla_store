import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AccountSkeleton } from "@/components/account-info";
import { AdminProductForm } from "@/components/admin-product-form";
import {
  getAdminProduct,
  listAdminCategories,
} from "@/lib/admin-catalog";
import { photoIdFromImageUrl } from "@/lib/admin-catalog-model";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Edit product · Admin",
};

export default function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  return (
    <>
      <h1 className="text-heading uppercase">Edit product</h1>
      <Suspense fallback={<AccountSkeleton rows={6} />}>
        <EditProduct params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function EditProduct({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1) notFound();

  await requireAdmin(`/admin/products/${id}/edit`);
  const [product, categories, query] = await Promise.all([
    getAdminProduct(id),
    listAdminCategories(),
    searchParams,
  ]);
  if (!product) notFound();

  const storefrontHref = `/products/${product.slug}`;

  return (
    <>
      <p className="text-muted mt-2">
        <span className="tabular-nums">/{product.slug}</span>
        {" \u00b7 "}
        {product.categoryName}
        {" \u00b7 "}
        {product.stockQuantity <= 0
          ? "Sold out"
          : `${product.stockQuantity} available`}
        {" \u00b7 "}
        <Link href="/admin/stock" className="link text-foreground">
          Manage stock
        </Link>
      </p>
      <AdminProductForm
        mode="edit"
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        saved={query.saved === "1"}
        storefrontHref={storefrontHref}
        defaults={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          description: product.description,
          categoryId: product.categoryId,
          department: product.department,
          priceKes: product.priceCents / 100,
          photoId: photoIdFromImageUrl(product.imageUrl),
          imageAlt: product.imageAlt,
          isNew: product.isNew,
          stockQuantity: product.stockQuantity,
        }}
      />
    </>
  );
}
