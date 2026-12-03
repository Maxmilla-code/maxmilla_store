import { reservedCategorySlugs } from "@/db/catalog-schema";
import { isValidSlug } from "@/lib/bag-model";

// Pure validation for admin catalogue forms. The server always runs these
// again; the browser may use them for early feedback later.
// Kept free of next/cache and products.ts so client forms can import it.

export const adminDepartments = [
  { slug: "women", label: "Women" },
  { slug: "men", label: "Men" },
] as const;

export type DepartmentSlug = (typeof adminDepartments)[number]["slug"];

const reserved = new Set<string>(reservedCategorySlugs);
const departmentSlugs = new Set<string>(adminDepartments.map((d) => d.slug));

export type FieldError = { field: string; message: string };

export type ProductFields = {
  name: string;
  slug: string;
  description: string;
  categoryId: number;
  department: DepartmentSlug;
  /** Whole Kenyan shillings. */
  priceKes: number;
  /** Full https URL (uploaded Blob or legacy Unsplash). */
  imageUrl: string;
  imageAlt: string;
  isNew: boolean;
};

/** Create always sets starting available stock. */
export type ProductInput = ProductFields & { stockQuantity: number };

/** Edit updates catalogue fields only; stock lives on /admin/stock. */
export type ProductUpdateInput = ProductFields;

export type CategoryInput = {
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
};

export function normalizeSlug(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function slugFromName(name: string): string {
  return normalizeSlug(name);
}

/** Accepts legacy Unsplash URLs, Vercel Blob uploads, and local dev uploads. */
export function isAllowedProductImageUrl(url: string): boolean {
  if (
    url.startsWith("/product-uploads/") &&
    !url.includes("..") &&
    !url.includes("\\")
  ) {
    return true;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (
      parsed.hostname === "images.unsplash.com" &&
      parsed.pathname.startsWith("/photo-")
    ) {
      return true;
    }
    return parsed.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

function readText(
  value: unknown,
  field: string,
  opts: { required?: boolean; max?: number } = {},
): { ok: true; value: string } | { ok: false; error: FieldError } {
  if (typeof value !== "string") {
    return { ok: false, error: { field, message: "Enter a valid value." } };
  }
  const trimmed = value.trim();
  if (opts.required !== false && trimmed.length === 0) {
    return { ok: false, error: { field, message: "This field is required." } };
  }
  if (opts.max !== undefined && trimmed.length > opts.max) {
    return {
      ok: false,
      error: { field, message: `Keep this under ${opts.max} characters.` },
    };
  }
  return { ok: true, value: trimmed };
}

function readNonNegInt(
  value: unknown,
  field: string,
): { ok: true; value: number } | { ok: false; error: FieldError } {
  const raw =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.trim())
        : NaN;
  if (!Number.isInteger(raw) || raw < 0) {
    return {
      ok: false,
      error: { field, message: "Enter a whole number of 0 or more." },
    };
  }
  return { ok: true, value: raw };
}

function parseProductFields(
  raw: Record<string, unknown>,
): { ok: true; value: ProductFields } | { ok: false; error: FieldError } {
  const name = readText(raw.name, "name", { max: 120 });
  if (!name.ok) return name;

  const slugRaw = readText(raw.slug, "slug", { max: 100 });
  if (!slugRaw.ok) return slugRaw;
  const slug = normalizeSlug(slugRaw.value);
  if (!isValidSlug(slug)) {
    return {
      ok: false,
      error: {
        field: "slug",
        message: "Use lowercase letters, numbers and hyphens only.",
      },
    };
  }

  const description = readText(raw.description, "description", {
    required: false,
    max: 2000,
  });
  if (!description.ok) return description;

  const categoryId = Number(raw.categoryId);
  if (!Number.isInteger(categoryId) || categoryId < 1) {
    return {
      ok: false,
      error: { field: "categoryId", message: "Choose a category." },
    };
  }

  const department =
    typeof raw.department === "string" ? raw.department.trim() : "";
  if (!departmentSlugs.has(department)) {
    return {
      ok: false,
      error: { field: "department", message: "Choose Women or Men." },
    };
  }

  const priceKes = readNonNegInt(raw.priceKes, "priceKes");
  if (!priceKes.ok) return priceKes;
  if (priceKes.value < 1) {
    return {
      ok: false,
      error: { field: "priceKes", message: "Enter a price of at least 1 shilling." },
    };
  }

  const imageUrl = readText(raw.imageUrl, "imageUrl", { max: 500 });
  if (!imageUrl.ok) return imageUrl;
  if (!isAllowedProductImageUrl(imageUrl.value)) {
    return {
      ok: false,
      error: {
        field: "imageUrl",
        message: "Upload a product photo before saving.",
      },
    };
  }

  const imageAlt = readText(raw.imageAlt, "imageAlt", { max: 200 });
  if (!imageAlt.ok) return imageAlt;

  const isNew =
    raw.isNew === true ||
    raw.isNew === "on" ||
    raw.isNew === "true" ||
    raw.isNew === "1";

  return {
    ok: true,
    value: {
      name: name.value,
      slug,
      description: description.value,
      categoryId,
      department: department as DepartmentSlug,
      priceKes: priceKes.value,
      imageUrl: imageUrl.value,
      imageAlt: imageAlt.value,
      isNew,
    },
  };
}

export function parseProductInput(
  raw: Record<string, unknown>,
): { ok: true; value: ProductInput } | { ok: false; error: FieldError } {
  const fields = parseProductFields(raw);
  if (!fields.ok) return fields;

  const stockQuantity = parseStockQuantity(raw.stockQuantity);
  if (!stockQuantity.ok) return stockQuantity;

  return {
    ok: true,
    value: {
      ...fields.value,
      stockQuantity: stockQuantity.value,
    },
  };
}

export function parseProductUpdateInput(
  raw: Record<string, unknown>,
): { ok: true; value: ProductUpdateInput } | { ok: false; error: FieldError } {
  return parseProductFields(raw);
}

export function parseCategoryInput(
  raw: Record<string, unknown>,
): { ok: true; value: CategoryInput } | { ok: false; error: FieldError } {
  const name = readText(raw.name, "name", { max: 80 });
  if (!name.ok) return name;

  const slugRaw = readText(raw.slug, "slug", { max: 100 });
  if (!slugRaw.ok) return slugRaw;
  const slug = normalizeSlug(slugRaw.value);
  if (!isValidSlug(slug)) {
    return {
      ok: false,
      error: {
        field: "slug",
        message: "Use lowercase letters, numbers and hyphens only.",
      },
    };
  }
  if (reserved.has(slug)) {
    return {
      ok: false,
      error: {
        field: "slug",
        message: "That slug is reserved for a store page. Choose another.",
      },
    };
  }

  const description = readText(raw.description, "description", {
    required: false,
    max: 500,
  });
  if (!description.ok) return description;

  const sortOrder = readNonNegInt(raw.sortOrder, "sortOrder");
  if (!sortOrder.ok) return sortOrder;

  return {
    ok: true,
    value: {
      name: name.value,
      slug,
      description: description.value,
      sortOrder: sortOrder.value,
    },
  };
}

/** Reject absurd typed quantities (typos), not a business max. */
export const MAX_STOCK_VALUE = 1_000_000;

export function parseStockQuantity(
  value: unknown,
): { ok: true; value: number } | { ok: false; error: FieldError } {
  const parsed = readNonNegInt(value, "stockQuantity");
  if (!parsed.ok) return parsed;
  if (parsed.value > MAX_STOCK_VALUE) {
    return {
      ok: false,
      error: {
        field: "stockQuantity",
        message: `Enter at most ${MAX_STOCK_VALUE.toLocaleString("en-US")} units.`,
      },
    };
  }
  return parsed;
}

/** Absolute set also needs the available qty the admin was shown. */
export function parseExpectedAvailable(
  value: unknown,
): { ok: true; value: number } | { ok: false; error: FieldError } {
  const parsed = readNonNegInt(value, "expectedAvailable");
  if (!parsed.ok) {
    return {
      ok: false,
      error: {
        field: "expectedAvailable",
        message: "Stock changed while you were editing. Refresh and try again.",
      },
    };
  }
  if (parsed.value > MAX_STOCK_VALUE) {
    return {
      ok: false,
      error: {
        field: "expectedAvailable",
        message: "Stock changed while you were editing. Refresh and try again.",
      },
    };
  }
  return parsed;
}

/**
 * Non-zero integer delta for restock (+) or remove (−). Resulting available
 * stock must stay non-negative (enforced in the UPDATE).
 */
export function parseStockDelta(
  value: unknown,
): { ok: true; value: number } | { ok: false; error: FieldError } {
  const raw =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.trim())
        : NaN;
  if (!Number.isInteger(raw) || raw === 0) {
    return {
      ok: false,
      error: {
        field: "delta",
        message: "Enter a whole number other than zero.",
      },
    };
  }
  if (Math.abs(raw) > MAX_STOCK_VALUE) {
    return {
      ok: false,
      error: {
        field: "delta",
        message: `Adjust by at most ${MAX_STOCK_VALUE.toLocaleString("en-US")} units.`,
      },
    };
  }
  return { ok: true, value: raw };
}

export type StockFilter = "all" | "low" | "out";

export function parseStockFilter(value: unknown): StockFilter {
  return value === "low" || value === "out" ? value : "all";
}
