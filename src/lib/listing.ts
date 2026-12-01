import {
  departments,
  listCategories,
  type ProductFilter,
  type ProductSort,
} from "@/lib/products";

// Product listing pages (/women, /bags, /new, ...). Filter and sort state lives
// in the URL so every view is linkable and renders on the server. This file
// only describes listings and parses the URL; the query itself runs in SQL
// (see listProducts in src/lib/products.ts).

export const sortOptions = [
  { key: "featured", label: "Featured" },
  { key: "newest", label: "Newest" },
  { key: "price-asc", label: "Price: low to high" },
  { key: "price-desc", label: "Price: high to low" },
] as const satisfies readonly { key: ProductSort; label: string }[];

/** Ranges are inclusive and in cents, matching `price_cents`. */
export const priceOptions = [
  { key: "under-500", label: "Under KES 500", max: 49_999 },
  { key: "500-1000", label: "KES 500\u20131,000", min: 50_000, max: 100_000 },
  { key: "over-1000", label: "Over KES 1,000", min: 100_001 },
] as const satisfies readonly {
  key: string;
  label: string;
  min?: number;
  max?: number;
}[];

export type SortKey = (typeof sortOptions)[number]["key"];
export type PriceKey = (typeof priceOptions)[number]["key"];

export type Refinement = { slug: string; label: string };

export type Listing = {
  slug: string;
  title: string;
  description: string;
  /** The attribute the tab row above the grid narrows by. */
  refineBy: "category" | "department";
  /** What the listing always shows, before the visitor narrows it. */
  filter: ProductFilter;
  /** Sort used when the URL has none. Defaults to "featured". */
  defaultSort?: SortKey;
};

const defaultSortOf = (listing: Listing): SortKey =>
  listing.defaultSort ?? "featured";

const departmentListings: Listing[] = [
  {
    slug: "new",
    title: "New arrivals",
    description: "The latest pieces, just in.",
    refineBy: "category",
    filter: { isNew: true },
    // Most recently added first.
    defaultSort: "newest",
  },
  {
    slug: "women",
    title: "Women",
    description: "Ready-to-wear, bags, shoes and accessories.",
    refineBy: "category",
    filter: { department: "women" },
  },
  {
    slug: "men",
    title: "Men",
    description: "Tailoring, leather goods and everyday staples.",
    refineBy: "category",
    filter: { department: "men" },
  },
];

// Page copy for the category listings. A category added to the database
// without an entry here falls back to its own description.
const categoryBlurbs: Record<string, string> = {
  "ready-to-wear": "Coats, knitwear, shirts and dresses.",
  bags: "Totes, satchels and crossbodies in smooth leather.",
  shoes: "Loafers, boots, heels and sneakers.",
  accessories: "Eyewear, watches, scarves and small leather goods.",
};

/** Departments and "new" first, then one listing per category in the database. */
export async function getListings(): Promise<Listing[]> {
  const categories = await listCategories();
  const taken = new Set(departmentListings.map((listing) => listing.slug));

  return [
    ...departmentListings,
    ...categories
      .filter((category) => !taken.has(category.slug))
      .map(
        (category): Listing => ({
          slug: category.slug,
          title: category.name,
          description: categoryBlurbs[category.slug] ?? category.description,
          refineBy: "department",
          filter: { category: category.slug },
        }),
      ),
  ];
}

export async function getListing(slug: string) {
  return (await getListings()).find((listing) => listing.slug === slug);
}

export async function getRefinements(
  listing: Listing,
): Promise<readonly Refinement[]> {
  if (listing.refineBy === "department") {
    return departments.map(({ slug, label }) => ({ slug, label }));
  }
  return (await listCategories()).map(({ slug, name }) => ({
    slug,
    label: name,
  }));
}

export type ListingQuery = {
  refine: string | null;
  price: PriceKey | null;
  sort: SortKey;
};

type RawSearchParams = Record<string, string | string[] | undefined>;

export function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** Reads the URL, ignoring any value that is not a known option. */
export function parseQuery(
  listing: Listing,
  raw: RawSearchParams,
  refinements: readonly Refinement[],
): ListingQuery {
  const refine = first(raw[listing.refineBy]);
  const price = first(raw.price);
  const sort = first(raw.sort);

  return {
    refine: refinements.some((item) => item.slug === refine)
      ? (refine ?? null)
      : null,
    price: priceOptions.find((option) => option.key === price)?.key ?? null,
    sort:
      sortOptions.find((option) => option.key === sort)?.key ??
      defaultSortOf(listing),
  };
}

/** Builds a listing URL, applying `change` on top of the current query. */
export function listingHref(
  listing: Listing,
  query: ListingQuery,
  change: Partial<ListingQuery> = {},
) {
  const next = { ...query, ...change };
  const params = new URLSearchParams();
  if (next.refine) params.set(listing.refineBy, next.refine);
  if (next.price) params.set("price", next.price);
  if (next.sort !== defaultSortOf(listing)) params.set("sort", next.sort);
  const search = params.toString();
  return search ? `/${listing.slug}?${search}` : `/${listing.slug}`;
}

/** The listing's own filter with the visitor's refinements on top. */
export function listingFilter(
  listing: Listing,
  query: ListingQuery,
): ProductFilter {
  const price = priceOptions.find((option) => option.key === query.price);
  const filter: ProductFilter = { ...listing.filter, sort: query.sort };

  if (query.refine) {
    if (listing.refineBy === "category") filter.category = query.refine;
    else filter.department = query.refine as ProductFilter["department"];
  }
  if (price) {
    filter.minCents = "min" in price ? price.min : undefined;
    filter.maxCents = "max" in price ? price.max : undefined;
  }
  return filter;
}
