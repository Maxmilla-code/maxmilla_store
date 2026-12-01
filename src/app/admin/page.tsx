import { count, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";

import { db } from "@/db";
import { products, user as users } from "@/db/schema";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false },
};

// Admin-only. The heading is static; the check and everything below it sit
// behind <Suspense>. Any Server Action or Route Handler added to the admin area
// must call `requireAdmin` itself: this page's check does not cover them.
export default function AdminPage() {
  return (
    <div className="page-container pt-8 pb-section md:pt-12">
      <h1 className="text-heading uppercase">Admin</h1>
      <Suspense fallback={<AdminSkeleton />}>
        <AdminOverview />
      </Suspense>
    </div>
  );
}

async function AdminOverview() {
  // Authorize first; nothing below runs for anyone else.
  const admin = await requireAdmin("/admin");

  const [[productCount], [customerCount]] = await Promise.all([
    db.select({ value: count() }).from(products),
    db
      .select({ value: count() })
      .from(users)
      .where(eq(users.role, "customer")),
  ]);

  return (
    <>
      <p className="text-muted mt-2">Signed in as {admin.name}.</p>
      <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Products" value={productCount.value} />
        <Stat label="Customers" value={customerCount.value} />
      </dl>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border-line border p-6">
      <dt className="text-label text-muted uppercase">{label}</dt>
      <dd className="text-display mt-2">{value}</dd>
    </div>
  );
}

function AdminSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden>
      <div className="bg-surface mt-3 h-4 w-48" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-surface h-32" />
        <div className="bg-surface h-32" />
      </div>
    </div>
  );
}
