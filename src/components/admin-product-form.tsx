"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import {
  createProductAction,
  updateProductAction,
  type ProductFormState,
} from "@/app/admin/products/actions";
import { PayButton } from "@/components/pay-button";
import {
  adminDepartments,
  slugFromName,
} from "@/lib/admin-catalog-model";

type CategoryOption = { id: number; name: string };

type ProductDefaults = {
  id?: number;
  name: string;
  slug: string;
  description: string;
  categoryId: number | "";
  department: string;
  priceKes: number | "";
  photoId: string;
  imageAlt: string;
  isNew: boolean;
  stockQuantity: number;
};

export function AdminProductForm({
  mode,
  categories,
  defaults,
  saved,
  storefrontHref,
}: {
  mode: "create" | "edit";
  categories: readonly CategoryOption[];
  defaults: ProductDefaults;
  saved?: boolean;
  /** Live product URL when editing an existing slug. */
  storefrontHref?: string;
}) {
  const action = mode === "create" ? createProductAction : updateProductAction;
  const [state, formAction] = useActionState(action, null);

  return (
    <form action={formAction} className="mt-8 space-y-8">
      {mode === "edit" && defaults.id != null && (
        <input type="hidden" name="id" value={defaults.id} />
      )}

      {saved && !state && (
        <p
          role="status"
          className="border-accent text-accent text-caption border p-4"
        >
          Product saved.
          {storefrontHref && (
            <>
              {" "}
              <Link href={storefrontHref} className="link text-foreground">
                View on the storefront
              </Link>
            </>
          )}
        </p>
      )}

      <section aria-labelledby="product-details-title" className="space-y-5">
        <h2 id="product-details-title" className="text-label uppercase">
          Details
        </h2>

        <Field
          label="Name"
          name="name"
          defaultValue={defaults.name}
          required
          error={fieldError(state, "name")}
          autoComplete="off"
        />

        <SlugField
          defaultValue={defaults.slug}
          error={fieldError(state, "slug")}
          syncFromName={mode === "create"}
        />

        <div>
          <label htmlFor="description" className="text-label uppercase">
            Description
          </label>
          <textarea
            id="description"
            name="description"
            rows={4}
            defaultValue={defaults.description}
            className="field mt-2 min-h-24 py-3"
            aria-invalid={fieldError(state, "description") ? true : undefined}
          />
          <FieldMessage message={fieldError(state, "description")} />
        </div>

        <Field
          label="Unsplash photo id"
          name="photoId"
          defaultValue={defaults.photoId}
          required
          error={fieldError(state, "photoId")}
          hint="From the Unsplash photo URL, after /photo-."
          autoComplete="off"
        />

        <Field
          label="Image description"
          name="imageAlt"
          defaultValue={defaults.imageAlt}
          required
          error={fieldError(state, "imageAlt")}
        />
      </section>

      <section aria-labelledby="product-pricing-title" className="space-y-5">
        <h2 id="product-pricing-title" className="text-label uppercase">
          Category and price
        </h2>

        <div>
          <label htmlFor="categoryId" className="text-label uppercase">
            Category
          </label>
          <select
            id="categoryId"
            name="categoryId"
            required
            defaultValue={
              defaults.categoryId === "" ? "" : String(defaults.categoryId)
            }
            className="field mt-2"
            aria-invalid={fieldError(state, "categoryId") ? true : undefined}
          >
            <option value="" disabled>
              Choose a category
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <FieldMessage message={fieldError(state, "categoryId")} />
        </div>

        <div>
          <label htmlFor="department" className="text-label uppercase">
            Department
          </label>
          <select
            id="department"
            name="department"
            required
            defaultValue={defaults.department}
            className="field mt-2"
            aria-invalid={fieldError(state, "department") ? true : undefined}
          >
            {adminDepartments.map((department) => (
              <option key={department.slug} value={department.slug}>
                {department.label}
              </option>
            ))}
          </select>
          <FieldMessage message={fieldError(state, "department")} />
        </div>

        <Field
          label="Price (KES)"
          name="priceKes"
          type="number"
          min={1}
          step={1}
          defaultValue={
            defaults.priceKes === "" ? "" : String(defaults.priceKes)
          }
          required
          error={fieldError(state, "priceKes")}
          hint="Whole shillings only. Stored as cents on the server."
        />
      </section>

      <section aria-labelledby="product-availability-title" className="space-y-5">
        <h2 id="product-availability-title" className="text-label uppercase">
          Availability
        </h2>

        {mode === "create" ? (
          <Field
            label="Units available"
            name="stockQuantity"
            type="number"
            min={0}
            step={1}
            defaultValue={String(defaults.stockQuantity)}
            required
            error={fieldError(state, "stockQuantity")}
            hint="Starting available-to-sell quantity. Adjust later on Stock."
          />
        ) : (
          <p className="text-muted text-caption">
            Available stock is managed on{" "}
            <Link href="/admin/stock" className="link text-foreground">
              Stock
            </Link>
            {defaults.stockQuantity <= 0
              ? " · currently sold out"
              : ` · ${defaults.stockQuantity} available`}
            .
          </p>
        )}

        <label className="flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            name="isNew"
            defaultChecked={defaults.isNew}
            className="size-4 accent-foreground"
          />
          <span className="text-label uppercase">Mark as new arrival</span>
        </label>
      </section>

      <div role="alert">
        {(state?.field === "form" || (state && !state.field)) && (
          <p className="border-danger text-danger text-caption border p-4">
            {state.message}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="min-w-[12rem] flex-1">
          <PayButton
            label={mode === "create" ? "Create product" : "Save changes"}
            pendingLabel={mode === "create" ? "Creating" : "Saving"}
          />
        </div>
        <Link href="/admin/products" className="btn btn-secondary">
          Back to products
        </Link>
        {storefrontHref && (
          <Link href={storefrontHref} className="btn btn-secondary">
            View storefront
          </Link>
        )}
      </div>
    </form>
  );
}

function fieldError(state: ProductFormState, field: string) {
  return state?.field === field ? state.message : null;
}

function FieldMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="text-caption text-danger mt-1">{message}</p>;
}

function Field({
  label,
  name,
  error,
  hint,
  ...props
}: {
  label: string;
  name: string;
  error: string | null;
  hint?: string;
} & React.ComponentProps<"input">) {
  return (
    <div>
      <label htmlFor={name} className="text-label uppercase">
        {label}
      </label>
      <input
        id={name}
        name={name}
        className="field mt-2"
        aria-invalid={error ? true : undefined}
        {...props}
      />
      {hint && !error && (
        <p className="text-caption text-muted mt-1">{hint}</p>
      )}
      <FieldMessage message={error} />
    </div>
  );
}

function SlugField({
  defaultValue,
  error,
  syncFromName,
}: {
  defaultValue: string;
  error: string | null;
  syncFromName: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <div>
      <label htmlFor="slug" className="text-label uppercase">
        Slug
      </label>
      <input
        id="slug"
        name="slug"
        required
        defaultValue={defaultValue}
        readOnly={pending}
        className="field mt-2"
        aria-invalid={error ? true : undefined}
        autoComplete="off"
        onFocus={(event) => {
          if (!syncFromName || event.currentTarget.value) return;
          const form = event.currentTarget.form;
          const name = form?.elements.namedItem("name");
          if (name instanceof HTMLInputElement) {
            event.currentTarget.value = slugFromName(name.value);
          }
        }}
      />
      <p className="text-caption text-muted mt-1">
        Used in the product URL. Lowercase letters, numbers and hyphens.
      </p>
      <FieldMessage message={error} />
    </div>
  );
}
