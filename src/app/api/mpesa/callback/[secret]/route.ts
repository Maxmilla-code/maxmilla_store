import { createHash, timingSafeEqual } from "node:crypto";

import { getMpesaConfig } from "@/lib/mpesa";
import { parseCallback } from "@/lib/order-model";
import { handleCallback } from "@/lib/orders";

// Where Safaricom reports how an STK Push ended:
//   POST {MPESA_CALLBACK_BASE_URL}/api/mpesa/callback/{MPESA_CALLBACK_SECRET}
//
// The callback is not signed, so the request is not trusted. The secret in the
// path keeps casual traffic out; everything that matters is checked in
// `handleCallback`: the request id must be one we issued, a success must carry
// the exact amount and a receipt, and Daraja is asked directly (STK Query)
// before an order is marked paid. Applying the same callback twice is harmless.

const MAX_BODY_BYTES = 16 * 1024;

const accepted = () => Response.json({ ResultCode: 0, ResultDesc: "Accepted" });

// Hashing first makes both sides the same length, so the comparison takes the
// same time wherever they differ.
function sameSecret(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ secret: string }> },
) {
  const { secret } = await params;

  // A wrong secret, or payments not set up, looks like any other missing page,
  // and touches nothing.
  const configured = getMpesaConfig();
  if (!configured.ok || !sameSecret(secret, configured.config.callbackSecret)) {
    return new Response("Not found", { status: 404 });
  }

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return new Response("Too large", { status: 413 });

  let raw: unknown = null;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return new Response("Too large", { status: 413 });
    }
    raw = JSON.parse(text);
  } catch {
    // Not JSON: logged below as malformed, without keeping what was sent.
    raw = { unparseable: true };
  }

  try {
    const outcome = await handleCallback(parseCallback(raw), raw);
    // Outcome only: the body holds phone numbers and receipts.
    console.info("M-Pesa callback:", outcome);
  } catch (error) {
    console.error(
      "M-Pesa callback failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return new Response("Error", { status: 500 });
  }

  return accepted();
}
