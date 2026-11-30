import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { Breadcrumb } from "@/components/breadcrumb";
import { ProductCard } from "@/components/product-card";
import { SectionHeading } from "@/components/section-heading";
import { formatPrice } from "@/lib/catalog";
import {
  departments,
  getProductBySlug,
  getRelatedProducts,
  getStock,
  listProductSlugs,
  type Product,
  type StockStatus,
} from "@/lib/products";

type Params = Promise<{ slug: string }>;

export async function generateStaticParams() {
  return (await listProductSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const product = await getProductBySlug((await params).slug);
  if (!product) return {};
  return { title: product.name, description: product.description };
}

// Every product in the database is prerendered. A slug that is not in it
// renders the not-found page.
export default async function ProductPage({ params }: { params: Params }) {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();

  return <ProductDetail product={product} />;
}

async function ProductDetail({ product }: { product: Product }) {
  const department = departments.find((d) => d.slug === product.department)!;
  const category = { slug: product.category, label: product.categoryName };
  // Department pages narrow by category, so one URL covers all four.
  const categoryHref = `/${department.slug}?category=${category.slug}`;
  const stock = getStock(product.stockQuantity);
  const related = await getRelatedProducts(
    product.slug,
    product.department,
    product.category,
  );

  return (
    <>
      <div className="page-container pt-6 pb-6 md:pt-8">
        <Breadcrumb
          items={[
            { label: "Home", href: "/" },
            { label: department.label, href: `/${department.slug}` },
            { label: category.label, href: categoryHref },
            { label: product.name },
          ]}
        />
      </div>

      <section aria-labelledby="product-title" className="page-container">
        <div className="grid items-start gap-y-8 lg:grid-cols-12 lg:gap-x-12 xl:gap-x-20">
          {/* The image leads. It bleeds to the screen edges on mobile. */}
          <div className="media-frame -mx-gutter lg:col-span-7 lg:mx-0">
            <Image
              src={product.image}
              alt={product.alt}
              fill
              priority
              sizes="(min-width: 1024px) 58vw, 100vw"
              className="object-cover mix-blend-multiply"
            />
          </div>

          <div className="lg:sticky lg:top-header lg:col-span-5 lg:py-8">
            <p className="text-label text-muted uppercase">
              <Link href={categoryHref} className="link-quiet">
                {category.label}
              </Link>
              {product.isNew && " · New"}
            </p>
            <h1 id="product-title" className="text-heading mt-3">
              {product.name}
            </h1>
            <p className="text-title mt-4">{formatPrice(product.priceCents)}</p>
            <StockState status={stock.status} label={stock.label} />

            <p className="text-muted mt-6 max-w-reading">
              {product.description}
            </p>

            <div className="mt-8">
              {stock.status === "out-of-stock" ? (
                <button
                  type="button"
                  disabled
                  className="btn btn-primary btn-block"
                >
                  Sold out
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-block">
                  Add to bag
                </button>
              )}
            </div>

            <div className="border-line mt-10 border-b">
              <Disclosure title="Details">
                <dl className="grid grid-cols-[6rem_1fr] gap-y-2">
                  <dt>Department</dt>
                  <dd className="text-foreground">{department.label}</dd>
                  <dt>Category</dt>
                  <dd className="text-foreground">{category.label}</dd>
                  <dt>Availability</dt>
                  <dd className="text-foreground">{stock.label}</dd>
                </dl>
              </Disclosure>
              <Disclosure title="Shipping and returns">
                <p>
                  Complimentary shipping on orders over $250. Return unworn
                  items within 30 days.
                </p>
              </Disclosure>
            </div>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section aria-labelledby="related-title" className="section-y">
          <div className="page-container">
            <SectionHeading
              id="related-title"
              title="You may also like"
              href={categoryHref}
              linkLabel={`More ${category.label.toLowerCase()}`}
            />
            <ul className="product-grid mt-6 md:mt-8">
              {related.map((item, index) => (
                <li
                  key={item.slug}
                  // Keep the 3-column (md) grid full: show 3 of 4 there.
                  className={index >= 3 ? "md:max-lg:hidden" : undefined}
                >
                  <ProductCard product={item} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}

function StockState({ status, label }: { status: StockStatus; label: string }) {
  const dot = {
    "in-stock": "bg-accent",
    "low-stock": "bg-foreground",
    "out-of-stock": "bg-line-strong",
  }[status];

  return (
    <p className="text-caption mt-3 flex items-center gap-2">
      <span aria-hidden className={`size-2 rounded-full ${dot}`} />
      {label}
    </p>
  );
}

// Native <details>: no JavaScript, keyboard accessible by default.
function Disclosure({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="group border-line border-t">
      <summary className="text-label flex min-h-12 cursor-pointer list-none items-center justify-between uppercase">
        {title}
        <svg
          aria-hidden
          viewBox="0 0 10 10"
          className="h-2.5 w-2.5 shrink-0 transition-transform group-open:rotate-45"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
        >
          <path d="M5 0v10M0 5h10" />
        </svg>
      </summary>
      <div className="text-caption text-muted pb-5">{children}</div>
    </details>
  );
}