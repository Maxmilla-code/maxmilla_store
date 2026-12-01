import type { orderStatus, paymentStatus } from "@/db/order-schema";

// Orders and payments as pure rules: no database, no network. src/lib/orders.ts
// applies them; src/lib/mpesa.ts talks to Daraja. Everything that arrives from
// M-Pesa is untrusted input and is read defensively here.

export type OrderStatus = (typeof orderStatus.enumValues)[number];
export type PaymentStatus = (typeof paymentStatus.enumValues)[number];

/** How long stock is held for an unpaid order. */
export const HOLD_MINUTES = 10;
/** STK Push attempts per order, so a bad number cannot spam prompts. */
export const MAX_PAYMENT_ATTEMPTS = 3;
/** Wait before the first status check against Daraja, and between checks. */
export const QUERY_AFTER_SECONDS = 20;

export const holdExpiry = (now: Date) =>
  new Date(now.getTime() + HOLD_MINUTES * 60_000);

// ---------------------------------------------------------------- money -----

/**
 * Cents to the whole shillings M-Pesa charges. Null when the total is not a
 * positive whole number of shillings, which the database also refuses to store.
 */
export function centsToKes(cents: number): number | null {
  if (!Number.isInteger(cents) || cents <= 0 || cents % 100 !== 0) return null;
  return cents / 100;
}

// ------------------------------------------------------------- statuses -----

/** A payment still waiting for an answer. Only one can exist per order. */
export const isLivePayment = (status: PaymentStatus) =>
  status === "initiated" || status === "pending";

/** Statuses an order's stock is still held in. */
export const isOpenOrder = (status: OrderStatus) => status === "pending_payment";

export const orderStatusLabel: Record<OrderStatus, string> = {
  pending_payment: "Waiting for payment",
  paid: "Paid",
  cancelled: "Cancelled",
  expired: "Expired",
  needs_refund: "Payment received, order needs attention",
};

/** A bag line that could not be reserved, and why. */
export type StockIssue = {
  slug: string;
  name: string;
  available: number;
  reason: "sold-out" | "short" | "unavailable";
};

// -------------------------------------------------------------- results -----

export type ResultOutcome =
  | "succeeded"
  | "pending"
  | "cancelled"
  | "timed_out"
  | "failed";

export type ResultReading = {
  outcome: ResultOutcome;
  /** Safe to show to the customer. */
  message: string;
};

/**
 * What a Daraja ResultCode means. Unknown non-zero codes count as failures; the
 * raw code and description are stored on the payment either way.
 */
export function readResultCode(code: number): ResultReading {
  switch (code) {
    case 0:
      return { outcome: "succeeded", message: "Payment received." };
    case 1032:
      return {
        outcome: "cancelled",
        message: "You cancelled the M-Pesa request.",
      };
    case 1037:
    case 1019:
      return {
        outcome: "timed_out",
        message:
          "The M-Pesa request timed out before you entered your PIN. Check your phone and try again.",
      };
    case 4999:
      return {
        outcome: "pending",
        message: "Your payment is still being processed.",
      };
    case 1:
      return {
        outcome: "failed",
        message: "Your M-Pesa balance is too low to complete this payment.",
      };
    case 2001:
      return {
        outcome: "failed",
        message: "The M-Pesa PIN was wrong. Try again.",
      };
    case 1001:
      return {
        outcome: "failed",
        message:
          "Another M-Pesa request is in progress on this number. Wait a moment and try again.",
      };
    default:
      return {
        outcome: "failed",
        message: "The M-Pesa payment did not go through. Please try again.",
      };
  }
}

const INTERNAL_FAILURE_DESCS = new Set([
  "not configured",
  "request not accepted",
  "request never sent",
  "order cancelled",
  "hold expired",
]);

/**
 * What to tell the customer about a payment attempt that did not succeed.
 * A stored `resultCode` came from M-Pesa; without one we ended the attempt
 * ourselves (the request could not be sent, or the hold ran out).
 */
export function describePaymentFailure(
  status: PaymentStatus,
  resultCode: number | null,
  resultDesc?: string | null,
): string | null {
  if (status === "succeeded" || isLivePayment(status)) return null;
  if (resultCode !== null) return readResultCode(resultCode).message;
  if (status === "timed_out") return readResultCode(1037).message;
  if (status === "cancelled") return "The payment request was cancelled.";
  if (resultDesc && !INTERNAL_FAILURE_DESCS.has(resultDesc)) {
    return resultDesc;
  }
  return "The payment request could not be sent. Please try again.";
}

// ------------------------------------------------------------- callback -----

export type ParsedCallback = {
  merchantRequestId: string | null;
  checkoutRequestId: string;
  resultCode: number;
  resultDesc: string;
  /** From the metadata of a successful payment. */
  amount: number | null;
  receipt: string | null;
  phone: string | null;
};

const MAX_TEXT = 300;

const text = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 && value.length <= MAX_TEXT
    ? value
    : null;

/**
 * Reads the body Daraja posts to the callback URL. Anything that is not the
 * documented shape gives null; unexpected extras are ignored.
 *
 *   { Body: { stkCallback: { MerchantRequestID, CheckoutRequestID, ResultCode,
 *     ResultDesc, CallbackMetadata: { Item: [{ Name, Value }, ...] } } } }
 */
export function parseCallback(body: unknown): ParsedCallback | null {
  if (typeof body !== "object" || body === null) return null;
  const inner = (body as { Body?: unknown }).Body;
  if (typeof inner !== "object" || inner === null) return null;
  const callback = (inner as { stkCallback?: unknown }).stkCallback;
  if (typeof callback !== "object" || callback === null) return null;

  const raw = callback as Record<string, unknown>;

  const checkoutRequestId = text(raw.CheckoutRequestID);
  if (!checkoutRequestId) return null;

  // Daraja sends the code as a number, but be lenient about "0".
  const code =
    typeof raw.ResultCode === "string" && /^\d{1,6}$/.test(raw.ResultCode)
      ? Number(raw.ResultCode)
      : raw.ResultCode;
  if (typeof code !== "number" || !Number.isInteger(code)) return null;

  let amount: number | null = null;
  let receipt: string | null = null;
  let phone: string | null = null;

  const metadata = raw.CallbackMetadata;
  const items =
    typeof metadata === "object" && metadata !== null
      ? (metadata as { Item?: unknown }).Item
      : undefined;

  if (Array.isArray(items)) {
    for (const item of items.slice(0, 20)) {
      if (typeof item !== "object" || item === null) continue;
      const { Name, Value } = item as { Name?: unknown; Value?: unknown };
      if (Name === "Amount" && typeof Value === "number") amount = Value;
      else if (Name === "MpesaReceiptNumber") receipt = text(Value);
      else if (Name === "PhoneNumber") {
        phone =
          typeof Value === "number" || typeof Value === "string"
            ? String(Value).slice(0, 20)
            : null;
      }
    }
  }

  return {
    merchantRequestId: text(raw.MerchantRequestID),
    checkoutRequestId,
    resultCode: code,
    resultDesc: text(raw.ResultDesc) ?? "",
    amount,
    receipt,
    phone,
  };
}

/**
 * A success callback is only believed when it describes the payment we made:
 * the right amount, and a receipt number to record.
 */
export function callbackMatchesPayment(
  callback: ParsedCallback,
  payment: { amountKes: number },
): boolean {
  return (
    callback.amount === payment.amountKes &&
    callback.receipt !== null &&
    /^[A-Z0-9]{8,20}$/.test(callback.receipt)
  );
}
