"use client";

import { useFormStatus } from "react-dom";

// Submit button for a payment form. While the form is submitting (and while a
// redirect after it is in flight) it says so and ignores further clicks, so a
// double click cannot start two requests. The server refuses a second live
// prompt anyway; this is the quick, visible half of that.
export function PayButton({
  label,
  pendingLabel,
  variant = "primary",
}: {
  label: string;
  pendingLabel: string;
  variant?: "primary" | "secondary";
}) {
  const { pending } = useFormStatus();

  return (
    <>
      <button
        type="submit"
        className={`btn btn-block ${variant === "primary" ? "btn-primary" : "btn-secondary"}`}
        aria-disabled={pending}
        onClick={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        {pending && (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden
            className="size-4 animate-spin motion-reduce:animate-none"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeOpacity="0.25"
              strokeWidth="3"
            />
            <path
              d="M21 12a9 9 0 0 0-9-9"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        )}
        {pending ? pendingLabel : label}
      </button>
      <p role="status" className="sr-only">
        {pending ? `${pendingLabel}…` : ""}
      </p>
    </>
  );
}
