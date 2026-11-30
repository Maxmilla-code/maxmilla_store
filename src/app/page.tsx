import Image from "next/image";
import Link from "next/link";

import { ProductCard } from "@/components/product-card";
import { SectionHeading } from "@/components/section-heading";
import { collections, editorialImages, heroImage } from "@/lib/catalog";
import { getNewArrivals } from "@/lib/products";

// The announcement bar already covers shipping, so these say something else.
const services = [
  {
    title: "Gift wrapping",
    text: "Complimentary on every order, with a handwritten note.",
  },
  {
    title: "Easy returns",
    text: "Return unworn items within 30 days.",
  },
  {
    title: "Client service",
    text: "Our advisors are available seven days a week.",
  },
];

async function NewArrivals() {
  const products = await getNewArrivals(8);

  return (
    <div className="product-grid">
      {products.map((product, index) => (
        <div
          key={product.slug}
          // Keep the 3-column (md) grid full: show 6 of 8 there.
          className={index >= 6 ? "md:max-lg:hidden" : undefined}
        >
          <ProductCard product={product} />
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <>
      {/* Hero: full-bleed editorial image with the message set over it. */}
      <section aria-labelledby="hero-title" className="relative">
        <div className="bg-surface relative aspect-4/5 overflow-hidden md:aspect-auto md:h-[calc(100svh-var(--spacing-header)-2.5rem)] md:max-h-[56rem] md:min-h-[32rem]">
          <Image
            src={heroImage.src}
            alt={heroImage.alt}
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
        </div>
        <div className="absolute inset-x-0 bottom-0 pb-8 md:pb-14">
          <div className="page-container">
            {/* Difference blend keeps the copy legible over both the white
                backdrop and the black garment in the photo. */}
            <p className="text-label mb-3 text-white mix-blend-difference uppercase">
              The new season
            </p>
            <h1
              id="hero-title"
              className="text-display max-w-3xl text-balance text-white mix-blend-difference uppercase"
            >
              Quiet shapes, bold lines
            </h1>
            <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-2">
              {/* White-filled so it reads over the black garment and the
                  white backdrop alike. */}
              <Link href="/new" className="btn btn-secondary">
                Shop new arrivals
              </Link>
              <Link
                href="/women"
                className="link-cta py-3 text-white mix-blend-difference"
              >
                Discover women
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Collections: the images lead, so no section heading is needed. */}
      <section aria-labelledby="collections-title" className="section-y">
        <h2 id="collections-title" className="sr-only">
          Collections
        </h2>
        <div className="page-container">
          <ul className="scroll-row">
            {collections.map((collection) => (
              // The middle tile sits lower from md up for an editorial rhythm.
              <li key={collection.slug} className="md:even:mt-16">
                <Link href={`/${collection.slug}`} className="group block">
                  <div className="media-frame">
                    <Image
                      src={collection.image}
                      alt={collection.alt}
                      fill
                      sizes="(min-width: 768px) 33vw, 78vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="mt-4">
                    <h3 className="text-title uppercase underline-offset-4 group-hover:underline">
                      {collection.title}
                    </h3>
                    <p className="text-caption text-muted mt-1">
                      {collection.description}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* New arrivals: product-focused grid */}
      <section
        aria-labelledby="arrivals-title"
        className="page-container pb-section"
      >
        <SectionHeading
          id="arrivals-title"
          title="New arrivals"
          href="/new"
        />
        <div className="mt-6 md:mt-8">
          {/* A cached read, so it is part of the static shell and needs no
              Suspense boundary. */}
          <NewArrivals />
        </div>
      </section>

      {/* Editorial: asymmetric image + copy, copy anchored to the image base */}
      <section aria-labelledby="edit-title" className="bg-surface section-y">
        <div className="page-container grid items-end gap-8 md:grid-cols-12 md:gap-x-12 lg:gap-x-20">
          <div className="media-frame md:col-span-7">
            <Image
              src={editorialImages.tailoring.src}
              alt={editorialImages.tailoring.alt}
              fill
              sizes="(min-width: 768px) 58vw, 100vw"
              className="object-cover"
            />
          </div>
          <div className="md:col-span-5 md:pb-2">
            <h2
              id="edit-title"
              className="text-heading lg:text-display text-balance uppercase"
            >
              The tailoring edit
            </h2>
            <p className="text-muted mt-6 max-w-sm">
              Sharp shoulders, fluid trousers and a palette pared back to what
              matters. Pieces designed to be worn on repeat.
            </p>
            <Link href="/women" className="link-cta mt-4 inline-block py-3">
              Explore the edit
            </Link>
          </div>
        </div>
      </section>

      {/* Campaign banner */}
      <section aria-labelledby="campaign-title" className="relative">
        <div className="bg-surface relative aspect-4/5 overflow-hidden md:aspect-21/9">
          <Image
            src={editorialImages.campaign.src}
            alt={editorialImages.campaign.alt}
            fill
            sizes="100vw"
            className="object-cover object-center md:object-[50%_38%]"
          />
          {/* Darkens only where the copy sits, so the photo stays bright. */}
          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-black/10 to-transparent" />
        </div>
        <div className="absolute inset-x-0 bottom-0 pb-8 text-white md:pb-14">
          <div className="page-container">
            <h2
              id="campaign-title"
              className="text-display max-w-2xl text-balance uppercase"
            >
              Made for the way you move
            </h2>
            <Link
              href="/women"
              className="link-cta mt-2 inline-block py-3 text-white"
            >
              Shop the look
            </Link>
          </div>
        </div>
      </section>

      {/* Services */}
      <section aria-label="Services">
        <ul className="page-container divide-line grid divide-y md:grid-cols-3 md:divide-x md:divide-y-0">
          {services.map((service) => (
            <li key={service.title} className="py-8 md:px-8 md:first:pl-0">
              <h3 className="text-label uppercase">{service.title}</h3>
              <p className="text-caption text-muted mt-2">{service.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
