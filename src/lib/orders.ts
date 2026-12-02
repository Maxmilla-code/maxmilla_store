import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { updateTag } from "next/cache";

import { db } from "@/db";
import {
  mpesaCallbacks,
  orderItems,
  orders,
  payments,
  products,
  user,
} from "@/db/schema";
import { transaction, type Tx } from "@/db/tx";
import { MAX_LINE_QUANTITY, MAX_LINES, type StoredLine } from "@/lib/bag-model";
import { getMpesaConfig, stkPush, stkQuery } from "@/lib/mpesa";
import {
  callbackMatchesPayment,
  centsToKes,
  describePaymentFailure,
  holdExpiry,
  MAX_PAYMENT_ATTEMPTS,
  QUERY_AFTER_SECONDS,
  readResultCode,
  type OrderStatus,
  type ParsedCallback,
  type PaymentStatus,
  type ResultOutcome,
  type StockIssue,
} from "@/lib/order-model";

// Orders and payments. Everything that changes money or stock goes through this
// file, and every change is a compare-and-set (`UPDATE ... WHERE status = ...
// RETURNING`), so the same callback, poll or click applied twice changes things
// once. Nothing here trusts the browser: callers pass a slug and a quantity,
// never a price, and prices and stock are read from the database inside the
// transaction that reserves them.

const LIVE: PaymentStatus[] = ["initiated", "pending"];

/** A payment row with no Daraja ids after this long was never sent. */
const STALE_INITIATED_MS = 2 * 60 * 1000;

/** Prefixed on payments left `initiated` after an uncertain STK Push response. */
const UNCERTAIN_PUSH_DESC = "uncertain: no response from M-Pesa";

/** Late re-reserve failed because stock was gone — not a transient DB error. */
class StockShortfall extends Error {
  constructor() {
    super("stock shortfall");
  }
}

/** Catalogue pages cache stock; invalidate after reserve/release. */
function invalidateProductCaches(slugs: readonly string[]) {
  updateTag("products");
  for (const slug of slugs) {
    updateTag(`product:${slug}`);
  }
}

const ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isOrderId = (value: unknown): value is string =>
  typeof value === "string" && ORDER_ID.test(value);

function errorCode(error: unknown): string | undefined {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

const isUniqueViolation = (error: unknown) => errorCode(error) === "23505";

// ------------------------------------------------------------- releasing -----

/**
 * Ends an open order and gives its held stock back, once. Returns closed:false
 * when the order was no longer open (someone else got there first).
 */
async function closeOrder(
  tx: Tx,
  orderId: string,
  status: "cancelled" | "expired",
): Promise<{ closed: boolean; slugs: string[] }> {
  const [closed] = await tx
    .update(orders)
    .set({ status, stockReleasedAt: sql`now()` })
    .where(and(eq(orders.id, orderId), eq(orders.status, "pending_payment")))
    .returning({ id: orders.id });
  if (!closed) return { closed: false, slugs: [] };

  const items = await tx
    .select({
      productId: orderItems.productId,
      quantity: orderItems.quantity,
      slug: orderItems.slug,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId))
    .orderBy(asc(orderItems.productId));
  for (const item of items) {
    await tx
      .update(products)
      .set({ stockQuantity: sql`${products.stockQuantity} + ${item.quantity}` })
      .where(eq(products.id, item.productId));
  }

  // The prompt may still be on the customer's phone. We stop waiting for it;
  // if it is paid anyway, settlePayment handles the late success.
  await tx
    .update(payments)
    .set({
      status: status === "cancelled" ? "cancelled" : "timed_out",
      resultDesc: status === "cancelled" ? "order cancelled" : "hold expired",
    })
    .where(and(eq(payments.orderId, orderId), inArray(payments.status, LIVE)));

  return { closed: true, slugs: items.map((item) => item.slug) };
}

// ------------------------------------------------------------- checkout -----

export type CheckoutResult =
  | {
      ok: true;
      orderId: string;
      /** Set when the order exists but the prompt could not be sent. */
      notice: string | null;
    }
  | {
      ok: false;
      reason: "empty" | "not-configured" | "stock" | "price-changed" | "error";
      message: string;
      issues?: StockIssue[];
    };

class Refusal extends Error {
  constructor(
    readonly result: Extract<CheckoutResult, { ok: false }>,
  ) {
    super(result.reason);
  }
}

const isRefusal = (error: unknown): error is Refusal => {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth++) {
    if (current instanceof Refusal) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
};

const unwrapRefusal = (error: unknown): Refusal => {
  let current: unknown = error;
  while (!(current instanceof Refusal)) {
    current = (current as { cause?: unknown }).cause;
  }
  return current;
};

/** The customer's order that is waiting for payment, if they have one. */
export async function getOpenOrder(
  userId: string,
): Promise<{ id: string; number: number } | null> {
  const [open] = await db
    .select({ id: orders.id, number: orders.number })
    .from(orders)
    .where(and(eq(orders.userId, userId), eq(orders.status, "pending_payment")))
    .limit(1);
  return open ?? null;
}

/** Whether the M-Pesa variables are set; safe to call from pages. */
export const paymentsConfigured = () => getMpesaConfig().ok;

/**
 * Turns the bag into an order and asks M-Pesa for the money.
 *
 * In one transaction: re-check and reserve the stock (a conditional UPDATE, so
 * two buyers cannot both take the last unit), copy the live prices into the
 * order, and write the first payment attempt. Then, outside the transaction,
 * the STK Push goes to Safaricom. `expectedTotalCents` is only a guard: if the
 * live total differs from what the customer was shown, nothing is reserved.
 */
export async function createCheckout(input: {
  userId: string;
  phone: string;
  lines: readonly StoredLine[];
  expectedTotalCents?: number | null;
}): Promise<CheckoutResult> {
  const { userId, phone } = input;

  if (
    input.lines.length === 0 ||
    input.lines.length > MAX_LINES ||
    input.lines.some(
      (line) =>
        !Number.isInteger(line.quantity) ||
        line.quantity < 1 ||
        line.quantity > MAX_LINE_QUANTITY,
    )
  ) {
    return { ok: false, reason: "empty", message: "Your bag is empty." };
  }

  if (!paymentsConfigured()) {
    return {
      ok: false,
      reason: "not-configured",
      message: "Payments are not available right now.",
    };
  }

  // Housekeeping first, so stock held by abandoned orders is free to buy.
  await sweepExpiredOrders();

  // Same order every time, so two checkouts cannot lock rows in opposite order.
  const lines = [...input.lines].sort((a, b) =>
    a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0,
  );

  type Created =
    | { kind: "existing"; orderId: string; releasedSlugs: string[] }
    | {
        kind: "created";
        orderId: string;
        paymentId: string;
        slugs: string[];
        releasedSlugs: string[];
      };

  let created: Created;
  try {
    created = await transaction(async (tx): Promise<Created> => {
      let releasedSlugs: string[] = [];
      // An open order from before: keep it if its prompt is live, else rebuild
      // from the current bag.
      const [open] = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(and(eq(orders.userId, userId), eq(orders.status, "pending_payment")))
        .for("update");
      if (open) {
        const [live] = await tx
          .select({ id: payments.id })
          .from(payments)
          .where(and(eq(payments.orderId, open.id), inArray(payments.status, LIVE)))
          .limit(1);
        if (live) {
          return { kind: "existing", orderId: open.id, releasedSlugs: [] };
        }
        const released = await closeOrder(tx, open.id, "cancelled");
        releasedSlugs = released.slugs;
      }

      const reserved: {
        id: number;
        slug: string;
        name: string;
        priceCents: number;
        quantity: number;
      }[] = [];
      const issues: StockIssue[] = [];

      for (const line of lines) {
        const [row] = await tx
          .update(products)
          .set({
            stockQuantity: sql`${products.stockQuantity} - ${line.quantity}`,
          })
          .where(
            and(
              eq(products.slug, line.slug),
              gte(products.stockQuantity, line.quantity),
            ),
          )
          .returning({
            id: products.id,
            slug: products.slug,
            name: products.name,
            priceCents: products.priceCents,
          });
        if (row) {
          reserved.push({ ...row, quantity: line.quantity });
          continue;
        }
        const [product] = await tx
          .select({ name: products.name, stock: products.stockQuantity })
          .from(products)
          .where(eq(products.slug, line.slug));
        issues.push(
          product
            ? {
                slug: line.slug,
                name: product.name,
                available: Math.max(0, product.stock),
                reason: product.stock <= 0 ? "sold-out" : "short",
              }
            : {
                slug: line.slug,
                name: line.slug,
                available: 0,
                reason: "unavailable",
              },
        );
      }

      if (issues.length > 0) {
        // Rolls back every reservation made above.
        throw new Refusal({
          ok: false,
          reason: "stock",
          message: "Some items in your bag are no longer available as chosen.",
          issues,
        });
      }

      const totalCents = reserved.reduce(
        (sum, item) => sum + item.priceCents * item.quantity,
        0,
      );
      const amountKes = centsToKes(totalCents);
      if (amountKes === null) {
        throw new Refusal({
          ok: false,
          reason: "error",
          message: "We could not work out the total for this order.",
        });
      }
      if (
        typeof input.expectedTotalCents === "number" &&
        input.expectedTotalCents !== totalCents
      ) {
        throw new Refusal({
          ok: false,
          reason: "price-changed",
          message: "Prices changed while you were checking out. Review the new total.",
        });
      }

      const now = new Date();
      const [order] = await tx
        .insert(orders)
        .values({
          userId,
          phone,
          totalCents,
          expiresAt: holdExpiry(now),
        })
        .returning({ id: orders.id });

      await tx.insert(orderItems).values(
        reserved.map((item) => ({
          orderId: order.id,
          productId: item.id,
          slug: item.slug,
          name: item.name,
          unitPriceCents: item.priceCents,
          quantity: item.quantity,
          lineTotalCents: item.priceCents * item.quantity,
        })),
      );

      const [payment] = await tx
        .insert(payments)
        .values({ orderId: order.id, amountKes, phone })
        .returning({ id: payments.id });

      return {
        kind: "created",
        orderId: order.id,
        paymentId: payment.id,
        slugs: reserved.map((item) => item.slug),
        releasedSlugs,
      };
    });
  } catch (error) {
    if (isRefusal(error)) return unwrapRefusal(error).result;

    if (isUniqueViolation(error)) {
      // A double submit won the race to create the open order.
      const [open] = await db
        .select({ id: orders.id })
        .from(orders)
        .where(and(eq(orders.userId, userId), eq(orders.status, "pending_payment")))
        .limit(1);
      if (open) return { ok: true, orderId: open.id, notice: null };
    }

    console.error("Checkout failed", error instanceof Error ? error.name : "unknown");
    return {
      ok: false,
      reason: "error",
      message: "Something went wrong starting your payment. Nothing was charged.",
    };
  }

  if (created.releasedSlugs.length > 0) {
    invalidateProductCaches(created.releasedSlugs);
  }

  if (created.kind === "existing") {
    return { ok: true, orderId: created.orderId, notice: null };
  }

  invalidateProductCaches(created.slugs);

  const sent = await dispatchPayment(created.paymentId);
  return {
    ok: true,
    orderId: created.orderId,
    notice: sent.ok ? null : sent.message,
  };
}

// ------------------------------------------------------------- payments -----

type Dispatch = { ok: true } | { ok: false; message: string };

/** Sends the STK Push for a payment row and records Safaricom's answer. */
async function dispatchPayment(paymentId: string): Promise<Dispatch> {
  const [payment] = await db
    .select({
      id: payments.id,
      amountKes: payments.amountKes,
      phone: payments.phone,
      orderNumber: orders.number,
    })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(and(eq(payments.id, paymentId), eq(payments.status, "initiated")));
  if (!payment) return { ok: false, message: "This payment is no longer waiting." };

  const configured = getMpesaConfig();
  const failMessage = "The payment request could not be sent. Please try again.";

  if (!configured.ok) {
    await db
      .update(payments)
      .set({ status: "failed", resultDesc: "not configured" })
      .where(and(eq(payments.id, paymentId), eq(payments.status, "initiated")));
    return { ok: false, message: failMessage };
  }

  const pushed = await stkPush(configured.config, {
    amountKes: payment.amountKes,
    phone: payment.phone,
    accountReference: `ORDER${payment.orderNumber}`,
  });

  if (!pushed.ok) {
    if (pushed.reason === "uncertain") {
      // Daraja may still have accepted the push. Keep `initiated` so we do not
      // claim "never sent", and so a later cancel still leaves room for ops.
      await db
        .update(payments)
        .set({ resultDesc: UNCERTAIN_PUSH_DESC })
        .where(and(eq(payments.id, paymentId), eq(payments.status, "initiated")));
      return { ok: false, message: pushed.message };
    }
    await db
      .update(payments)
      .set({ status: "failed", resultDesc: pushed.message.slice(0, 300) })
      .where(and(eq(payments.id, paymentId), eq(payments.status, "initiated")));
    return { ok: false, message: pushed.message };
  }

  const [pending] = await db
    .update(payments)
    .set({
      status: "pending",
      merchantRequestId: pushed.merchantRequestId,
      checkoutRequestId: pushed.checkoutRequestId,
    })
    .where(and(eq(payments.id, paymentId), eq(payments.status, "initiated")))
    .returning({ id: payments.id });
  if (pending) return { ok: true };

  // Order was closed while Daraja accepted the push. Still store the ids so a
  // late callback / STK Query can match this payment (late-success path).
  const [stored] = await db
    .update(payments)
    .set({
      merchantRequestId: pushed.merchantRequestId,
      checkoutRequestId: pushed.checkoutRequestId,
    })
    .where(
      and(eq(payments.id, paymentId), isNull(payments.checkoutRequestId)),
    )
    .returning({ id: payments.id });
  if (!stored) {
    console.error("STK Push accepted but CheckoutRequestID was not stored", {
      paymentId,
    });
  }
  return { ok: false, message: "This payment is no longer waiting." };
}

export type RetryResult =
  | { ok: true; notice: string | null }
  | { ok: false; message: string };

/** A new prompt for an open order whose last attempt failed or was declined. */
export async function retryPayment(input: {
  userId: string;
  orderId: string;
  phone: string;
}): Promise<RetryResult> {
  if (!isOrderId(input.orderId) || !paymentsConfigured()) {
    return { ok: false, message: "Payments are not available right now." };
  }

  class Stop extends Error {}
  let paymentId: string;
  try {
    paymentId = await transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.id, input.orderId), eq(orders.userId, input.userId)))
        .for("update");
      if (!order || order.status !== "pending_payment") {
        throw new Stop("This order is no longer open.");
      }
      if (order.expiresAt.getTime() <= Date.now()) {
        throw new Stop("This order has expired. Start again from your bag.");
      }
      const [live] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.orderId, order.id), inArray(payments.status, LIVE)))
        .limit(1);
      if (live) throw new Stop("A payment request is already waiting on your phone.");

      const [{ attempts }] = await tx
        .select({ attempts: count() })
        .from(payments)
        .where(eq(payments.orderId, order.id));
      if (attempts >= MAX_PAYMENT_ATTEMPTS) {
        throw new Stop("Too many payment attempts. Start again from your bag.");
      }

      const amountKes = centsToKes(order.totalCents);
      if (amountKes === null) throw new Stop("This order cannot be paid.");

      await tx
        .update(orders)
        .set({ phone: input.phone })
        .where(eq(orders.id, order.id));
      const [payment] = await tx
        .insert(payments)
        .values({ orderId: order.id, amountKes, phone: input.phone })
        .returning({ id: payments.id });
      return payment.id;
    });
  } catch (error) {
    let current: unknown = error;
    while (current && !(current instanceof Stop)) {
      current = (current as { cause?: unknown }).cause;
    }
    if (current instanceof Stop) return { ok: false, message: current.message };
    if (isUniqueViolation(error)) {
      return { ok: false, message: "A payment request is already waiting on your phone." };
    }
    console.error("Retry failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, message: "Something went wrong. Nothing was charged." };
  }

  const sent = await dispatchPayment(paymentId);
  return { ok: true, notice: sent.ok ? null : sent.message };
}

/** The customer gives up on an open order; stock goes back. */
export async function cancelOrder(input: {
  userId: string;
  orderId: string;
}): Promise<boolean> {
  if (!isOrderId(input.orderId)) return false;
  const result = await transaction(async (tx) => {
    const [order] = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.id, input.orderId), eq(orders.userId, input.userId)))
      .for("update");
    if (!order) return { closed: false, slugs: [] as string[] };
    return closeOrder(tx, order.id, "cancelled");
  });
  if (result.closed) invalidateProductCaches(result.slugs);
  return result.closed;
}

type Detail = {
  resultCode: number | null;
  resultDesc: string | null;
  receipt: string | null;
};

export type Settled =
  | "applied"
  | "duplicate"
  | "paid"
  | "paid-late"
  | "needs-refund"
  | "paid-twice"
  | "receipt-conflict";

/**
 * Records how a payment attempt ended. Safe to call any number of times with
 * the same answer: only the first call changes anything.
 */
export async function settlePayment(
  paymentId: string,
  outcome: Exclude<ResultOutcome, "pending">,
  detail: Detail,
): Promise<Settled> {
  if (outcome !== "succeeded") {
    const [row] = await db
      .update(payments)
      .set({
        status: outcome,
        resultCode: detail.resultCode,
        resultDesc: detail.resultDesc,
      })
      .where(and(eq(payments.id, paymentId), inArray(payments.status, LIVE)))
      .returning({ id: payments.id });
    return row ? "applied" : "duplicate";
  }

  try {
    const result = await transaction(
      async (tx): Promise<{ settled: Settled; lateSlugs: string[] }> => {
        // A success is accepted while the attempt is live, and also after we gave
        // up on it ourselves (no result code from M-Pesa yet).
        const [paid] = await tx
          .update(payments)
          .set({
            status: "succeeded",
            resultCode: 0,
            resultDesc: detail.resultDesc,
            mpesaReceiptNumber: detail.receipt,
          })
          .where(
            and(
              eq(payments.id, paymentId),
              ne(payments.status, "succeeded"),
              or(inArray(payments.status, LIVE), isNull(payments.resultCode)),
            ),
          )
          .returning({ orderId: payments.orderId });

        if (!paid) {
          // Already settled. A later callback may still carry the receipt number.
          if (detail.receipt) {
            await tx
              .update(payments)
              .set({ mpesaReceiptNumber: detail.receipt })
              .where(
                and(
                  eq(payments.id, paymentId),
                  eq(payments.status, "succeeded"),
                  isNull(payments.mpesaReceiptNumber),
                ),
              );
          }
          return { settled: "duplicate", lateSlugs: [] };
        }

        const [order] = await tx
          .update(orders)
          .set({ status: "paid", paidAt: sql`now()` })
          .where(
            and(
              eq(orders.id, paid.orderId),
              eq(orders.status, "pending_payment"),
            ),
          )
          .returning({ id: orders.id });
        if (order) return { settled: "paid", lateSlugs: [] };

        const [current] = await tx
          .select({ status: orders.status })
          .from(orders)
          .where(eq(orders.id, paid.orderId));

        if (current?.status === "paid") {
          // Two attempts for one order both succeeded. Needs a refund by hand.
          console.error("Order paid twice", {
            orderId: paid.orderId,
            paymentId,
          });
          return { settled: "paid-twice", lateSlugs: [] };
        }

        // The hold ended before the money arrived. Take the stock back if it is
        // still there; otherwise the order waits for a person.
        try {
          const items = await tx
            .select({
              productId: orderItems.productId,
              quantity: orderItems.quantity,
              slug: orderItems.slug,
            })
            .from(orderItems)
            .where(eq(orderItems.orderId, paid.orderId))
            .orderBy(asc(orderItems.productId));

          await tx.transaction(async (inner) => {
            for (const item of items) {
              const [taken] = await inner
                .update(products)
                .set({
                  stockQuantity: sql`${products.stockQuantity} - ${item.quantity}`,
                })
                .where(
                  and(
                    eq(products.id, item.productId),
                    gte(products.stockQuantity, item.quantity),
                  ),
                )
                .returning({ id: products.id });
              if (!taken) throw new StockShortfall();
            }
            await inner
              .update(orders)
              .set({
                status: "paid",
                paidAt: sql`now()`,
                stockReleasedAt: null,
              })
              .where(eq(orders.id, paid.orderId));
          });
          return {
            settled: "paid-late",
            lateSlugs: items.map((item) => item.slug),
          };
        } catch (error) {
          if (!(error instanceof StockShortfall)) throw error;
          await tx
            .update(orders)
            .set({ status: "needs_refund", paidAt: sql`now()` })
            .where(eq(orders.id, paid.orderId));
          console.error("Late payment, stock gone", { orderId: paid.orderId });
          return { settled: "needs-refund", lateSlugs: [] };
        }
      },
    );
    if (result.settled === "paid-late" && result.lateSlugs.length > 0) {
      invalidateProductCaches(result.lateSlugs);
    }
    return result.settled;
  } catch (error) {
    if (isUniqueViolation(error)) {
      // The receipt number belongs to another payment: not ours to believe.
      console.error("Receipt number already used", { paymentId });
      return "receipt-conflict";
    }
    throw error;
  }
}

// ----------------------------------------------------------- reconciling -----

/** At most one STK Query per payment per `minSeconds`, across all servers. */
async function claimQuery(paymentId: string, minSeconds: number) {
  const [row] = await db
    .update(payments)
    .set({ lastQueriedAt: sql`now()` })
    .where(
      and(
        eq(payments.id, paymentId),
        eq(payments.status, "pending"),
        or(
          isNull(payments.lastQueriedAt),
          lt(
            payments.lastQueriedAt,
            sql`now() - make_interval(secs => ${minSeconds})`,
          ),
        ),
      ),
    )
    .returning({ id: payments.id });
  return Boolean(row);
}

/** Asks Daraja how a payment ended and records the answer if it has ended. */
async function queryAndSettle(payment: {
  id: string;
  checkoutRequestId: string;
}): Promise<void> {
  const configured = getMpesaConfig();
  if (!configured.ok) return;
  const result = await stkQuery(configured.config, payment.checkoutRequestId);
  if (result.state !== "answered" || result.outcome === "pending") return;
  await settlePayment(payment.id, result.outcome, {
    resultCode: result.resultCode,
    resultDesc: result.resultDesc,
    receipt: null,
  });
}

/**
 * Brings one open order up to date: settles a prompt whose callback is late
 * (STK Query), gives up on a request that was never sent, and ends the order
 * when its hold has run out. Called when the customer looks at the order and
 * from the sweep; safe to call at any time and any number of times.
 */
export async function reconcileOrder(orderId: string): Promise<void> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order || order.status !== "pending_payment") return;

  const now = Date.now();
  const expired = order.expiresAt.getTime() <= now;

  const [live] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.orderId, orderId), inArray(payments.status, LIVE)))
    .orderBy(desc(payments.createdAt))
    .limit(1);

  if (live?.status === "initiated" && now - live.createdAt.getTime() > STALE_INITIATED_MS) {
    const uncertain =
      typeof live.resultDesc === "string" &&
      live.resultDesc.startsWith("uncertain:");
    // Uncertain pushes may still be live at Daraja; wait for hold expiry rather
    // than claiming "never sent" and orphaning a possible callback id later.
    if (!uncertain) {
      await settlePayment(live.id, "failed", {
        resultCode: null,
        resultDesc: "request never sent",
        receipt: null,
      });
    }
  }

  if (live?.status === "pending" && live.checkoutRequestId) {
    const age = (now - live.createdAt.getTime()) / 1000;
    if (expired || age >= QUERY_AFTER_SECONDS) {
      if (await claimQuery(live.id, expired ? 5 : QUERY_AFTER_SECONDS)) {
        await queryAndSettle({
          id: live.id,
          checkoutRequestId: live.checkoutRequestId,
        });
      }
    }
  }

  if (expired) {
    // A no-op if the query above just found the order paid.
    const released = await transaction((tx) =>
      closeOrder(tx, orderId, "expired"),
    );
    if (released.closed) invalidateProductCaches(released.slugs);
  }
}

/** Ends every open order whose hold has run out. Cheap when there are none. */
export async function sweepExpiredOrders(limit = 25): Promise<void> {
  const due = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "pending_payment"), lt(orders.expiresAt, sql`now()`)))
    .limit(limit);
  for (const { id } of due) {
    try {
      await reconcileOrder(id);
    } catch (error) {
      console.error("Sweep failed", error instanceof Error ? error.name : "unknown");
    }
  }
}

// -------------------------------------------------------------- callback -----

/**
 * Handles one callback from Safaricom. The route has already checked the secret
 * in the URL; this checks that the request id is one we issued, that the amount
 * is the amount we asked for, and, before believing a success, asks Daraja
 * directly. Returns what was done, which is also written to the log row.
 */
export async function handleCallback(
  parsed: ParsedCallback | null,
  raw: unknown,
): Promise<string> {
  const [row] = await db
    .insert(mpesaCallbacks)
    .values({
      checkoutRequestId: parsed?.checkoutRequestId ?? null,
      // The column is NOT NULL: a body that was valid JSON "null" still lands.
      payload: raw ?? {},
    })
    .returning({ id: mpesaCallbacks.id });

  const outcome = await applyCallback(parsed);

  await db
    .update(mpesaCallbacks)
    .set({ outcome })
    .where(eq(mpesaCallbacks.id, row.id));
  return outcome;
}

async function applyCallback(parsed: ParsedCallback | null): Promise<string> {
  if (!parsed) return "malformed";

  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.checkoutRequestId, parsed.checkoutRequestId));
  if (!payment) return "unknown-request";

  const reading = readResultCode(parsed.resultCode);
  if (reading.outcome === "pending") return "still-processing";

  if (reading.outcome !== "succeeded") {
    const settled = await settlePayment(payment.id, reading.outcome, {
      resultCode: parsed.resultCode,
      resultDesc: parsed.resultDesc,
      receipt: null,
    });
    return settled;
  }

  if (!callbackMatchesPayment(parsed, payment)) {
    console.error("Callback does not match payment", { paymentId: payment.id });
    return "rejected-mismatch";
  }

  const configured = getMpesaConfig();
  if (!configured.ok) return "unconfirmed";

  // Safaricom's callback is not signed. Ask Safaricom directly before paying out.
  const confirmed = await stkQuery(configured.config, parsed.checkoutRequestId);
  if (confirmed.state !== "answered") return "unconfirmed";
  if (confirmed.outcome !== "succeeded") {
    console.error("Callback contradicted by query", { paymentId: payment.id });
    return "rejected-contradicted";
  }

  return settlePayment(payment.id, "succeeded", {
    resultCode: 0,
    resultDesc: parsed.resultDesc,
    receipt: parsed.receipt,
  });
}

// ------------------------------------------------------------------ views -----

export type OrderView = {
  id: string;
  number: number;
  status: OrderStatus;
  totalCents: number;
  phone: string;
  createdAt: Date;
  expiresAt: Date;
  paidAt: Date | null;
  items: {
    slug: string;
    name: string;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
  }[];
  payment: {
    status: PaymentStatus;
    receipt: string | null;
    /** Why the last attempt did not succeed, for the customer. */
    failure: string | null;
  } | null;
  canRetry: boolean;
  /** Payment prompts that can still be sent for this order. */
  attemptsLeft: number;
  /** The stock hold has run out (the order may not be closed yet). */
  expired: boolean;
};

export type OrderSummary = {
  id: string;
  number: number;
  status: OrderStatus;
  totalCents: number;
  createdAt: Date;
  paidAt: Date | null;
  itemCount: number;
  itemNames: string[];
};

/** The customer's recent orders, newest first. Reads only. */
export async function getUserOrders(
  userId: string,
  limit = 50,
): Promise<OrderSummary[]> {
  const rows = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      totalCents: orders.totalCents,
      createdAt: orders.createdAt,
      paidAt: orders.paidAt,
    })
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt))
    .limit(limit);

  if (rows.length === 0) return [];

  const items = await db
    .select({
      orderId: orderItems.orderId,
      name: orderItems.name,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(
      inArray(
        orderItems.orderId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(orderItems.id));

  const byOrder = new Map<string, { count: number; names: string[] }>();
  for (const item of items) {
    const entry = byOrder.get(item.orderId) ?? { count: 0, names: [] };
    entry.count += item.quantity;
    entry.names.push(item.name);
    byOrder.set(item.orderId, entry);
  }

  return rows.map((row) => {
    const summary = byOrder.get(row.id);
    return {
      ...row,
      itemCount: summary?.count ?? 0,
      itemNames: summary?.names ?? [],
    };
  });
}

/** An order, only if it belongs to this user. Reads only; see reconcileOrder. */
export async function getOrderView(
  userId: string,
  orderId: string,
): Promise<OrderView | null> {
  if (!isOrderId(orderId)) return null;

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)));
  if (!order) return null;

  const [items, attempts] = await Promise.all([
    db
      .select({
        slug: orderItems.slug,
        name: orderItems.name,
        quantity: orderItems.quantity,
        unitPriceCents: orderItems.unitPriceCents,
        lineTotalCents: orderItems.lineTotalCents,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.id)),
    db
      .select()
      .from(payments)
      .where(eq(payments.orderId, order.id))
      .orderBy(desc(payments.createdAt)),
  ]);

  const latest = attempts[0] ?? null;
  const live = attempts.some((attempt) => LIVE.includes(attempt.status));
  const expired = order.expiresAt.getTime() <= Date.now();

  return {
    id: order.id,
    number: order.number,
    status: order.status,
    totalCents: order.totalCents,
    phone: order.phone,
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    paidAt: order.paidAt,
    items,
    payment: latest
      ? {
          status: latest.status,
          receipt: latest.mpesaReceiptNumber,
          failure: describePaymentFailure(
            latest.status,
            latest.resultCode,
            latest.resultDesc,
          ),
        }
      : null,
    expired,
    attemptsLeft: Math.max(0, MAX_PAYMENT_ATTEMPTS - attempts.length),
    canRetry:
      order.status === "pending_payment" &&
      !expired &&
      !live &&
      attempts.length < MAX_PAYMENT_ATTEMPTS,
  };
}

// ------------------------------------------------------------ admin views -----

export type AdminOrderSummary = OrderSummary & {
  customerName: string;
  customerEmail: string;
};

export type AdminOrderView = OrderView & {
  customer: { id: string; name: string; email: string };
};

/** All customers' orders, newest first. Admin gate is at the page. */
export async function listAllOrders(limit = 100): Promise<AdminOrderSummary[]> {
  const rows = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      totalCents: orders.totalCents,
      createdAt: orders.createdAt,
      paidAt: orders.paidAt,
      customerName: user.name,
      customerEmail: user.email,
    })
    .from(orders)
    .innerJoin(user, eq(user.id, orders.userId))
    .orderBy(desc(orders.createdAt))
    .limit(limit);

  if (rows.length === 0) return [];

  const items = await db
    .select({
      orderId: orderItems.orderId,
      name: orderItems.name,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(
      inArray(
        orderItems.orderId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(orderItems.id));

  const byOrder = new Map<string, { count: number; names: string[] }>();
  for (const item of items) {
    const entry = byOrder.get(item.orderId) ?? { count: 0, names: [] };
    entry.count += item.quantity;
    entry.names.push(item.name);
    byOrder.set(item.orderId, entry);
  }

  return rows.map((row) => {
    const summary = byOrder.get(row.id);
    return {
      id: row.id,
      number: row.number,
      status: row.status,
      totalCents: row.totalCents,
      createdAt: row.createdAt,
      paidAt: row.paidAt,
      customerName: row.customerName,
      customerEmail: row.customerEmail,
      itemCount: summary?.count ?? 0,
      itemNames: summary?.names ?? [],
    };
  });
}

/** Any order by id for admin detail. No ownership filter. */
export async function getAdminOrderView(
  orderId: string,
): Promise<AdminOrderView | null> {
  if (!isOrderId(orderId)) return null;

  const [row] = await db
    .select({
      order: orders,
      customerId: user.id,
      customerName: user.name,
      customerEmail: user.email,
    })
    .from(orders)
    .innerJoin(user, eq(user.id, orders.userId))
    .where(eq(orders.id, orderId));
  if (!row) return null;

  const order = row.order;
  const [items, attempts] = await Promise.all([
    db
      .select({
        slug: orderItems.slug,
        name: orderItems.name,
        quantity: orderItems.quantity,
        unitPriceCents: orderItems.unitPriceCents,
        lineTotalCents: orderItems.lineTotalCents,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.id)),
    db
      .select()
      .from(payments)
      .where(eq(payments.orderId, order.id))
      .orderBy(desc(payments.createdAt)),
  ]);

  const latest = attempts[0] ?? null;
  const live = attempts.some((attempt) => LIVE.includes(attempt.status));
  const expired = order.expiresAt.getTime() <= Date.now();

  return {
    id: order.id,
    number: order.number,
    status: order.status,
    totalCents: order.totalCents,
    phone: order.phone,
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    paidAt: order.paidAt,
    items,
    payment: latest
      ? {
          status: latest.status,
          receipt: latest.mpesaReceiptNumber,
          failure: describePaymentFailure(
            latest.status,
            latest.resultCode,
            latest.resultDesc,
          ),
        }
      : null,
    expired,
    attemptsLeft: Math.max(0, MAX_PAYMENT_ATTEMPTS - attempts.length),
    canRetry:
      order.status === "pending_payment" &&
      !expired &&
      !live &&
      attempts.length < MAX_PAYMENT_ATTEMPTS,
    customer: {
      id: row.customerId,
      name: row.customerName,
      email: row.customerEmail,
    },
  };
}
