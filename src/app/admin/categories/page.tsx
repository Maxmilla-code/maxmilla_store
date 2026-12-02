import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountSkeleton } from "@/components/account-info";
import { AdminCategoryForm } from "@/components/admin-category-form";
import { listAdminCategories } from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Categories · Admin",
};

export default function AdminCategoriesPage() {
  return (
    <>
      <h1 className="text-heading uppercase">Categories</h1>
      <p className="text-muted mt-2">
        Categories power the storefront listings. Slugs become URLs.
      </p>
      <Suspense fallback={<AccountSkeleton rows={4} />}>
        <Categories />
      </Suspense>
    </>
  );
}

async function Categories() {
  await requireAdmin("/admin/categories");
  const list = await listAdminCategories();

  return (
    <div className="mt-8 space-y-12">
      <section aria-labelledby="add-category-title">
        <h2 id="add-category-title" className="text-label uppercase">
          Add category
        </h2>
        <div className="mt-4">
          <AdminCategoryForm
            mode="create"
            defaults={{
              name: "",
              slug: "",
              description: "",
              sortOrder: list.length,
            }}
          />
        </div>
      </section>

      <section aria-labelledby="existing-categories-title">
        <h2 id="existing-categories-title" className="text-label uppercase">
          Existing
          <span className="text-muted ml-2">{list.length}</span>
        </h2>

        {list.length === 0 ? (
          <p className="text-muted mt-4">No categories yet.</p>
        ) : (
          <ul className="mt-6 space-y-10">
            {list.map((category) => (
              <li key={category.id} className="border-line border-t pt-6">
                <p className="text-title">
                  {category.name}{" "}
                  <span className="text-caption text-muted font-normal">
                    /{category.slug}
                  </span>
                </p>
                <div className="mt-4">
                  <AdminCategoryForm
                    mode="edit"
                    defaults={{
                      id: category.id,
                      name: category.name,
                      slug: category.slug,
                      description: category.description,
                      sortOrder: category.sortOrder,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
