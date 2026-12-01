"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { refreshOrder } from "@/app/account/orders/actions";
import type { OrderStatus, PaymentStatus } from "@/lib/order-model";

const POLL_MS = 4000;

// Renders nothing. While an order is waiting, it asks the server to look at it
// every few seconds (the server asks M-Pesa if the callback is late) and
// re-renders the page when the status or the payment changes. It never decides
// anything itself: what the page shows comes from the database.
//
// Its effect stops when the route is hidden or unmounted (routes stay mounted,
// hidden, after navigation), and it pauses while the tab is in the background.
export function OrderPoller({
  orderId,
  status,
  payment,
}: {
  orderId: string;
  status: OrderStatus;
  payment: PaymentStatus | null;
}) {
  const router = useRouter();

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    const tick = async () => {
      if (stopped) return;
      if (document.visibilityState === "visible") {
        try {
          const now = await refreshOrder(orderId);
          if (stopped) return;
          if (!now || now.status !== status || now.payment !== payment) {
            router.refresh();
            return;
          }
        } catch {
          // A dropped request is retried on the next tick.
        }
      }
      timer = setTimeout(tick, POLL_MS);
    };

    timer = setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [orderId, status, payment, router]);

  return null;
}

/**
 * Asks the server to look at the order now, for a customer who has paid and does
 * not want to wait for the next poll. The answer comes from the server (which
 * asks M-Pesa); this only says what it found.
 */
export function CheckStatusButton({
  orderId,
  status,
  payment,
}: {
  orderId: string;
  status: OrderStatus;
  payment: PaymentStatus | null;
}) {
  const router = useRouter();
  const [checking, startChecking] = useTransition();
  const [note, setNote] = useState("");

  return (
    <div>
      <button
        type="button"
        className="btn btn-secondary btn-block"
        aria-disabled={checking}
        onClick={() => {
          if (checking) return;
          setNote("");
          startChecking(async () => {
            try {
              const now = await refreshOrder(orderId);
              if (!now || now.status !== status || now.payment !== payment) {
                router.refresh();
                return;
              }
              setNote("Still waiting to hear from M-Pesa.");
            } catch {
              setNote("Could not check just now. Try again in a moment.");
            }
          });
        }}
      >
        {checking && (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden
            className="size-4 animate-spin motion-reduce:animate-none"
          >
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
            <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        )}
        {checking ? "Checking" : "I have paid, check now"}
      </button>
      <p role="status" className="text-caption text-muted mt-2 min-h-[1.125rem]">
        {checking ? "Checking with M-Pesa…" : note}
      </p>
    </div>
  );
}

function subscribe(onTick: () => void) {
  const timer = setInterval(onTick, 1000);
  return () => clearInterval(timer);
}

/** Time left on the stock hold, as m:ss. Blank until the client takes over. */
export function HoldCountdown({ expiresAt }: { expiresAt: number }) {
  const seconds = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 1000),
    () => null,
  );
  if (seconds === null) return <span>--:--</span>;

  const left = Math.max(0, Math.ceil(expiresAt / 1000) - seconds);
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  return (
    <span className="tabular-nums">
      {mm}:{ss}
    </span>
  );
}
