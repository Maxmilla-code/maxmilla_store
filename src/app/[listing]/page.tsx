import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Breadcrumb } from "@/components/breadcrumb";
import {
  ListingControls,
  type ControlMenu,
} from "@/components/listing-controls";
import { ProductCard } from "@/components/product-card";
import { ProductGridSkeleton } from "@/components/product-grid-skeleton";
import {
  getListing,
  getListings,
  getRefinements,
  listingFilter,
  listingHref,
  parseQuery,
  priceOptions,
  sortOptions,
  type Listing,
} from "@/lib/listing";
import { listProducts } from "@/lib/products";

type Params = Promise<{ listing: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateStaticParams() {
  return (await getListings()).map(({ slug }) => ({ listing: slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const listing = await getListing((await params).listing);
  if (!listing) return {};
  return { title: listing.title, description: listing.description };
}

// `params` is awaited inside Suspense (partial prefetching), and `searchParams`
// one level deeper, so the header can be part of the static shell while the
// filtered grid streams in.
export default function ListingPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Listing params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Listing({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const listing = await getListing((await params).listing);
  if (!listing) notFound();

  return (
    <>
      <ListingHeader listing={listing} />
      <Suspense fallback={<ResultsFallback />}>
        <Results listing={listing} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function ListingHeader({ listing }: { listing: Listing }) {
  return (
    <header className="page-container pt-8 pb-4 md:pt-12 md:pb-6">
      <Breadcrumb
        items={[{ label: "Home", href: "/" }, { label: listing.title }]}
      />
      <h1 className="text-heading mt-4 uppercase">{listing.title}</h1>
      <p className="text-muted mt-2 max-w-reading">{listing.description}</p>
    </header>
  );
}

async function Results({
  listing,
  searchParams,
}: {
  listing: Listing;
  searchParams: SearchParams;
}) {
  const refinements = await getRefinements(listing);
  const query = parseQuery(listing, await searchParams, refinements);
  const items = await listProducts(listingFilter(listing, query));
  const activePrice = priceOptions.find((option) => option.key === query.price);

  const menus: ControlMenu[] = [
    {
      id: "price",
      label: "Price",
      activeLabel: activePrice ? `Price: ${activePrice.label}` : undefined,
      options: [
        {
          label: "Any price",
          href: listingHref(listing, query, { price: null }),
          active: query.price === null,
        },
        ...priceOptions.map((option) => ({
          label: option.label,
          href: listingHref(listing, query, { price: option.key }),
          active: query.price === option.key,
        })),
      ],
    },
    {
      id: "sort",
      label: "Sort",
      options: sortOptions.map((option) => ({
        label: option.label,
        href: listingHref(listing, query, { sort: option.key }),
        active: query.sort === option.key,
      })),
    },
  ];

  const tabs = [
    { slug: null, label: "All" },
    ...refinements.map(({ slug, label }) => ({ slug, label })),
  ];

  return (
    <>
      <nav
        aria-label={`Browse ${listing.title} by ${listing.refineBy}`}
        className="page-container"
      >
        <ul className="scroll-x gap-6 md:gap-8">
          {tabs.map((tab) => {
            const active = query.refine === tab.slug;
            return (
              <li key={tab.label} className="shrink-0">
                <Link
                  href={listingHref(listing, query, { refine: tab.slug })}
                  scroll={false}
                  aria-current={active ? "true" : undefined}
                  className={`text-label inline-flex min-h-11 items-center whitespace-nowrap uppercase ${
                    active
                      ? "underline decoration-1 underline-offset-8"
                      : "text-muted hover:text-foreground link-quiet"
                  }`}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <ListingControls menus={menus} count={items.length} />

      <section
        aria-label="Products"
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
          <div className="py-section text-center">
            <p className="text-heading">No pieces match these filters</p>
            <p className="text-muted mt-3">
              Try a different price range or category.
            </p>
            <Link
              href={listingHref(listing, query, { refine: null, price: null })}
              scroll={false}
              className="btn btn-secondary mt-6"
            >
              Clear filters
            </Link>
          </div>
        )}
      </section>
    </>
  );
}

function ResultsFallback() {
  return (
    <>
      <div className="min-h-11" />
      <div className="border-line min-h-12 border-y" />
      <div className="page-container pt-6 pb-section md:pt-8">
        <ProductGridSkeleton />
      </div>
    </>
  );
}

// Shown while `params` resolves (unlisted URLs and first paint of a transition).
function PageFallback() {
  return (
    <>
      <div className="page-container pt-8 pb-4 md:pt-12 md:pb-6">
        <div className="bg-surface h-8 w-48 animate-pulse" />
      </div>
      <ResultsFallback />
    </>
  );
}
