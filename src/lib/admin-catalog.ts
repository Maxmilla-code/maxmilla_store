import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import { updateTag } from "next/cache";

import { db } from "@/db";
import { categories, orderItems, orders, products } from "@/db/schema";
import {
  parseCategoryInput,
  parseExpectedAvailable,
  parseProductInput,
  parseProductUpdateInput,
  parseStockDelta,
  parseStockFilter,
  parseStockQuantity,
  type CategoryInput,
  type FieldError,
  type ProductInput,
  type ProductUpdateInput,
  type StockFilter,
} from "@/lib/admin-catalog-model";
import {
  deleteStoreImage,
  isLocalProductUploadUrl,
  isStoreBlobUrl,
} from "@/lib/store-image";

/** Same threshold as storefront getStock (kept here so client UIs need no products.ts). */
const LOW_STOCK_AT = 3;

// Uncached catalogue reads and writes for the admin area. Callers must already
// have passed `requireAdmin`. After a write, tags refresh the storefront.

export type AdminProduct = {
  id: number;
  slug: string;
  name: string;
  description: string;
  categoryId: number;
  categorySlug: string;
  categoryName: string;
  department: "women" | "men";
  priceCents: number;
  imageUrl: string;
  imageAlt: string;
  isNew: boolean;
  stockQuantity: number;
  createdAt: Date;
};

export type AdminCategory = {
  id: number;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
};

export type WriteResult =
  | { ok: true; id: number }
  | { ok: false; error: FieldError };

function errorCode(error: unknown): string | undefined {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

const isUniqueViolation = (error: unknown) => errorCode(error) === "23505";

export async function listAdminProducts(): Promise<AdminProduct[]> {
  return db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      description: products.description,
      categoryId: products.categoryId,
      categorySlug: categories.slug,
      categoryName: categories.name,
      department: products.department,
      priceCents: products.priceCents,
      imageUrl: products.imageUrl,
      imageAlt: products.imageAlt,
      isNew: products.isNew,
      stockQuantity: products.stockQuantity,
      createdAt: products.createdAt,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .orderBy(asc(products.id));
}

export async function getAdminProduct(
  id: number,
): Promise<AdminProduct | null> {
  if (!Number.isInteger(id) || id < 1) return null;
  const [row] = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      description: products.description,
      categoryId: products.categoryId,
      categorySlug: categories.slug,
      categoryName: categories.name,
      department: products.department,
      priceCents: products.priceCents,
      imageUrl: products.imageUrl,
      imageAlt: products.imageAlt,
      isNew: products.isNew,
      stockQuantity: products.stockQuantity,
      createdAt: products.createdAt,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.id, id))
    .limit(1);
  return row ?? null;
}

export async function listAdminCategories(): Promise<AdminCategory[]> {
  return db
    .select({
      id: categories.id,
      slug: categories.slug,
      name: categories.name,
      description: categories.description,
      sortOrder: categories.sortOrder,
    })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.id));
}

export async function getAdminCategory(
  id: number,
): Promise<AdminCategory | null> {
  if (!Number.isInteger(id) || id < 1) return null;
  const [row] = await db
    .select({
      id: categories.id,
      slug: categories.slug,
      name: categories.name,
      description: categories.description,
      sortOrder: categories.sortOrder,
    })
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1);
  return row ?? null;
}

async function assertCategoryExists(categoryId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  return Boolean(row);
}

function productFieldValues(input: ProductUpdateInput | ProductInput) {
  return {
    slug: input.slug,
    name: input.name,
    description: input.description,
    categoryId: input.categoryId,
    department: input.department,
    priceCents: input.priceKes * 100,
    imageUrl: input.imageUrl,
    imageAlt: input.imageAlt,
    isNew: input.isNew,
  };
}

function productValues(input: ProductInput) {
  return {
    ...productFieldValues(input),
    stockQuantity: input.stockQuantity,
  };
}

export async function createProduct(
  raw: Record<string, unknown>,
): Promise<WriteResult> {
  const parsed = parseProductInput(raw);
  if (!parsed.ok) return parsed;
  if (!(await assertCategoryExists(parsed.value.categoryId))) {
    return {
      ok: false,
      error: { field: "categoryId", message: "Choose a category." },
    };
  }

  try {
    const [row] = await db
      .insert(products)
      .values(productValues(parsed.value))
      .returning({ id: products.id });
    updateTag("products");
    return { ok: true, id: row.id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: { field: "slug", message: "That product slug is already in use." },
      };
    }
    console.error("Create product failed", error instanceof Error ? error.name : "unknown");
    return {
      ok: false,
      error: { field: "form", message: "Could not create the product. Try again." },
    };
  }
}

export async function updateProduct(
  id: number,
  raw: Record<string, unknown>,
): Promise<WriteResult> {
  if (!Number.isInteger(id) || id < 1) {
    return {
      ok: false,
      error: { field: "form", message: "This product could not be found." },
    };
  }
  const parsed = parseProductUpdateInput(raw);
  if (!parsed.ok) return parsed;
  if (!(await assertCategoryExists(parsed.value.categoryId))) {
    return {
      ok: false,
      error: { field: "categoryId", message: "Choose a category." },
    };
  }

  const [existing] = await db
    .select({ imageUrl: products.imageUrl })
    .from(products)
    .where(eq(products.id, id))
    .limit(1);
  if (!existing) {
    return {
      ok: false,
      error: { field: "form", message: "This product could not be found." },
    };
  }

  try {
    const [row] = await db
      .update(products)
      .set(productFieldValues(parsed.value))
      .where(eq(products.id, id))
      .returning({ id: products.id, slug: products.slug });
    if (!row) {
      return {
        ok: false,
        error: { field: "form", message: "This product could not be found." },
      };
    }
    if (
      existing.imageUrl !== parsed.value.imageUrl &&
      (isStoreBlobUrl(existing.imageUrl) ||
        isLocalProductUploadUrl(existing.imageUrl))
    ) {
      await deleteStoreImage(existing.imageUrl);
    }
    updateTag("products");
    updateTag(`product:${row.slug}`);
    return { ok: true, id: row.id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: { field: "slug", message: "That product slug is already in use." },
      };
    }
    console.error("Update product failed", error instanceof Error ? error.name : "unknown");
    return {
      ok: false,
      error: { field: "form", message: "Could not update the product. Try again." },
    };
  }
}

export type AdminStockRow = {
  id: number;
  slug: string;
  name: string;
  /** Units free to sell (`products.stock_quantity`). */
  available: number;
  /** Units in open pending_payment orders. */
  held: number;
  /** available + held (display only). */
  onHand: number;
  status: "in-stock" | "low-stock" | "out-of-stock";
  statusLabel: string;
};

function stockStatus(available: number): Pick<AdminStockRow, "status" | "statusLabel"> {
  if (available <= 0) return { status: "out-of-stock", statusLabel: "Sold out" };
  if (available <= LOW_STOCK_AT) {
    return { status: "low-stock", statusLabel: `Only ${available} left` };
  }
  return { status: "in-stock", statusLabel: "In stock" };
}

/** Live stock list with held units from open checkout holds. */
export async function listAdminStock(
  filter: StockFilter = "all",
): Promise<AdminStockRow[]> {
  const [rows, heldRows] = await Promise.all([
    db
      .select({
        id: products.id,
        slug: products.slug,
        name: products.name,
        available: products.stockQuantity,
      })
      .from(products)
      .orderBy(asc(products.name), asc(products.id)),
    db
      .select({
        productId: orderItems.productId,
        held: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(eq(orders.status, "pending_payment"))
      .groupBy(orderItems.productId),
  ]);

  const heldByProduct = new Map(
    heldRows.map((row) => [row.productId, row.held]),
  );

  const list = rows.map((row) => {
    const held = heldByProduct.get(row.id) ?? 0;
    const { status, statusLabel } = stockStatus(row.available);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      available: row.available,
      held,
      onHand: row.available + held,
      status,
      statusLabel,
    };
  });

  if (filter === "out") return list.filter((row) => row.status === "out-of-stock");
  if (filter === "low") return list.filter((row) => row.status === "low-stock");
  return list;
}

export { parseStockFilter };

/**
 * Absolute recount of available stock. Succeeds only when the DB still matches
 * `expectedAvailable` (the value the admin was shown), so concurrent holds do
 * not get silently overwritten.
 */
export async function setProductStock(
  id: number,
  rawQuantity: unknown,
  rawExpected: unknown,
): Promise<WriteResult> {
  if (!Number.isInteger(id) || id < 1) {
    return {
      ok: false,
      error: { field: "form", message: "This product could not be found." },
    };
  }
  const parsed = parseStockQuantity(rawQuantity);
  if (!parsed.ok) return parsed;
  const expected = parseExpectedAvailable(rawExpected);
  if (!expected.ok) return expected;

  const [row] = await db
    .update(products)
    .set({ stockQuantity: parsed.value })
    .where(
      and(eq(products.id, id), eq(products.stockQuantity, expected.value)),
    )
    .returning({ id: products.id, slug: products.slug });
  if (!row) {
    const [exists] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, id))
      .limit(1);
    return {
      ok: false,
      error: {
        field: exists ? "expectedAvailable" : "form",
        message: exists
          ? "Available stock changed while you were editing. Refresh and try again."
          : "This product could not be found.",
      },
    };
  }
  updateTag("products");
  updateTag(`product:${row.slug}`);
  return { ok: true, id: row.id };
}

/**
 * Relative restock (+) or remove (−). Uses stock_quantity + delta so concurrent
 * checkout decrements are not clobbered the way a blind absolute SET is.
 */
export async function adjustProductStock(
  id: number,
  rawDelta: unknown,
): Promise<WriteResult> {
  if (!Number.isInteger(id) || id < 1) {
    return {
      ok: false,
      error: { field: "form", message: "This product could not be found." },
    };
  }
  const parsed = parseStockDelta(rawDelta);
  if (!parsed.ok) return parsed;
  const delta = parsed.value;

  const [row] = await db
    .update(products)
    .set({
      stockQuantity: sql`${products.stockQuantity} + ${delta}`,
    })
    .where(
      and(
        eq(products.id, id),
        sql`${products.stockQuantity} + ${delta} >= 0`,
      ),
    )
    .returning({ id: products.id, slug: products.slug });
  if (!row) {
    const [exists] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, id))
      .limit(1);
    return {
      ok: false,
      error: {
        field: exists ? "delta" : "form",
        message: exists
          ? "That adjustment would make available stock negative."
          : "This product could not be found.",
      },
    };
  }
  updateTag("products");
  updateTag(`product:${row.slug}`);
  return { ok: true, id: row.id };
}

export async function createCategory(
  raw: Record<string, unknown>,
): Promise<WriteResult> {
  const parsed = parseCategoryInput(raw);
  if (!parsed.ok) return parsed;

  try {
    const [row] = await db
      .insert(categories)
      .values(parsed.value)
      .returning({ id: categories.id });
    updateTag("categories");
    return { ok: true, id: row.id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: { field: "slug", message: "That category slug is already in use." },
      };
    }
    console.error("Create category failed", error instanceof Error ? error.name : "unknown");
    return {
      ok: false,
      error: { field: "form", message: "Could not create the category. Try again." },
    };
  }
}

export async function updateCategory(
  id: number,
  raw: Record<string, unknown>,
): Promise<WriteResult> {
  if (!Number.isInteger(id) || id < 1) {
    return {
      ok: false,
      error: { field: "form", message: "This category could not be found." },
    };
  }
  const parsed = parseCategoryInput(raw);
  if (!parsed.ok) return parsed;

  // Guard against a race that would leave the slug colliding with another row.
  const [clash] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, parsed.value.slug))
    .limit(1);
  if (clash && clash.id !== id) {
    return {
      ok: false,
      error: { field: "slug", message: "That category slug is already in use." },
    };
  }

  try {
    const [row] = await db
      .update(categories)
      .set(parsed.value satisfies CategoryInput)
      .where(eq(categories.id, id))
      .returning({ id: categories.id });
    if (!row) {
      return {
        ok: false,
        error: { field: "form", message: "This category could not be found." },
      };
    }
    updateTag("categories");
    updateTag("products");
    return { ok: true, id: row.id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: { field: "slug", message: "That category slug is already in use." },
      };
    }
    console.error("Update category failed", error instanceof Error ? error.name : "unknown");
    return {
      ok: false,
      error: { field: "form", message: "Could not update the category. Try again." },
    };
  }
}

/** FormData → plain object of string | File values (we only use strings). */
export function formRecord(formData: FormData): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") raw[key] = value;
  }
  return raw;
}
