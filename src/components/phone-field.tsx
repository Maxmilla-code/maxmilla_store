"use client";

import { useId, useState } from "react";
import { useFormStatus } from "react-dom";

import { normalizeKenyanPhone } from "@/lib/phone";

// The M-Pesa number input. It checks the format when the customer leaves the
// field, for quicker feedback; the server checks again and is the real check.
// A message from the server (`serverError`) shows until the next submit.
export function PhoneField({
  serverError,
  defaultValue,
  readOnly,
}: {
  serverError?: string | null;
  defaultValue?: string;
  readOnly?: boolean;
}) {
  // Several forms can be mounted at once (hidden routes stay mounted).
  const id = useId();
  // The number cannot change while the request is on its way.
  const { pending } = useFormStatus();
  const [localError, setLocalError] = useState<string | null>(null);
  const error = localError ?? serverError ?? null;

  return (
    <div>
      <label htmlFor={`${id}-phone`} className="text-label mb-2 block uppercase">
        M-Pesa phone number
      </label>
      <input
        id={`${id}-phone`}
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="0712 345 678"
        maxLength={20}
        defaultValue={defaultValue}
        readOnly={readOnly || pending}
        aria-required
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-phone-hint${error ? ` ${id}-phone-error` : ""}`}
        onChange={() => setLocalError(null)}
        onBlur={(event) => {
          const value = event.currentTarget.value;
          setLocalError(
            value.trim() === "" || normalizeKenyanPhone(value)
              ? null
              : "Enter a Safaricom number M-Pesa can reach, such as 0712 345 678.",
          );
        }}
        className="field"
      />
      <p id={`${id}-phone-hint`} className="text-caption text-muted mt-2">
        You will get a prompt on this phone to enter your M-Pesa PIN.
      </p>
      {error && (
        <p id={`${id}-phone-error`} className="text-caption text-danger mt-2">
          {error}
        </p>
      )}
    </div>
  );
}
