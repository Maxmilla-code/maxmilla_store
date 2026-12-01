import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountSkeleton, formatDateTime } from "@/components/account-info";
import { formatPrice } from "@/lib/catalog";
import { orderStatusLabel, type OrderStatus } from "@/lib/order-model";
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

const statusTone: Record<OrderStatus, string> = {
  paid: "text-accent",
  pending_payment: "text-foreground",
  needs_refund: "text-danger",
  cancelled: "text-muted",
  expired: "text-muted",
};

const actionLabel: Record<OrderStatus, string> = {
  paid: "View confirmation",
  pending_payment: "Complete payment",
  needs_refund: "View order",
  cancelled: "View order",
  expired: "View order",
};

function summariseItems(count: number, names: string[]): string {
  const qty = `${count} ${count === 1 ? "item" : "items"}`;
  if (names.length === 0) return qty;
  if (names.length === 1) return `${qty} \u00b7 ${names[0]}`;
  return `${qty} \u00b7 ${names[0]} + ${names.length - 1} more`;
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

      <ul className="border-line divide-line mt-8 divide-y border-y">
        {list.map((order) => (
          <li key={order.id} className="py-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <Link
                  href={`/account/orders/${order.id}`}
                  className="text-title link-quiet"
                >
                  Order {order.number}
                </Link>
                <span
                  className={`text-label uppercase ${statusTone[order.status]}`}
                >
                  {orderStatusLabel[order.status]}
                </span>
              </div>
              <p className="text-title tabular-nums">
                {formatPrice(order.totalCents)}
              </p>
            </div>

            <p className="text-caption text-muted mt-1">
              {order.status === "paid" && order.paidAt
                ? `Paid ${formatDateTime(order.paidAt)}`
                : formatDateTime(order.createdAt)}
            </p>

            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
              <p className="text-caption text-muted min-w-0 truncate">
                {summariseItems(order.itemCount, order.itemNames)}
              </p>
              <Link
                href={`/account/orders/${order.id}`}
                className="link-cta shrink-0"
              >
                {actionLabel[order.status]}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
