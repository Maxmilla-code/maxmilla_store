import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import {
  AccountSkeleton,
  InfoList,
  InfoRow,
  firstName,
  formatDate,
} from "@/components/account-info";
import { OrderList } from "@/components/order-list";
import { getUserOrders } from "@/lib/orders";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Account",
};

// The heading is static; everything else depends on the session, so it sits
// behind <Suspense>. The page checks the session itself (not the layout)
// because layouts do not re-run on client navigation.
export default function AccountPage() {
  return (
    <>
      <h1 className="text-heading uppercase">Account</h1>
      <Suspense fallback={<AccountSkeleton rows={3} />}>
        <Overview />
      </Suspense>
    </>
  );
}

async function Overview() {
  const user = await requireUser("/account");
  const recentOrders = await getUserOrders(user.id, 3);

  return (
    <>
      <p className="text-muted mt-2">Welcome back, {firstName(user.name)}.</p>

      <div className="mt-8">
        <InfoList>
          <InfoRow label="Name" value={user.name} />
          <InfoRow label="Email" value={user.email} />
          <InfoRow label="Member since" value={formatDate(user.createdAt)} />
        </InfoList>
        <p className="mt-4">
          <Link href="/account/details" className="link-cta">
            View personal details
          </Link>
        </p>
      </div>

      <section aria-labelledby="recent-orders-title" className="mt-10">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="recent-orders-title" className="text-label uppercase">
            Recent orders
          </h2>
          {recentOrders.length > 0 && (
            <Link href="/account/orders" className="link-cta">
              View all orders
            </Link>
          )}
        </div>

        {recentOrders.length === 0 ? (
          <div className="border-line mt-4 border-y py-5">
            <p className="text-muted">You have not placed any orders yet.</p>
            <p className="mt-3">
              <Link href="/new" className="link-cta">
                Shop new arrivals
              </Link>
            </p>
          </div>
        ) : (
          <div className="mt-4">
            <OrderList orders={recentOrders} />
          </div>
        )}
      </section>

      {user.role === "admin" && (
        <div className="border-line mt-8 border p-6">
          <h2 className="text-title">Admin</h2>
          <p className="text-muted mt-1">
            You have access to the store&apos;s admin area.
          </p>
          <Link href="/admin" className="btn btn-secondary mt-4">
            Open admin
          </Link>
        </div>
      )}
    </>
  );
}
