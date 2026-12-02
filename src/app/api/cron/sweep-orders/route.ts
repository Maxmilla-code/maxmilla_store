import { timingSafeEqual } from "node:crypto";

import { sweepExpiredOrders } from "@/lib/orders";

/**
 * Ends expired unpaid holds when traffic is low (checkout/poll may not run).
 * Call with Authorization: Bearer <CRON_SECRET>. Returns 404 if unset.
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return new Response(null, { status: 404 });

  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return new Response(null, { status: 401 });
  }

  await sweepExpiredOrders();
  return Response.json({ ok: true });
}
