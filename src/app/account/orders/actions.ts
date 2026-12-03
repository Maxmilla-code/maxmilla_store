"use server";

import { refresh } from "next/cache";

import {
  hasSettledBag,
  markBagSettled,
  readBag,
  writeBag,
} from "@/lib/bag";
import type { OrderStatus, PaymentStatus } from "@/lib/order-model";
import {
  cancelOrder,
  getOrderView,
  isOrderId,
  reconcileOrder,
  retryPayment,
} from "@/lib/orders";
import { normalizeKenyanPhone } from "@/lib/phone";
import { requireUser } from "@/lib/session";

// What the order page can ask for. Every action takes an order id and checks, in
// src/lib/orders.ts, that the order belongs to the signed-in user. The browser
// never says whether a payment succeeded: it can only ask the server to look.

const returnTo = (orderId: string) => `/account/orders/${orderId}`;

export type OrderSnapshot = {
  status: OrderStatus;
  payment: PaymentStatus | null;
} | null;

/**
 * The page's poll. Looks at the order, asks Daraja if the callback is late, ends
 * the order if its hold ran out, and reports where things stand. The page
 * re-renders itself when this differs from what it is showing.
 */
export async function refreshOrder(orderId: string): Promise<OrderSnapshot> {
  if (!isOrderId(orderId)) return null;
  const user = await requireUser(returnTo(orderId));

  if (!(await getOrderView(user.id, orderId))) return null;
  await reconcileOrder(orderId);

  const view = await getOrderView(user.id, orderId);
  return view ? { status: view.status, payment: view.payment?.status ?? null } : null;
}

export type RetryState = { message: string } | null;

/** A new M-Pesa prompt for an open order. */
export async function retryOrderPayment(
  _previous: RetryState,
  formData: FormData,
): Promise<RetryState> {
  const orderId = String(formData.get("orderId") ?? "");
  if (!isOrderId(orderId)) return { message: "This order could not be found." };
  const user = await requireUser(returnTo(orderId));

  const phone = normalizeKenyanPhone(formData.get("phone"));
  if (!phone) {
    return {
      message:
        "Enter a Safaricom number M-Pesa can reach, such as 0712 345 678.",
    };
  }

  const result = await retryPayment({ userId: user.id, orderId, phone });
  refresh();
  if (!result.ok) return { message: result.message };
  return result.notice ? { message: result.notice } : null;
}

export async function cancelOrderAction(formData: FormData): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "");
  if (!isOrderId(orderId)) return;
  const user = await requireUser(returnTo(orderId));
  await cancelOrder({ userId: user.id, orderId });
  refresh();
}

/** Orders paid within this long may take their items out of the bag. */
const SETTLE_WINDOW_MS = 15 * 60 * 1000;

/**
 * After a payment, takes what was bought out of the bag (and nothing else: the
 * customer may have added more while paying). Only a paid order, only just
 * after it was paid. Idempotent via an HttpOnly settled-orders cookie (session
 * storage alone is not enough across tabs).
 */
export async function settleBag(orderId: string): Promise<void> {
  if (!isOrderId(orderId)) return;
  const user = await requireUser(returnTo(orderId));

  if (await hasSettledBag(orderId)) return;

  const order = await getOrderView(user.id, orderId);
  if (
    !order ||
    order.status !== "paid" ||
    !order.paidAt ||
    Date.now() - order.paidAt.getTime() > SETTLE_WINDOW_MS
  ) {
    return;
  }

  const stored = await readBag();
  // Admins must not keep a bag; drop the whole cookie instead of settling lines.
  if (user.role === "admin") {
    if (stored.length > 0) await writeBag([]);
    await markBagSettled(orderId);
    return;
  }

  const bought = new Map(order.items.map((item) => [item.slug, item.quantity]));
  const remaining = stored
    .map((line) => ({
      slug: line.slug,
      quantity: line.quantity - (bought.get(line.slug) ?? 0),
    }))
    .filter((line) => line.quantity > 0);

  if (
    remaining.length !== stored.length ||
    remaining.some((line, i) => line.quantity !== stored[i].quantity)
  ) {
    await writeBag(remaining);
  }
  await markBagSettled(orderId);
}
