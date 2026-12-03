import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountSkeleton } from "@/components/account-info";
import { AdminProductForm } from "@/components/admin-product-form";
import { listAdminCategories } from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Add product · Admin",
};

export default function NewProductPage() {
  return (
    <>
      <h1 className="text-heading uppercase">Add product</h1>
      <p className="text-muted mt-2">
        Prices are whole Kenyan shillings. Upload a JPEG, PNG or WebP photo.
      </p>
      <Suspense fallback={<AccountSkeleton rows={6} />}>
        <NewProduct />
      </Suspense>
    </>
  );
}

async function NewProduct() {
  await requireAdmin("/admin/products/new");
  const categories = await listAdminCategories();

  if (categories.length === 0) {
    return (
      <div className="mt-8">
        <p className="text-muted">
          Create a category before adding a product.
        </p>
        <Link href="/admin/categories" className="btn btn-primary mt-6">
          Manage categories
        </Link>
      </div>
    );
  }

  return (
    <AdminProductForm
      mode="create"
      categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      defaults={{
        name: "",
        slug: "",
        description: "",
        categoryId: "",
        department: "women",
        priceKes: "",
        imageUrl: "",
        imageAlt: "",
        isNew: false,
        stockQuantity: 0,
      }}
    />
  );
}
