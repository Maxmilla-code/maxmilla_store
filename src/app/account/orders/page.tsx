import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountSkeleton } from "@/components/account-info";
import { OrderList } from "@/components/order-list";
import { getUserOrders } from "@/lib/orders";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Orders",
};

// Static heading; the order list depends on the session, so it streams inside
// <Suspense>. The page does its own `requireUser` (layouts do not re-run on
// client navigation).
export default function OrdersPage() {
  return (
    <>
      <h1 className="text-heading uppercase">Orders</h1>
      <Suspense fallback={<AccountSkeleton rows={3} />}>
        <Orders />
      </Suspense>
    </>
  );
}

async function Orders() {
  const user = await requireUser("/account/orders");
  const list = await getUserOrders(user.id);

  if (list.length === 0) {
    return (
      <>
        <p className="text-muted mt-2">
          You have not placed any orders yet.
        </p>
        <div className="mt-6">
          <Link href="/new" className="btn btn-primary">
            Shop new arrivals
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <p className="text-muted mt-2">
        {list.length} {list.length === 1 ? "order" : "orders"}
      </p>

      <div className="mt-8">
        <OrderList orders={list} />
      </div>
    </>
  );
}
