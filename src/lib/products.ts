import { and, asc, desc, eq, gte, ilike, lte, ne, or, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { db } from "@/db";
import { categories, products } from "@/db/schema";

// The storefront's read path for the catalogue. Pages import from here rather
// than querying `db` directly, so caching and the view model live in one place.
//
// Every read is a `"use cache"` function: it is included in the static shell
// when its arguments are known at build time, and refreshed in the background
// after `cacheLife`. Call `updateTag("products")` after changing the catalogue
// to refresh it at once. Arguments and results must stay serializable.

export const departments = [
  { slug: "women", label: "Women" },
  { slug: "men", label: "Men" },
] as const;

export type DepartmentSlug = (typeof departments)[number]["slug"];

export type Category = {
  slug: string;
  name: string;
  description: string;
};

export type Product = {
  slug: string;
  name: string;
  description: string;
  department: DepartmentSlug;
  /** Category slug. */
  category: string;
  categoryName: string;
  /** Integer cents. Format with `formatPrice`. */
  priceCents: number;
  image: string;
  alt: string;
  isNew: boolean;
  /** Units on hand. Show it with `getStock`. */
  stockQuantity: number;
};

export type StockStatus = "in-stock" | "low-stock" | "out-of-stock";

const LOW_STOCK_AT = 3;

export function getStock(quantity: number): {
  status: StockStatus;
  label: string;
} {
  if (quantity <= 0) return { status: "out-of-stock", label: "Sold out" };
  if (quantity <= LOW_STOCK_AT) {
    return { status: "low-stock", label: `Only ${quantity} left` };
  }
  return { status: "in-stock", label: "In stock" };
}

export type ProductSort = "featured" | "newest" | "price-asc" | "price-desc";

export type ProductFilter = {
  department?: DepartmentSlug;
  /** Category slug. */
  category?: string;
  isNew?: boolean;
  /** Inclusive bounds, in cents. */
  minCents?: number;
  maxCents?: number;
  sort?: ProductSort;
};

const productColumns = {
  slug: products.slug,
  name: products.name,
  description: products.description,
  department: products.department,
  category: categories.slug,
  categoryName: categories.name,
  priceCents: products.priceCents,
  image: products.imageUrl,
  alt: products.imageAlt,
  isNew: products.isNew,
  stockQuantity: products.stockQuantity,
};

/**
 * Rows get ids in seed order, so `id` is the "Featured" order and the tiebreak.
 * "Newest" is by `created_at`, most recently added first.
 */
function orderFor(sort: ProductSort = "featured") {
  switch (sort) {
    case "newest":
      return [desc(products.createdAt), asc(products.id)];
    case "price-asc":
      return [asc(products.priceCents), asc(products.id)];
    case "price-desc":
      return [desc(products.priceCents), asc(products.id)];
    default:
      return [asc(products.id)];
  }
}

export async function listProducts(filter: ProductFilter = {}) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");

  const rows = await db
    .select(productColumns)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(
      and(
        filter.department
          ? eq(products.department, filter.department)
          : undefined,
        filter.category ? eq(categories.slug, filter.category) : undefined,
        filter.isNew ? eq(products.isNew, true) : undefined,
        filter.minCents !== undefined
          ? gte(products.priceCents, filter.minCents)
          : undefined,
        filter.maxCents !== undefined
          ? lte(products.priceCents, filter.maxCents)
          : undefined,
      ),
    )
    .orderBy(...orderFor(filter.sort));

  return rows satisfies Product[];
}

export async function getProductBySlug(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products", `product:${slug}`);

  const [row] = await db
    .select(productColumns)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.slug, slug))
    .limit(1);

  return (row satisfies Product | undefined) ?? null;
}

/**
 * Same department and category first, then the same category, then the same
 * department. Never the product itself.
 */
export async function getRelatedProducts(
  slug: string,
  department: DepartmentSlug,
  category: string,
  limit = 4,
) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");

  const sameDepartment = eq(products.department, department);
  const sameCategory = eq(categories.slug, category);

  const rows = await db
    .select(productColumns)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(
      and(ne(products.slug, slug), or(sameDepartment, sameCategory)),
    )
    .orderBy(
      sql`case
        when ${sameDepartment} and ${sameCategory} then 0
        when ${sameCategory} then 1
        else 2
      end`,
      asc(products.id),
    )
    .limit(limit);

  return rows satisfies Product[];
}

/** The homepage row: products flagged new, most recently added first. */
export async function getNewArrivals(limit = 8) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");

  const rows = await db
    .select(productColumns)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.isNew, true))
    .orderBy(...orderFor("newest"))
    .limit(limit);

  return rows satisfies Product[];
}

export async function listCategories() {
  "use cache";
  cacheLife("minutes");
  cacheTag("categories");

  const rows = await db
    .select({
      slug: categories.slug,
      name: categories.name,
      description: categories.description,
    })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.id));

  return rows satisfies Category[];
}

export type SearchSort = "relevance" | Exclude<ProductSort, "featured">;

export type SearchFilter = {
  query: string;
  /** Inclusive bounds, in cents. */
  minCents?: number;
  maxCents?: number;
  sort?: SearchSort;
};

const MAX_TERMS = 6;

/** Lower-cased, de-duplicated words of the query. */
function searchTerms(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return [...new Set(words)].slice(0, MAX_TERMS);
}

/** Escapes `\`, `%` and `_` so a word is matched literally by ILIKE. */
const likePattern = (term: string) =>
  `%${term.replace(/[\\%_]/g, "\\$&")}%`;

/**
 * Every word must match the product name, its category name or description,
 * or be its department ("women", "men"), so "leather bag" and "women coat" both
 * work. Relevance scores name matches above category, and category above
 * description. Not cached: queries are open-ended, and caching each one would
 * grow the cache without bound. Call it inside a `<Suspense>` boundary.
 */
export async function searchProducts(
  filter: SearchFilter,
): Promise<Product[]> {
  const terms = searchTerms(filter.query);
  if (terms.length === 0) return [];

  const matches = terms.map((term) => {
    const pattern = likePattern(term);
    const inName = ilike(products.name, pattern);
    const inCategory = ilike(categories.name, pattern);
    const inDescription = ilike(products.description, pattern);
    const department = departments.find(({ slug }) => slug === term);
    const inDepartment = department
      ? eq(products.department, department.slug)
      : undefined;

    return {
      any: or(inName, inCategory, inDescription, inDepartment),
      score: sql`(case when ${inName} then 3 else 0 end
        + case when ${inCategory} or ${inDepartment ?? sql`false`} then 2 else 0 end
        + case when ${inDescription} then 1 else 0 end)`,
    };
  });

  const relevance = sql`(${sql.join(
    matches.map((match) => match.score),
    sql` + `,
  )}) desc`;

  const rows = await db
    .select(productColumns)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(
      and(
        ...matches.map((match) => match.any),
        filter.minCents !== undefined
          ? gte(products.priceCents, filter.minCents)
          : undefined,
        filter.maxCents !== undefined
          ? lte(products.priceCents, filter.maxCents)
          : undefined,
      ),
    )
    .orderBy(
      ...(filter.sort && filter.sort !== "relevance"
        ? orderFor(filter.sort)
        : [relevance, asc(products.id)]),
    );

  return rows satisfies Product[];
}

/** Slugs for `generateStaticParams`. Runs at build time, so it is not cached. */
export async function listProductSlugs() {
  const rows = await db
    .select({ slug: products.slug })
    .from(products)
    .orderBy(asc(products.id));

  return rows.map((row) => row.slug);
}
