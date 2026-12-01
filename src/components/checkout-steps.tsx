const steps = ["Bag", "Payment", "Confirmation"] as const;

/**
 * Where the customer is: bag, payment, confirmation. A server component with no
 * state. The current step is marked with aria-current and a filled-or-outlined
 * square, and done steps are filled, so none of it relies on colour alone.
 */
export function CheckoutSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol
      aria-label="Checkout progress"
      className="text-label mt-4 flex items-center gap-2 uppercase sm:gap-3"
    >
      {steps.map((label, index) => {
        const number = index + 1;
        const state =
          number < current ? "done" : number === current ? "current" : "todo";
        return (
          <li
            key={label}
            aria-current={state === "current" ? "step" : undefined}
            className={`flex items-center gap-2 sm:gap-3 ${
              state === "todo" ? "text-muted" : ""
            }`}
          >
            {index > 0 && <span aria-hidden className="bg-line h-px w-4 sm:w-8" />}
            <span
              aria-hidden
              className={`inline-flex size-5 items-center justify-center rounded-sm border ${
                state === "done"
                  ? "bg-foreground text-background border-foreground"
                  : state === "current"
                    ? "border-foreground"
                    : "border-line-strong"
              }`}
            >
              {state === "done" ? "\u2713" : number}
            </span>
            {/* On narrow screens only the current step is spelled out. */}
            <span className={state === "current" ? "" : "sr-only sm:not-sr-only"}>
              {label}
              {state === "done" && <span className="sr-only"> (completed)</span>}
              {state === "current" && <span className="sr-only"> (current step)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
