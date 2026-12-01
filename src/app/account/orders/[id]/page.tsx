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
import { CheckoutSteps } from "@/components/checkout-steps";
import { BagSettler, CancelOrderForm, RetryForm } from "@/components/order-actions";
import {
  CheckStatusButton,
  HoldCountdown,
  OrderPoller,
} from "@/components/order-live";
import { formatPrice } from "@/lib/catalog";
import { HOLD_MINUTES, isLivePayment, orderStatusLabel } from "@/lib/order-model";
import { getOrderView, isOrderId, type OrderView } from "@/lib/orders";
import { formatNationalPhone, maskPhone } from "@/lib/phone";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Order",
};

// `params` is read inside <Suspense> (cacheComponents). The fallback carries a
// plain "Order" heading, so it is part of the static shell; once the order
// streams in, the heading says what the database says ("Order confirmed" only
// for a paid order). The page does its own `requireUser`: the account layout
// reads no session.
export default function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <>
      <p className="mb-4">
        <Link
          href="/account/orders"
          className="text-label text-muted link-quiet uppercase"
        >
          &larr; All orders
        </Link>
      </p>
      <Suspense
        fallback={
          <>
            <h1 className="text-heading uppercase">Order</h1>
            <AccountSkeleton rows={3} />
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

  const user = await requireUser(`/account/orders/${id}`);
  // Someone else's order is the same as no order.
  const order = await getOrderView(user.id, id);
  if (!order) notFound();

  const live = order.payment ? isLivePayment(order.payment.status) : false;
  const { expired } = order;
  const total = formatPrice(order.totalCents);
  const paymentStatus = order.payment?.status ?? null;

  // Bag, payment, confirmation. A cancelled or expired order is not on the path.
  const step =
    order.status === "paid" || order.status === "needs_refund"
      ? 3
      : order.status === "pending_payment"
        ? 2
        : null;

  // Confirmed means the database says paid, never that the browser got here.
  const confirmed = order.status === "paid";

  return (
    <>
      <h1 className="text-heading uppercase">
        {confirmed ? "Order confirmed" : "Order"}
      </h1>
      <p className="text-muted mt-2">
        Order {order.number} &middot;{" "}
        {confirmed && order.paidAt
          ? `Paid ${formatDateTime(order.paidAt)}`
          : orderStatusLabel[order.status]}
      </p>
      {step && <CheckoutSteps current={step} />}

      <div className="mt-8">
        {confirmed && (
          <>
            <BagSettler orderId={order.id} />
            <div role="status" className="border-accent border p-5 sm:p-6">
              <p className="text-title text-accent flex items-center gap-3">
                <span
                  aria-hidden
                  className="bg-accent text-background inline-flex size-6 shrink-0 items-center justify-center rounded-sm"
                >
                  &#10003;
                </span>
                Payment received
              </p>
              <p className="mt-3">
                Thank you. We have received {total} for order {order.number}.
              </p>
            </div>

            <div className="mt-6">
              <InfoList>
                <InfoRow label="Order number" value={String(order.number)} />
                <InfoRow label="Amount paid" value={total} />
                {order.paidAt && (
                  <InfoRow label="Paid on" value={formatDateTime(order.paidAt)} />
                )}
                <InfoRow label="Paid from" value={maskPhone(order.phone)} />
                <InfoRow
                  label="M-Pesa receipt"
                  value={
                    order.payment?.receipt ??
                    "Not received yet. It is also in your M-Pesa message."
                  }
                />
              </InfoList>
            </div>

            <section aria-labelledby="next-title" className="mt-8">
              <h2 id="next-title" className="text-label uppercase">
                What happens next
              </h2>
              <ol className="mt-3 list-decimal space-y-1 pl-5">
                <li>We prepare your order.</li>
                <li>We will be in touch about delivery.</li>
                <li>
                  Keep your M-Pesa receipt number. It is the reference for this
                  payment.
                </li>
              </ol>
            </section>

            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/new" className="btn btn-primary">
                Continue shopping
              </Link>
              <Link href="/account/orders" className="btn btn-secondary">
                View all orders
              </Link>
            </div>
          </>
        )}

        {order.status === "pending_payment" && live && (
          <>
            <OrderPoller
              orderId={order.id}
              status={order.status}
              payment={paymentStatus}
            />
            <div className="bg-surface border-line border p-5 sm:p-6">
              <div role="status">
                <p className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="bg-foreground size-2 shrink-0 animate-pulse motion-reduce:animate-none"
                  />
                  <span className="text-title">Check your phone</span>
                </p>
                <p className="mt-2">
                  We sent an M-Pesa request for {total} to{" "}
                  {maskPhone(order.phone)}.
                </p>
                <p className="text-caption text-muted mt-1">
                  Your order is not confirmed until M-Pesa confirms the payment.
                </p>
              </div>
              <ol className="mt-4 list-decimal space-y-1 pl-5">
                <li>Unlock your phone and open the M-Pesa prompt.</li>
                <li>Check the amount, then enter your M-Pesa PIN.</li>
                <li>Stay on this page. It updates by itself.</li>
              </ol>
              <p className="text-caption mt-4">
                Your items are held for{" "}
                <HoldCountdown expiresAt={order.expiresAt.getTime()} />.
              </p>
            </div>

            <div className="mt-6 space-y-3">
              <CheckStatusButton
                orderId={order.id}
                status={order.status}
                payment={paymentStatus}
              />
              <CancelOrderForm orderId={order.id} />
            </div>
            <p className="text-caption text-muted mt-4">
              No prompt? Check the number has signal and is registered for
              M-Pesa. You can cancel and start again.
            </p>
          </>
        )}

        {order.status === "pending_payment" && !live && (
          <>
            {/* Past its hold, the poll is what closes the order. */}
            {expired && (
              <OrderPoller
                orderId={order.id}
                status={order.status}
                payment={paymentStatus}
              />
            )}
            <div role="status" className="border-danger border p-4">
              <p className="text-title text-danger">Payment not completed</p>
              <p className="mt-1">
                {order.payment?.failure ??
                  "No payment has gone through for this order yet."}
              </p>
              <p className="text-caption text-muted mt-2">
                Nothing was charged unless M-Pesa sent you a confirmation.
              </p>
            </div>
            {order.canRetry ? (
              <>
                <p className="text-caption mt-4">
                  Your items are held for{" "}
                  <HoldCountdown expiresAt={order.expiresAt.getTime()} />
                  {" \u00b7 "}
                  {order.attemptsLeft}{" "}
                  {order.attemptsLeft === 1 ? "attempt" : "attempts"} left.
                </p>
                <div className="mt-6 space-y-3">
                  <RetryForm
                    orderId={order.id}
                    phone={formatNationalPhone(order.phone)}
                    totalLabel={total}
                  />
                  <CancelOrderForm orderId={order.id} />
                </div>
              </>
            ) : (
              <>
                <p className="text-caption mt-4">
                  This order can no longer be paid. Cancel it to release your
                  items, then start again from your bag.
                </p>
                <div className="mt-6">
                  <CancelOrderForm orderId={order.id} />
                </div>
              </>
            )}
          </>
        )}

        {(order.status === "cancelled" || order.status === "expired") && (
          <>
            <div role="status">
              <p className="text-title">
                {order.status === "cancelled"
                  ? "Order cancelled"
                  : "This order expired"}
              </p>
              <p className="text-muted mt-2">
                {order.status === "expired"
                  ? `We hold items for ${HOLD_MINUTES} minutes while you pay. `
                  : ""}
                Nothing was charged for this order. Your bag is as you left it.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/bag" className="btn btn-primary">
                Back to bag
              </Link>
              <Link href="/new" className="btn btn-secondary">
                Keep shopping
              </Link>
            </div>
          </>
        )}

        {order.status === "needs_refund" && (
          <div role="status" className="border-danger border p-4">
            <p className="text-title text-danger">We need to look at this order</p>
            <p className="mt-2">
              Your payment arrived after the {HOLD_MINUTES}-minute hold ended and
              some items were no longer in stock, so we could not complete the
              order. You will be refunded.
            </p>
            <p className="text-caption mt-2">
              {order.payment?.receipt && (
                <>
                  Quote M-Pesa receipt{" "}
                  <span className="text-foreground tabular-nums">
                    {order.payment.receipt}
                  </span>{" "}
                  when you{" "}
                </>
              )}
              <Link href="/contact" className="link text-foreground">
                {order.payment?.receipt ? "contact us" : "Contact us"}
              </Link>
              .
            </p>
          </div>
        )}
      </div>

      <Items order={order} />

      {!confirmed && (
        <section aria-labelledby="order-details-title" className="mt-10">
          <h2 id="order-details-title" className="text-label uppercase">
            Order details
          </h2>
          <div className="mt-4">
            <InfoList>
              <InfoRow label="Order number" value={String(order.number)} />
              <InfoRow label="Status" value={orderStatusLabel[order.status]} />
              <InfoRow
                label="Placed on"
                value={formatDateTime(order.createdAt)}
              />
              <InfoRow label="Phone" value={maskPhone(order.phone)} />
              {order.payment?.receipt && (
                <InfoRow
                  label="M-Pesa receipt"
                  value={order.payment.receipt}
                />
              )}
            </InfoList>
          </div>
        </section>
      )}
    </>
  );
}

function Items({ order }: { order: OrderView }) {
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
