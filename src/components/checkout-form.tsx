"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { startCheckout } from "@/app/checkout/actions";
import { PayButton } from "@/components/pay-button";
import { PhoneField } from "@/components/phone-field";

// The payment half of checkout. It posts a phone number and the total the
// customer was shown (a guard against a price changing, not a price the server
// uses). On success the action redirects to the order page. On a refusal it
// says why, and refreshes the page when what is on screen is out of date.
export function CheckoutForm({
  totalCents,
  totalLabel,
}: {
  totalCents: number;
  totalLabel: string;
}) {
  const router = useRouter();
  const [state, action] = useActionState(startCheckout, null);

  const refresh = state?.refresh;
  useEffect(() => {
    if (refresh) router.refresh();
  }, [state, refresh, router]);

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="total" value={totalCents} />

      <PhoneField serverError={state?.field === "phone" ? state.message : null} />

      <div role="alert">
        {state && state.field !== "phone" && (
          <div className="border-danger text-caption border p-4">
            <p className="text-danger">{state.message}</p>
            {state.issues && state.issues.length > 0 && (
              <ul className="mt-2 list-disc pl-5">
                {state.issues.map((issue) => (
                  <li key={issue.slug}>
                    {issue.name}:{" "}
                    {issue.reason === "short"
                      ? `only ${issue.available} left`
                      : issue.reason === "sold-out"
                        ? "sold out"
                        : "no longer available"}
                  </li>
                ))}
              </ul>
            )}
            {state.bag && (
              <Link href="/bag" className="link text-foreground mt-2 inline-block">
                Review your bag
              </Link>
            )}
          </div>
        )}
      </div>

      <PayButton label={`Pay ${totalLabel}`} pendingLabel="Sending request" />
    </form>
  );
}
