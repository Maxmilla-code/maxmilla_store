import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Breadcrumb } from "@/components/breadcrumb";
import {
  ListingControls,
  type ControlMenu,
} from "@/components/listing-controls";
import { ProductCard } from "@/components/product-card";
import { ProductGridSkeleton } from "@/components/product-grid-skeleton";
import { SearchForm } from "@/components/search-form";
import { SectionHeading } from "@/components/section-heading";
import { priceOptions } from "@/lib/listing";
import { getNewArrivals, listCategories, searchProducts } from "@/lib/products";
import {
  MAX_QUERY_LENGTH,
  parseSearchQuery,
  searchHref,
  searchPriceBounds,
  searchSortOptions,
  type SearchQuery,
} from "@/lib/search";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = {
  title: "Search",
  description: "Search every piece in the collection.",
  // Result pages are endless variations of the same catalogue.
  robots: { index: false },
};

// The heading is part of the static shell. `searchParams` is read one level
// down, so the form appears at once and the results stream in after it.
export default function SearchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <header className="page-container pt-8 pb-4 md:pt-12 md:pb-6">
        <Breadcrumb
          items={[{ label: "Home", href: "/" }, { label: "Search" }]}
        />
        <h1 className="text-heading mt-4 uppercase">Search</h1>
      </header>
      <Suspense fallback={<SearchFallback />}>
        <Search searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Search({ searchParams }: { searchParams: SearchParams }) {
  const query = parseSearchQuery(await searchParams);

  return (
    <>
      <div className="page-container pb-6 md:pb-8">
        <div className="max-w-reading">
          <SearchForm
            defaultValue={query.q}
            maxLength={MAX_QUERY_LENGTH}
            autoFocus={!query.q}
          />
        </div>
      </div>
      <Suspense fallback={<ResultsFallback />}>
        {query.q ? <Results query={query} /> : <Suggestions />}
      </Suspense>
    </>
  );
}

async function Results({ query }: { query: SearchQuery }) {
  const items = await searchProducts({
    query: query.q,
    sort: query.sort,
    ...searchPriceBounds(query),
  });
  const activePrice = priceOptions.find((option) => option.key === query.price);

  const menus: ControlMenu[] = [
    {
      id: "price",
      label: "Price",
      activeLabel: activePrice ? `Price: ${activePrice.label}` : undefined,
      options: [
        {
          label: "Any price",
          href: searchHref(query, { price: null }),
          active: query.price === null,
        },
        ...priceOptions.map((option) => ({
          label: option.label,
          href: searchHref(query, { price: option.key }),
          active: query.price === option.key,
        })),
      ],
    },
    {
      id: "sort",
      label: "Sort",
      options: searchSortOptions.map((option) => ({
        label: option.label,
        href: searchHref(query, { sort: option.key }),
        active: query.sort === option.key,
      })),
    },
  ];

  return (
    <>
      <ListingControls menus={menus} count={items.length} />

      <section
        aria-label={`Results for \u201c${query.q}\u201d`}
        className="page-container pt-6 pb-section md:pt-8"
      >
        {items.length > 0 ? (
          <ul className="product-grid">
            {items.map((product, index) => (
              <li key={product.slug}>
                <ProductCard product={product} priority={index < 4} />
              </li>
            ))}
          </ul>
        ) : (
          <NoResults query={query} />
        )}
      </section>
    </>
  );
}

function NoResults({ query }: { query: SearchQuery }) {
  return (
    <div className="py-section text-center">
      <p className="text-heading break-words">
        No results for &ldquo;{query.q}&rdquo;
      </p>
      {query.price ? (
        <>
          <p className="text-muted mt-3">Try a wider price range.</p>
          <Link
            href={searchHref(query, { price: null })}
            scroll={false}
            className="btn btn-secondary mt-6"
          >
            Clear price filter
          </Link>
        </>
      ) : (
        <>
          <p className="text-muted mt-3">
            Check the spelling, or try a more general word.
          </p>
          <div className="mt-8">
            <BrowseLinks centered />
          </div>
        </>
      )}
    </div>
  );
}

// Before a query is typed: a way into the catalogue.
async function Suggestions() {
  const arrivals = await getNewArrivals(4);

  return (
    <>
      <section
        aria-label="Browse"
        className="page-container pb-section"
      >
        <p className="text-label uppercase">Browse</p>
        <div className="mt-4">
          <BrowseLinks />
        </div>
      </section>

      {arrivals.length > 0 && (
        <section
          aria-labelledby="search-arrivals-title"
          className="page-container pb-section"
        >
          <SectionHeading
            id="search-arrivals-title"
            title="New arrivals"
            href="/new"
          />
          <ul className="product-grid mt-6 md:mt-8">
            {arrivals.map((product, index) => (
              <li
                key={product.slug}
                // Keep the 3-column (md) grid full: show 3 of 4 there.
                className={index >= 3 ? "md:max-lg:hidden" : undefined}
              >
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

async function BrowseLinks({ centered = false }: { centered?: boolean }) {
  const categories = await listCategories();
  const links = [
    { label: "New arrivals", href: "/new" },
    ...categories.map(({ slug, name }) => ({ label: name, href: `/${slug}` })),
  ];

  return (
    <ul
      className={`flex flex-wrap gap-2 ${centered ? "justify-center" : ""}`}
    >
      {links.map((link) => (
        <li key={link.href}>
          <Link href={link.href} className="btn btn-secondary btn-sm">
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SearchFallback() {
  return (
    <>
      <div className="page-container pb-6 md:pb-8">
        <div className="bg-surface h-12 max-w-reading animate-pulse" />
      </div>
      <ResultsFallback />
    </>
  );
}

function ResultsFallback() {
  return (
    <div className="page-container pt-6 pb-section md:pt-8">
      <ProductGridSkeleton />
    </div>
  );
}
