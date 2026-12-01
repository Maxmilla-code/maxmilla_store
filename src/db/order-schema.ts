import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth-schema";
import { products } from "./catalog-schema";

// Orders, their payments and the raw M-Pesa callback log. The rules (statuses,
// transitions, result codes) are in src/lib/order-model.ts; the code that moves
// orders between statuses is in src/lib/orders.ts.
//
// Money is integer cents of a Kenyan shilling, like products.price_cents. M-Pesa
// is charged whole shillings (`payments.amount_kes`).

export const orderStatus = pgEnum("order_status", [
  // Stock is held for the customer; waiting for payment.
  "pending_payment",
  "paid",
  // The customer gave up. Stock released.
  "cancelled",
  // The hold ran out without payment. Stock released.
  "expired",
  // Money arrived after the hold ended and the stock was gone. Needs a person.
  "needs_refund",
]);

export const paymentStatus = pgEnum("payment_status", [
  // Row written; the STK Push request has not been answered yet.
  "initiated",
  // Safaricom accepted the push; waiting for the customer and the callback.
  "pending",
  "succeeded",
  "failed",
  // The customer declined the prompt.
  "cancelled",
  // The customer's phone did not answer in time.
  "timed_out",
]);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // What the customer sees ("Order 1042"). The uuid is the real identifier.
    number: integer("number")
      .notNull()
      .unique()
      .generatedAlwaysAsIdentity({ startWith: 1001 }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    status: orderStatus("status").notNull().default("pending_payment"),
    // Number the M-Pesa prompt goes to, as 2547XXXXXXXX.
    phone: text("phone").notNull(),
    // Sum of the items, cents. Shipping and tax are not charged yet.
    totalCents: integer("total_cents").notNull(),
    currency: text("currency").notNull().default("KES"),
    // End of the stock hold.
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    // Set once, when the held stock is given back. Guards against doing it twice.
    stockReleasedAt: timestamp("stock_released_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("orders_user_id_idx").on(table.userId),
    // One open order per customer, enforced here and not only in code.
    uniqueIndex("orders_one_open_per_user")
      .on(table.userId)
      .where(sql`${table.status} = 'pending_payment'`),
    check("orders_total_positive", sql`${table.totalCents} > 0`),
    check("orders_total_whole_shillings", sql`${table.totalCents} % 100 = 0`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    // Copied when the stock is reserved, so later catalogue edits never change
    // what the customer bought or paid.
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotalCents: integer("line_total_cents").notNull(),
  },
  (table) => [
    index("order_items_order_id_idx").on(table.orderId),
    check("order_items_quantity_positive", sql`${table.quantity} > 0`),
  ],
);

// One row per STK Push attempt. An order can have several (a retry after a
// failed or cancelled prompt).
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    status: paymentStatus("status").notNull().default("initiated"),
    // Whole shillings, exactly what the prompt asks for.
    amountKes: integer("amount_kes").notNull(),
    phone: text("phone").notNull(),
    merchantRequestId: text("merchant_request_id"),
    // Issued by Safaricom when the push is accepted. The callback is matched on
    // this, so only requests we made can change a payment.
    checkoutRequestId: text("checkout_request_id").unique(),
    mpesaReceiptNumber: text("mpesa_receipt_number").unique(),
    resultCode: integer("result_code"),
    resultDesc: text("result_desc"),
    // Throttles calls to the STK Query API.
    lastQueriedAt: timestamp("last_queried_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("payments_order_id_idx").on(table.orderId),
    // At most one live prompt per order: a double click cannot charge twice.
    uniqueIndex("payments_one_live_per_order")
      .on(table.orderId)
      .where(sql`${table.status} in ('initiated', 'pending')`),
    check("payments_amount_positive", sql`${table.amountKes} > 0`),
  ],
);

// Every callback that reaches us, exactly as received. It is the audit trail,
// and it holds callbacks that arrive before we have stored the request ids.
export const mpesaCallbacks = pgTable(
  "mpesa_callbacks",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    checkoutRequestId: text("checkout_request_id"),
    payload: jsonb("payload").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // What we did with it ("applied", "duplicate", "unknown-request", ...).
    outcome: text("outcome"),
  },
  (table) => [
    index("mpesa_callbacks_checkout_request_id_idx").on(
      table.checkoutRequestId,
    ),
  ],
);
