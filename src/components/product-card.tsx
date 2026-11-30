import Image from "next/image";
import Link from "next/link";

import { formatPrice } from "@/lib/catalog";
import { getStock, type Product } from "@/lib/products";

export function ProductCard({
  product,
  priority = false,
}: {
  product: Product;
  /** Preload the image. Only for cards visible without scrolling. */
  priority?: boolean;
}) {
  return (
    <article>
      <Link href={`/products/${product.slug}`} className="group block">
        <div className="media-frame">
          <Image
            src={product.image}
            alt={product.alt}
            fill
            priority={priority}
            sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
            // Product photos sit on light backdrops; multiply blends them into
            // the frame so every tile reads as the same quiet grey.
            className="object-cover mix-blend-multiply transition-transform duration-500 group-hover:scale-[1.03]"
          />
          {product.isNew && (
            // A white tag stays legible on every photo, light or dark.
            <span className="text-label bg-background absolute top-2 left-2 px-2 py-1 uppercase">
              New
            </span>
          )}
        </div>
        {/* Name over price: stays readable at two columns on a phone. */}
        <div className="mt-3 space-y-0.5">
          <h3 className="text-caption underline-offset-4 group-hover:underline">
            {product.name}
          </h3>
          <p className="text-caption text-muted">
            {formatPrice(product.priceCents)}
            {getStock(product.stockQuantity).status === "out-of-stock" &&
              " · Sold out"}
          </p>
        </div>
      </Link>
    </article>
  );
}
