"use client";

import { useActionState, useEffect, useRef } from "react";

import {
  cancelOrderAction,
  retryOrderPayment,
  settleBag,
} from "@/app/account/orders/actions";
import { PayButton } from "@/components/pay-button";
import { PhoneField } from "@/components/phone-field";

/** Another M-Pesa prompt, for an open order whose last attempt did not work. */
export function RetryForm({
  orderId,
  phone,
  totalLabel,
}: {
  orderId: string;
  phone: string;
  totalLabel: string;
}) {
  const [state, action] = useActionState(retryOrderPayment, null);

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="orderId" value={orderId} />
      <PhoneField defaultValue={phone} />
      <div role="alert">
        {state && (
          <p className="border-danger text-danger text-caption border p-4">
            {state.message}
          </p>
        )}
      </div>
      <PayButton label={`Try again, ${totalLabel}`} pendingLabel="Sending request" />
    </form>
  );
}

export function CancelOrderForm({ orderId }: { orderId: string }) {
  return (
    <form action={cancelOrderAction}>
      <input type="hidden" name="orderId" value={orderId} />
      <PayButton
        variant="secondary"
        label="Cancel order"
        pendingLabel="Cancelling"
      />
    </form>
  );
}

// Renders nothing. Once a paid order is on screen, takes what was bought out of
// the bag. It asks once per order per browser session; the server also only
// allows it shortly after the payment.
export function BagSettler({ orderId }: { orderId: string }) {
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const key = `bag-settled:${orderId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // No storage: the server's time window still limits repeats.
    }
    settleBag(orderId).catch(() => {
      try {
        sessionStorage.removeItem(key);
      } catch {}
    });
  }, [orderId]);

  return null;
}
