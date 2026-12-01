import { first, priceOptions, type PriceKey } from "@/lib/listing";
import type { ProductFilter, SearchSort } from "@/lib/products";

// The /search page. Like the listings, its state lives in the URL
// (?q=wool&price=under-500&sort=newest) so every result page is linkable and
// renders on the server. The query itself runs in SQL (searchProducts in
// src/lib/products.ts).

export const MAX_QUERY_LENGTH = 80;

export const searchSortOptions = [
  { key: "relevance", label: "Relevance" },
  { key: "newest", label: "Newest" },
  { key: "price-asc", label: "Price: low to high" },
  { key: "price-desc", label: "Price: high to low" },
] as const satisfies readonly { key: SearchSort; label: string }[];

export type SearchQuery = {
  q: string;
  price: PriceKey | null;
  sort: SearchSort;
};

type RawSearchParams = Record<string, string | string[] | undefined>;

/** Reads the URL, ignoring any value that is not a known option. */
export function parseSearchQuery(raw: RawSearchParams): SearchQuery {
  const price = first(raw.price);
  const sort = first(raw.sort);

  return {
    q: (first(raw.q) ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_QUERY_LENGTH),
    price: priceOptions.find((option) => option.key === price)?.key ?? null,
    sort:
      searchSortOptions.find((option) => option.key === sort)?.key ??
      "relevance",
  };
}

/** Builds a search URL, applying `change` on top of the current query. */
export function searchHref(
  query: SearchQuery,
  change: Partial<SearchQuery> = {},
) {
  const next = { ...query, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.price) params.set("price", next.price);
  if (next.sort !== "relevance") params.set("sort", next.sort);
  const search = params.toString();
  return search ? `/search?${search}` : "/search";
}

/** The visitor's price range as bounds for `searchProducts`. */
export function searchPriceBounds(
  query: SearchQuery,
): Pick<ProductFilter, "minCents" | "maxCents"> {
  const price = priceOptions.find((option) => option.key === query.price);
  if (!price) return {};
  return {
    minCents: "min" in price ? price.min : undefined,
    maxCents: "max" in price ? price.max : undefined,
  };
}
