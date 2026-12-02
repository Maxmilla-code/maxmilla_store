import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountSkeleton } from "@/components/account-info";
import { AdminOrderList } from "@/components/admin-order-list";
import { listAllOrders } from "@/lib/orders";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Orders · Admin",
};

export default function AdminOrdersPage() {
  return (
    <>
      <h1 className="text-heading uppercase">Orders</h1>
      <Suspense fallback={<AccountSkeleton rows={4} />}>
        <Orders />
      </Suspense>
    </>
  );
}

async function Orders() {
  await requireAdmin("/admin/orders");
  const list = await listAllOrders();

  if (list.length === 0) {
    return (
      <p className="text-muted mt-2">No orders have been placed yet.</p>
    );
  }

  return (
    <>
      <p className="text-muted mt-2">
        {list.length} {list.length === 1 ? "order" : "orders"}
      </p>
      <div className="mt-8">
        <AdminOrderList orders={list} />
      </div>
    </>
  );
}
