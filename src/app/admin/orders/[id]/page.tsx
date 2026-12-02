import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  AccountSkeleton,
  InfoList,
  InfoRow,
  formatDateTime,
} from "@/components/account-info";
import { formatPrice } from "@/lib/catalog";
import { orderStatusLabel } from "@/lib/order-model";
import {
  getAdminOrderView,
  isOrderId,
  type AdminOrderView,
} from "@/lib/orders";
import { formatNationalPhone } from "@/lib/phone";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Order · Admin",
};

export default function AdminOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <>
      <p className="mb-4">
        <Link
          href="/admin/orders"
          className="text-label text-muted link-quiet uppercase"
        >
          &larr; All orders
        </Link>
      </p>
      <Suspense
        fallback={
          <>
            <h1 className="text-heading uppercase">Order</h1>
            <AccountSkeleton rows={4} />
          </>
        }
      >
        <Order params={params} />
      </Suspense>
    </>
  );
}

async function Order({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isOrderId(id)) notFound();

  await requireAdmin(`/admin/orders/${id}`);
  const order = await getAdminOrderView(id);
  if (!order) notFound();

  return (
    <>
      <h1 className="text-heading uppercase">Order {order.number}</h1>
      <p className="text-muted mt-2">
        <span
          className={
            order.status === "paid"
              ? "text-accent"
              : order.status === "needs_refund"
                ? "text-danger"
                : ""
          }
        >
          {orderStatusLabel[order.status]}
        </span>
        {" \u00b7 "}
        {order.status === "paid" && order.paidAt
          ? `Paid ${formatDateTime(order.paidAt)}`
          : `Placed ${formatDateTime(order.createdAt)}`}
      </p>

      <div className="mt-8">
        <InfoList>
          <InfoRow label="Customer" value={order.customer.name} />
          <InfoRow label="Email" value={order.customer.email} />
          <InfoRow label="Phone" value={formatNationalPhone(order.phone)} />
          <InfoRow label="Status" value={orderStatusLabel[order.status]} />
          <InfoRow label="Total" value={formatPrice(order.totalCents)} />
          {order.payment?.receipt && (
            <InfoRow label="M-Pesa receipt" value={order.payment.receipt} />
          )}
          {order.payment?.failure && (
            <InfoRow label="Payment note" value={order.payment.failure} />
          )}
          {order.status === "pending_payment" && (
            <InfoRow
              label="Hold until"
              value={formatDateTime(order.expiresAt)}
            />
          )}
        </InfoList>
      </div>

      <Items order={order} />
    </>
  );
}

function Items({ order }: { order: AdminOrderView }) {
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <section aria-labelledby="items-title" className="mt-10">
      <h2 id="items-title" className="text-label uppercase">
        Items
        <span className="text-muted ml-2">{count}</span>
      </h2>
      <ul className="border-line divide-line mt-4 divide-y border-y">
        {order.items.map((item) => (
          <li
            key={item.slug}
            className="flex items-baseline justify-between gap-4 py-4"
          >
            <div className="min-w-0">
              <Link
                href={`/products/${item.slug}`}
                className="text-title link-quiet block break-words"
              >
                {item.name}
              </Link>
              <p className="text-caption text-muted">
                Qty {item.quantity} &times; {formatPrice(item.unitPriceCents)}
              </p>
            </div>
            <p className="text-title tabular-nums">
              {formatPrice(item.lineTotalCents)}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-baseline justify-between gap-4">
        <span className="text-label uppercase">Total</span>
        <span className="text-title tabular-nums">
          {formatPrice(order.totalCents)}
        </span>
      </p>
    </section>
  );
}
