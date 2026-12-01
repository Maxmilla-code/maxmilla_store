import type { Metadata } from "next";

import { Breadcrumb } from "@/components/breadcrumb";
import { ProductCard } from "@/components/product-card";
import { SectionHeading } from "@/components/section-heading";
import { getListings } from "@/lib/listing";
import { listProducts } from "@/lib/products";

export const metadata: Metadata = {
  title: "Collections",
  description: "Shop by category, from ready-to-wear to accessories.",
};

// Products shown per collection. The rest are one click away on its page.
const PREVIEW_COUNT = 4;

// One section per category in the database, each previewing its first
// products. The reads are cached, so the page is part of the static shell.
export default async function CollectionsPage() {
  const listings = await getListings();

  const collections = (
    await Promise.all(
      listings.map(async (listing) => {
        const category = listing.filter.category;
        if (!category) return null; // "new", "women" and "men" are not categories
        const products = await listProducts({ category });
        return products.length > 0 ? { listing, products } : null;
      }),
    )
  ).filter((collection) => collection !== null);

  return (
    <>
      <header className="page-container pt-8 pb-8 md:pt-12 md:pb-10">
        <Breadcrumb
          items={[{ label: "Home", href: "/" }, { label: "Collections" }]}
        />
        <h1 className="text-heading mt-4 uppercase">Collections</h1>
        <p className="text-muted mt-2 max-w-reading">
          Shop by category, from ready-to-wear to accessories.
        </p>
      </header>

      {collections.length > 0 ? (
        collections.map(({ listing, products }, collectionIndex) => (
          <section
            key={listing.slug}
            aria-labelledby={`${listing.slug}-title`}
            className="page-container pb-section"
          >
            <SectionHeading
              id={`${listing.slug}-title`}
              title={listing.title}
              href={`/${listing.slug}`}
              linkLabel={`View all ${products.length}`}
            />
            <p className="text-muted mt-2 max-w-reading">
              {listing.description}
            </p>
            <ul className="product-grid mt-6 md:mt-8">
              {products.slice(0, PREVIEW_COUNT).map((product, index) => (
                <li
                  key={product.slug}
                  // Keep the 3-column (md) grid full: show 3 of 4 there.
                  className={index >= 3 ? "md:max-lg:hidden" : undefined}
                >
                  <ProductCard
                    product={product}
                    priority={collectionIndex === 0}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="page-container text-muted pb-section">
          No collections yet.
        </p>
      )}
    </>
  );
}
