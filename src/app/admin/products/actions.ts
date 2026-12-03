"use server";

import { redirect } from "next/navigation";

import {
  createProduct,
  formRecord,
  updateProduct,
} from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/session";
import {
  deleteStoreImage,
  uploadProductImage,
} from "@/lib/store-image";

export type ProductFormState = {
  message: string;
  field?: string;
} | null;

export type ProductImageUploadState =
  | { ok: true; url: string }
  | { ok: false; message: string };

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

/** Uploads a product photo. Auth is checked before the file is touched. */
export async function uploadProductImageAction(
  formData: FormData,
): Promise<ProductImageUploadState> {
  await requireAdmin("/admin/products");
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return { ok: false, message: "Choose an image file." };
  }
  return uploadProductImage(file);
}

/** Removes a pending Blob upload that was never saved on a product. */
export async function discardProductImageAction(
  url: string,
): Promise<void> {
  await requireAdmin("/admin/products");
  await deleteStoreImage(url);
}
