"use server";

import { refresh } from "next/cache";

import {
  createCategory,
  formRecord,
  updateCategory,
} from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/session";

export type CategoryFormState = {
  message: string;
  field?: string;
} | null;

export async function createCategoryAction(
  _previous: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  await requireAdmin("/admin/categories");
  const result = await createCategory(formRecord(formData));
  if (!result.ok) {
    return { message: result.error.message, field: result.error.field };
  }
  refresh();
  return null;
}

export async function updateCategoryAction(
  _previous: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  await requireAdmin("/admin/categories");
  const id = Number(formData.get("id"));
  const result = await updateCategory(id, formRecord(formData));
  if (!result.ok) {
    return { message: result.error.message, field: result.error.field };
  }
  refresh();
  return null;
}
