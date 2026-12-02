"use server";

import { refresh } from "next/cache";

import { adjustProductStock, setProductStock } from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/session";

export type StockFormState = {
  message: string;
  field?: string;
  productId?: number;
} | null;

export async function adjustStockAction(
  _previous: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  await requireAdmin("/admin/stock");
  const id = Number(formData.get("id"));
  const result = await adjustProductStock(id, formData.get("delta"));
  if (!result.ok) {
    return {
      message: result.error.message,
      field: result.error.field,
      productId: Number.isInteger(id) ? id : undefined,
    };
  }
  refresh();
  return null;
}

export async function setStockAction(
  _previous: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  await requireAdmin("/admin/stock");
  const id = Number(formData.get("id"));
  const result = await setProductStock(
    id,
    formData.get("stockQuantity"),
    formData.get("expectedAvailable"),
  );
  if (!result.ok) {
    return {
      message: result.error.message,
      field: result.error.field,
      productId: Number.isInteger(id) ? id : undefined,
    };
  }
  refresh();
  return null;
}
