"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import {
  adjustStockAction,
  setStockAction,
  type StockFormState,
} from "@/app/admin/stock/actions";

export function AdminStockForm({
  productId,
  name,
  slug,
  available,
  held,
  onHand,
  statusLabel,
}: {
  productId: number;
  name: string;
  slug: string;
  available: number;
  held: number;
  onHand: number;
  statusLabel: string;
}) {
  const [adjustState, adjustAction] = useActionState(adjustStockAction, null);
  const [setState, setAction] = useActionState(setStockAction, null);
  const adjustMine = adjustState?.productId === productId ? adjustState : null;
  const setMine = setState?.productId === productId ? setState : null;
  const message = adjustMine ?? setMine;

  return (
    <div className="flex flex-col gap-4 py-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1">
        <p className="text-title break-words">{name}</p>
        <p className="text-caption text-muted">/{slug}</p>
        <dl className="text-caption mt-3 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
          <div>
            <dt className="text-muted">Available</dt>
            <dd className="tabular-nums">{available}</dd>
          </div>
          <div>
            <dt className="text-muted">Held</dt>
            <dd className="tabular-nums">{held}</dd>
          </div>
          <div>
            <dt className="text-muted">On hand</dt>
            <dd className="tabular-nums">{onHand}</dd>
          </div>
          <div>
            <dt className="text-muted">Status</dt>
            <dd>{statusLabel}</dd>
          </div>
        </dl>
        {held > 0 && (
          <p className="text-caption text-muted mt-2">
            Held units are in open checkouts. Available is what customers can
            still buy.
          </p>
        )}
        <StockMessage state={message} />
      </div>

      <div className="flex shrink-0 flex-col gap-3">
        <form action={adjustAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={productId} />
          <div>
            <label
              htmlFor={`delta-${productId}`}
              className="text-label uppercase"
            >
              Adjust
            </label>
            <input
              id={`delta-${productId}`}
              name="delta"
              type="number"
              step={1}
              required
              placeholder="+5 or −1"
              className="field mt-2 w-28"
              aria-invalid={adjustMine?.field === "delta" ? true : undefined}
            />
          </div>
          <SubmitButton label="Apply" pendingLabel="Applying" />
        </form>

        <form action={setAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={productId} />
          <input type="hidden" name="expectedAvailable" value={available} />
          <div>
            <label
              htmlFor={`stock-${productId}`}
              className="text-label uppercase"
            >
              Set available
            </label>
            <input
              id={`stock-${productId}`}
              name="stockQuantity"
              type="number"
              min={0}
              step={1}
              required
              defaultValue={available}
              className="field mt-2 w-28"
              aria-invalid={
                setMine?.field === "stockQuantity" ||
                setMine?.field === "expectedAvailable"
                  ? true
                  : undefined
              }
            />
          </div>
          <SubmitButton label="Set" pendingLabel="Setting" />
        </form>
        {held > 0 && (
          <p className="text-caption text-muted max-w-xs">
            Absolute set changes available only, not held checkout units.
          </p>
        )}
      </div>
    </div>
  );
}

function SubmitButton({
  label,
  pendingLabel,
}: {
  label: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="btn btn-secondary btn-sm"
      aria-disabled={pending}
      onClick={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

function StockMessage({ state }: { state: StockFormState }) {
  if (!state) return null;
  return (
    <p role="alert" className="text-caption text-danger mt-2">
      {state.message}
    </p>
  );
}
