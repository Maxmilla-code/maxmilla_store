import { count, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { db } from "@/db";
import { orders, products, user as users } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { adminSections } from "@/lib/site";

export const metadata: Metadata = {
  title: "Admin",
};

// Admin-only hub. The heading is static; the check and everything below it sit
// behind <Suspense>. Any Server Action or Route Handler added to the admin area
// must call `requireAdmin` itself: this page's check does not cover them.
export default function AdminPage() {
  return (
    <>
      <h1 className="text-heading uppercase">Admin</h1>
      <Suspense fallback={<AdminSkeleton />}>
        <AdminOverview />
      </Suspense>
    </>
  );
}

async function AdminOverview() {
  const admin = await requireAdmin("/admin");

  const [[productCount], [customerCount], [orderCount]] = await Promise.all([
    db.select({ value: count() }).from(products),
    db
      .select({ value: count() })
      .from(users)
      .where(eq(users.role, "customer")),
    db.select({ value: count() }).from(orders),
  ]);

  const links = adminSections.filter((section) => section.href !== "/admin");

  return (
    <>
      <p className="text-muted mt-2">Signed in as {admin.name}.</p>

      <dl className="mt-8 grid gap-4 sm:grid-cols-3">
        <Stat label="Products" value={productCount.value} />
        <Stat label="Orders" value={orderCount.value} />
        <Stat label="Customers" value={customerCount.value} />
      </dl>

      <section aria-labelledby="admin-sections-title" className="mt-10">
        <h2 id="admin-sections-title" className="text-label uppercase">
          Manage
        </h2>
        <ul className="border-line divide-line mt-4 divide-y border-y">
          {links.map((section) => (
            <li key={section.href}>
              <Link
                href={section.href}
                className="text-title link-quiet flex min-h-14 items-center justify-between gap-4 py-4"
              >
                <span>{section.label}</span>
                <span aria-hidden className="text-muted">
                  &rarr;
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border-line border p-6">
      <dt className="text-label text-muted uppercase">{label}</dt>
      <dd className="text-display mt-2 tabular-nums">{value}</dd>
    </div>
  );
}

function AdminSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden>
      <div className="bg-surface mt-3 h-4 w-48" />
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="bg-surface h-32" />
        <div className="bg-surface h-32" />
        <div className="bg-surface h-32" />
      </div>
    </div>
  );
}
