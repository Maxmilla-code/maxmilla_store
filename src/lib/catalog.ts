// Editorial content for the storefront (collection tiles, hero and campaign
// images) and shared helpers. Products and categories live in the database;
// see src/lib/products.ts.
// Images are free-to-use photos from Unsplash (https://unsplash.com/license).

// Source widths must match images.remotePatterns[].search in next.config.ts.
// Use "wide" only for full-bleed images; cards and tiles use the default.
const UNSPLASH_WIDTHS = { default: 1200, wide: 2000 } as const;

export function unsplash(
  photoId: string,
  size: keyof typeof UNSPLASH_WIDTHS = "default",
) {
  const width = UNSPLASH_WIDTHS[size];
  return `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&q=70&w=${width}`;
}

// The store sells in Kenyan shillings (KES), the currency M-Pesa charges in.
// Prices are integer cents (1/100 of a shilling); 185000 is KES 1,850.
const CURRENCY = "KES";

const wholePriceFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: CURRENCY,
  maximumFractionDigits: 0,
});

const exactPriceFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: CURRENCY,
});

/** Formats integer cents. Whole-shilling prices drop the ".00". */
export function formatPrice(cents: number) {
  const formatter =
    cents % 100 === 0 ? wholePriceFormatter : exactPriceFormatter;
  return formatter.format(cents / 100);
}

export type Collection = {
  slug: string;
  title: string;
  description: string;
  image: string;
  alt: string;
};

export const collections: Collection[] = [
  {
    slug: "women",
    title: "Women",
    description: "Ready-to-wear and knitwear",
    image: unsplash("1562151270-c7d22ceb586a"),
    alt: "Woman in a yellow long-sleeved dress against a blue sky",
  },
  {
    slug: "men",
    title: "Men",
    description: "Tailoring and everyday staples",
    image: unsplash("1761637322362-113b4f6c633c"),
    alt: "Man in a black outfit seated on a chair",
  },
  {
    slug: "accessories",
    title: "Accessories",
    description: "Eyewear, watches and leather goods",
    image: unsplash("1538329972958-465d6d2144ed"),
    alt: "Woman holding her sunglasses",
  },
];

export const heroImage = {
  src: unsplash("1603189343302-e603f7add05a", "wide"),
  alt: "Person in a wide-sleeved black jacket posing in silhouette against a white background",
};

export const editorialImages = {
  tailoring: {
    src: unsplash("1580478491436-fd6a937acc9e"),
    alt: "Woman in a red blazer sitting on stairs",
  },
  campaign: {
    src: unsplash("1613915617430-8ab0fd7c6baf", "wide"),
    alt: "Person in a blazer and trousers with a hand in a pocket",
  },
};
