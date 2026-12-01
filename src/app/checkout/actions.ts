"use server";

import { redirect } from "next/navigation";

import { getBag } from "@/lib/bag";
import type { StockIssue } from "@/lib/order-model";
import { createCheckout } from "@/lib/orders";
import { normalizeKenyanPhone } from "@/lib/phone";
import { requireUser } from "@/lib/session";

// Starts a payment. The form sends a phone number and, as a guard only, the
// total the customer was shown. It sends no prices and no quantities: the lines
// come from the bag cookie, and prices and stock are read from the database
// inside the transaction that reserves them (src/lib/orders.ts).

export type CheckoutState = {
  message: string;
  field?: "phone";
  issues?: StockIssue[];
  /** Set when the problem is the bag itself, so the form can link back to it. */
  bag?: boolean;
  /** What the customer sees is out of date; the form refreshes the page. */
  refresh?: boolean;
} | null;

export async function startCheckout(
  _previous: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  // Checked here too: this action is a public endpoint whatever the page does.
  const user = await requireUser("/checkout");

  const phone = normalizeKenyanPhone(formData.get("phone"));
  if (!phone) {
    return {
      field: "phone",
      message:
        "Enter a Safaricom number M-Pesa can reach, such as 0712 345 678.",
    };
  }

  const bag = await getBag();
  if (bag.lines.some((line) => line.status === "sold-out")) {
    return {
      bag: true,
      message: "Remove the sold-out items from your bag to continue.",
    };
  }
  const lines = bag.lines
    .filter((line) => line.quantity > 0)
    .map((line) => ({ slug: line.slug, quantity: line.quantity }));

  // A guard against a price changing between the page and the click. Anything
  // else here only ever makes the server refuse.
  const shown = Number(formData.get("total"));
  const result = await createCheckout({
    userId: user.id,
    phone,
    lines,
    expectedTotalCents: Number.isSafeInteger(shown) ? shown : null,
  });

  if (!result.ok) {
    return {
      message: result.message,
      issues: result.issues,
      bag: result.reason === "stock" || result.reason === "empty",
      refresh: result.reason === "stock" || result.reason === "price-changed",
    };
  }

  redirect(`/account/orders/${result.orderId}`);
}
