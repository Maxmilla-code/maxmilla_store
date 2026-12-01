// The shopping bag as pure data and rules. No cookies, no database: src/lib/bag.ts
// loads and stores it, and the Server Actions in src/app/bag/actions.ts drive it.
//
// What is stored (in the `bag` cookie) is only product slugs and quantities.
// Prices, names and stock always come from the database at the moment they are
// needed, so a stored bag can never carry a stale or tampered price. Everything
// read back from the cookie is treated as untrusted input.

/** Lines in a bag. Keeps the cookie far below the 4 KB browser limit. */
export const MAX_LINES = 20;
/** Units of one product, whatever the stock. */
export const MAX_LINE_QUANTITY = 10;

// Twenty lines of long slugs still fit; anything bigger is not a bag we wrote.
const MAX_COOKIE_LENGTH = 3000;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** What the cookie holds. */
export type StoredLine = { slug: string; quantity: number };

/** The live facts about a product that the bag needs. */
export type LiveProduct = {
  slug: string;
  name: string;
  /** Integer cents. */
  priceCents: number;
  image: string;
  alt: string;
  stockQuantity: number;
};

export type LiveProducts = ReadonlyMap<string, LiveProduct>;

export const isValidSlug = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 100 && slugPattern.test(value);

// ---------------------------------------------------------------- cookie ----

/**
 * Reads the cookie value defensively. Anything unexpected (bad JSON, wrong
 * shapes, fractions, negatives, odd slugs) is dropped rather than failing, so a
 * damaged cookie gives an emptier bag, never an error. Repeated slugs are
 * merged, and quantities and the number of lines are capped.
 */
export function parseBag(raw: string | undefined | null): StoredLine[] {
  if (!raw || raw.length > MAX_COOKIE_LENGTH) return [];

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];

  const merged = new Map<string, number>();
  for (const entry of data) {
    if (!Array.isArray(entry) || entry.length !== 2) continue;
    const [slug, quantity] = entry as [unknown, unknown];
    if (!isValidSlug(slug)) continue;
    if (typeof quantity !== "number" || !Number.isInteger(quantity)) continue;
    if (quantity < 1) continue;
    merged.set(
      slug,
      Math.min((merged.get(slug) ?? 0) + quantity, MAX_LINE_QUANTITY),
    );
  }

  return [...merged]
    .slice(0, MAX_LINES)
    .map(([slug, quantity]) => ({ slug, quantity }));
}

export const serializeBag = (lines: readonly StoredLine[]) =>
  JSON.stringify(lines.map((line) => [line.slug, line.quantity]));

/** Units in the bag as stored, for the header. No database needed. */
export const countStored = (lines: readonly StoredLine[]) =>
  lines.reduce((total, line) => total + line.quantity, 0);

// ----------------------------------------------------------------- limits ---

/** The most of a product that may be in the bag right now. */
export const limitFor = (product: Pick<LiveProduct, "stockQuantity">) =>
  Math.max(0, Math.min(product.stockQuantity, MAX_LINE_QUANTITY));

/**
 * The bag as it should be stored after a change: lines whose product no longer
 * exists are dropped, and quantities are brought down to what is in stock. A
 * sold-out line is kept (as it is), so the customer sees why it cannot be
 * bought and removes it themselves.
 */
export function settle(
  lines: readonly StoredLine[],
  live: LiveProducts,
): StoredLine[] {
  const settled: StoredLine[] = [];
  for (const line of lines) {
    const product = live.get(line.slug);
    if (!product) continue;
    const limit = limitFor(product);
    settled.push({
      slug: line.slug,
      quantity: limit > 0 ? Math.min(line.quantity, limit) : line.quantity,
    });
  }
  return settled;
}

// -------------------------------------------------------------- mutations ---

export type Change = {
  lines: StoredLine[];
  /** Whether the bag ended up as the customer asked. */
  ok: boolean;
  /** Something to tell the customer, if anything. */
  message: string | null;
};

const unchanged = (lines: readonly StoredLine[], message: string): Change => ({
  lines: [...lines],
  ok: false,
  message,
});

function limitMessage(product: LiveProduct, quantity: number) {
  return product.stockQuantity < MAX_LINE_QUANTITY
    ? `Only ${product.stockQuantity} available. Your bag has ${quantity}.`
    : `You can buy up to ${MAX_LINE_QUANTITY} of each product.`;
}

/** Adds `quantity` units, never going past the stock or the per-line limit. */
export function addLine(
  lines: readonly StoredLine[],
  slug: string,
  quantity: number,
  product: LiveProduct | undefined,
): Change {
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_LINE_QUANTITY
  ) {
    return unchanged(
      lines,
      `Choose a quantity between 1 and ${MAX_LINE_QUANTITY}.`,
    );
  }
  if (!product) return unchanged(lines, "This product is no longer available.");

  const limit = limitFor(product);
  if (limit === 0) return unchanged(lines, "Sold out.");

  const existing = lines.find((line) => line.slug === slug)?.quantity ?? 0;
  if (existing === 0 && lines.length >= MAX_LINES) {
    return unchanged(lines, "Your bag is full. Remove something to add more.");
  }

  const wanted = existing + quantity;
  const next = Math.min(wanted, limit);
  const nextLines = existing
    ? lines.map((line) =>
        line.slug === slug ? { slug, quantity: next } : { ...line },
      )
    : [...lines.map((line) => ({ ...line })), { slug, quantity: next }];

  if (wanted > limit) {
    return {
      lines: nextLines,
      // Nothing was added when the bag already held the limit.
      ok: next > existing,
      message:
        next > existing
          ? limitMessage(product, next)
          : product.stockQuantity < MAX_LINE_QUANTITY
            ? `You already have all ${product.stockQuantity} in your bag.`
            : `You can buy up to ${MAX_LINE_QUANTITY} of each product.`,
    };
  }
  return { lines: nextLines, ok: true, message: null };
}

/** Sets a line to exactly `quantity` (0 removes it), within the limits. */
export function setLine(
  lines: readonly StoredLine[],
  slug: string,
  quantity: number,
  product: LiveProduct | undefined,
): Change {
  if (
    !Number.isInteger(quantity) ||
    quantity < 0 ||
    quantity > MAX_LINE_QUANTITY
  ) {
    return unchanged(
      lines,
      `Choose a quantity between 1 and ${MAX_LINE_QUANTITY}.`,
    );
  }
  if (!lines.some((line) => line.slug === slug)) {
    return unchanged(lines, "That item is not in your bag.");
  }
  if (quantity === 0) return removeLine(lines, slug);
  if (!product) {
    return {
      ...removeLine(lines, slug),
      ok: false,
      message: "This product is no longer available, so it was removed.",
    };
  }

  const limit = limitFor(product);
  if (limit === 0) return unchanged(lines, "Sold out.");

  const next = Math.min(quantity, limit);
  return {
    lines: lines.map((line) =>
      line.slug === slug ? { slug, quantity: next } : { ...line },
    ),
    ok: next === quantity,
    message: next === quantity ? null : limitMessage(product, next),
  };
}

export function removeLine(
  lines: readonly StoredLine[],
  slug: string,
): Change {
  return {
    lines: lines.filter((line) => line.slug !== slug).map((line) => ({ ...line })),
    ok: true,
    message: null,
  };
}

// ------------------------------------------------------------- reconcile ----

export type BagLineStatus = "ok" | "reduced" | "sold-out";

/** A line as the bag page shows it: stored quantity checked against live data. */
export type BagLine = {
  slug: string;
  name: string;
  image: string;
  alt: string;
  /** Live price of one unit, cents. */
  priceCents: number;
  /** What will be bought: the stored quantity, capped by stock. 0 when sold out. */
  quantity: number;
  /** The most the customer can have of this product right now. */
  maxQuantity: number;
  /** Units on hand. */
  stock: number;
  status: BagLineStatus;
  notice: string | null;
  /** `priceCents * quantity`, cents. */
  lineTotalCents: number;
};

export type Bag = {
  lines: BagLine[];
  /** Sum of line totals, cents. Sold-out lines count for nothing. */
  subtotalCents: number;
  /** Units that will be bought. */
  itemCount: number;
};

/**
 * Checks a stored bag against live products. Lines whose product no longer
 * exists are left out. All money is integer cents, summed here and nowhere else.
 */
export function reconcile(
  stored: readonly StoredLine[],
  live: LiveProducts,
): Bag {
  const lines: BagLine[] = [];

  for (const line of stored) {
    const product = live.get(line.slug);
    if (!product) continue;

    const maxQuantity = limitFor(product);
    const quantity = Math.min(line.quantity, maxQuantity);
    const status: BagLineStatus =
      maxQuantity === 0
        ? "sold-out"
        : quantity < line.quantity
          ? "reduced"
          : "ok";

    lines.push({
      slug: product.slug,
      name: product.name,
      image: product.image,
      alt: product.alt,
      priceCents: product.priceCents,
      quantity,
      maxQuantity,
      stock: Math.max(0, product.stockQuantity),
      status,
      notice:
        status === "sold-out"
          ? "Sold out. Remove it to continue."
          : status === "reduced"
            ? `Only ${maxQuantity} left, so your quantity was reduced.`
            : null,
      lineTotalCents: product.priceCents * quantity,
    });
  }

  return {
    lines,
    subtotalCents: lines.reduce((sum, line) => sum + line.lineTotalCents, 0),
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
  };
}
