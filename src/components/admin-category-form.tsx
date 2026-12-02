"use client";

import { useActionState } from "react";

import {
  createCategoryAction,
  updateCategoryAction,
  type CategoryFormState,
} from "@/app/admin/categories/actions";
import { PayButton } from "@/components/pay-button";

type CategoryDefaults = {
  id?: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
};

export function AdminCategoryForm({
  mode,
  defaults,
}: {
  mode: "create" | "edit";
  defaults: CategoryDefaults;
}) {
  const action =
    mode === "create" ? createCategoryAction : updateCategoryAction;
  const [state, formAction] = useActionState(action, null);
  const prefix = mode === "edit" && defaults.id != null ? `c${defaults.id}` : "new";

  return (
    <form action={formAction} className="space-y-4">
      {mode === "edit" && defaults.id != null && (
        <input type="hidden" name="id" value={defaults.id} />
      )}

      <Field
        id={`${prefix}-name`}
        label="Name"
        name="name"
        defaultValue={defaults.name}
        required
        error={fieldError(state, "name")}
      />
      <Field
        id={`${prefix}-slug`}
        label="Slug"
        name="slug"
        defaultValue={defaults.slug}
        required
        error={fieldError(state, "slug")}
        hint="Used in the category URL. Reserved store routes are blocked."
      />
      <div>
        <label htmlFor={`${prefix}-description`} className="text-label uppercase">
          Description
        </label>
        <textarea
          id={`${prefix}-description`}
          name="description"
          rows={3}
          defaultValue={defaults.description}
          className="field mt-2 min-h-20 py-3"
          aria-invalid={fieldError(state, "description") ? true : undefined}
        />
        <FieldMessage message={fieldError(state, "description")} />
      </div>
      <Field
        id={`${prefix}-sort`}
        label="Sort order"
        name="sortOrder"
        type="number"
        min={0}
        step={1}
        defaultValue={String(defaults.sortOrder)}
        required
        error={fieldError(state, "sortOrder")}
      />

      <div role="alert">
        {(state?.field === "form" || (state && !state.field)) && (
          <p className="border-danger text-danger text-caption border p-4">
            {state.message}
          </p>
        )}
      </div>

      <PayButton
        label={mode === "create" ? "Add category" : "Save category"}
        pendingLabel={mode === "create" ? "Adding" : "Saving"}
      />
    </form>
  );
}

function fieldError(state: CategoryFormState, field: string) {
  return state?.field === field ? state.message : null;
}

function FieldMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="text-caption text-danger mt-1">{message}</p>;
}

function Field({
  id,
  label,
  name,
  error,
  hint,
  ...props
}: {
  id: string;
  label: string;
  name: string;
  error: string | null;
  hint?: string;
} & Omit<React.ComponentProps<"input">, "id" | "name">) {
  return (
    <div>
      <label htmlFor={id} className="text-label uppercase">
        {label}
      </label>
      <input
        id={id}
        name={name}
        className="field mt-2"
        aria-invalid={error ? true : undefined}
        autoComplete="off"
        {...props}
      />
      {hint && !error && (
        <p className="text-caption text-muted mt-1">{hint}</p>
      )}
      <FieldMessage message={error} />
    </div>
  );
}
