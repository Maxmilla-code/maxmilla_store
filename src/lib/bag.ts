import "server-only";

import { inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { connection } from "next/server";

import { db } from "@/db";
import { products } from "@/db/schema";
import {
  parseBag,
  reconcile,
  serializeBag,
  type Bag,
  type LiveProduct,
  type LiveProducts,
  type StoredLine,
} from "@/lib/bag-model";

// Where the bag lives and how it is read. The rules are in bag-model.ts; the
// Server Actions in src/app/bag/actions.ts are the only code that writes it.
//
// The `bag` cookie holds product slugs and quantities only. It is HttpOnly (page
// scripts cannot read it) and SameSite=Lax. It is not signed: editing it can
// only change the visitor's own bag, and every price and stock figure is read
// from the database again each time (see `getLiveProducts`).

export const BAG_COOKIE = "bag";
/** Order ids whose purchases were already removed from the bag cookie. */
export const BAG_SETTLED_COOKIE = "bagSettled";
const THIRTY_DAYS = 60 * 60 * 24 * 30;
/** Matches the settleBag time window on the order page. */
const SETTLED_COOKIE_MAX_AGE = 15 * 60;
const ORDER_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseSettledOrderIds(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is string => typeof id === "string" && ORDER_ID.test(id),
    );
  } catch {
    return [];
  }
}

/** The stored lines. Reads `cookies()`, so call it inside `<Suspense>`. */
export async function readBag(): Promise<StoredLine[]> {
  const jar = await cookies();
  return parseBag(jar.get(BAG_COOKIE)?.value);
}

/** True when this browser already applied settleBag for the order. */
export async function hasSettledBag(orderId: string): Promise<boolean> {
  const jar = await cookies();
  return parseSettledOrderIds(jar.get(BAG_SETTLED_COOKIE)?.value).includes(
    orderId,
  );
}

/** Server Actions only: cookies cannot be set while a page renders. */
export async function writeBag(lines: readonly StoredLine[]) {
  const jar = await cookies();
  if (lines.length === 0) {
    jar.delete(BAG_COOKIE);
    return;
  }
  jar.set(BAG_COOKIE, serializeBag(lines), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: THIRTY_DAYS,
  });
}

/** Records that purchased lines for this order were removed from the bag. */
export async function markBagSettled(orderId: string) {
  const jar = await cookies();
  const existing = parseSettledOrderIds(jar.get(BAG_SETTLED_COOKIE)?.value);
  if (existing.includes(orderId)) return;
  const next = [...existing, orderId].slice(-30);
  jar.set(BAG_SETTLED_COOKIE, JSON.stringify(next), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SETTLED_COOKIE_MAX_AGE,
  });
}

/**
 * Current price, name, image and stock for the given slugs, straight from the
 * database. Deliberately not one of the `"use cache"` readers in products.ts:
 * those can be a minute old, and a bag must not show a stale price or sell
 * stock that is gone.
 */
export async function getLiveProducts(
  slugs: readonly string[],
): Promise<LiveProducts> {
  if (slugs.length === 0) return new Map();

  const rows = await db
    .select({
      slug: products.slug,
      name: products.name,
      priceCents: products.priceCents,
      image: products.imageUrl,
      alt: products.imageAlt,
      stockQuantity: products.stockQuantity,
    })
    .from(products)
    .where(inArray(products.slug, [...slugs]));

  return new Map<string, LiveProduct>(rows.map((row) => [row.slug, row]));
}

/**
 * The bag as the page shows it: stored lines checked against live data, with
 * line totals and the subtotal. Call it inside `<Suspense>`.
 */
export async function getBag(): Promise<Bag> {
  const stored = await readBag();
  // The database read below is uncached and follows `cookies()`; see the note
  // on connection() in AGENTS.md.
  await connection();
  const live = await getLiveProducts(stored.map((line) => line.slug));
  return reconcile(stored, live);
}
