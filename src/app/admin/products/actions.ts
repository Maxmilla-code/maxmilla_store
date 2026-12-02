"use server";

import { redirect } from "next/navigation";

import {
  createProduct,
  formRecord,
  updateProduct,
} from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/session";

export type ProductFormState = {
  message: string;
  field?: string;
} | null;

export async function createProductAction(
  _previous: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  await requireAdmin("/admin/products/new");
  const result = await createProduct(formRecord(formData));
  if (!result.ok) {
    return { message: result.error.message, field: result.error.field };
  }
  redirect(`/admin/products/${result.id}/edit`);
}

export async function updateProductAction(
  _previous: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const id = Number(formData.get("id"));
  await requireAdmin(`/admin/products/${Number.isInteger(id) ? id : 0}/edit`);
  const result = await updateProduct(id, formRecord(formData));
  if (!result.ok) {
    return { message: result.error.message, field: result.error.field };
  }
  redirect(`/admin/products/${result.id}/edit?saved=1`);
}
