"use server";

import {
  addLine,
  isValidSlug,
  removeLine,
  serializeBag,
  setLine,
  settle,
  type Change,
  type LiveProduct,
  type StoredLine,
} from "@/lib/bag-model";
import { getLiveProducts, readBag, writeBag } from "@/lib/bag";
import { getUser } from "@/lib/session";

// The only code that changes the bag. Each action reads the cookie, looks the
// product up in the database (live stock, never the cached catalogue), applies a
// pure rule from bag-model.ts and writes the settled bag back. Setting the
// cookie inside a Server Action makes Next return fresh UI for the open page in
// the same round trip, so the header count and the bag page update together.
//
// Arguments are untrusted form data: a slug and a quantity. There is no price
// argument, and none is read.

export type BagResult = { ok: boolean; message: string | null };

const INVALID: BagResult = { ok: false, message: "Something went wrong." };

function readForm(formData: FormData, fallbackQuantity?: number) {
  const slug = formData.get("slug");
  const raw = formData.get("quantity");
  const quantity =
    raw === null || raw === "" ? fallbackQuantity : Number(raw as string);
  if (!isValidSlug(slug) || quantity === undefined) return null;
  return { slug, quantity };
}

const ADMIN_BAG_BLOCKED: BagResult = {
  ok: false,
  message: "Admin accounts do not use a bag.",
};

async function apply(
  slug: string,
  change: (
    stored: readonly StoredLine[],
    product: LiveProduct | undefined,
  ) => Change,
): Promise<BagResult> {
  const user = await getUser();
  const stored = await readBag();

  if (user?.role === "admin") {
    if (stored.length > 0) await writeBag([]);
    return ADMIN_BAG_BLOCKED;
  }

  const live = await getLiveProducts([
    ...new Set([...stored.map((line) => line.slug), slug]),
  ]);

  const result = change(stored, live.get(slug));
  const settled = settle(result.lines, live);

  // Skip the write when nothing changed (a refused add, for example).
  if (serializeBag(settled) !== serializeBag(stored)) await writeBag(settled);

  return { ok: result.ok, message: result.message };
}

/** Clears a leftover bag cookie when the signed-in user is an admin. */
export async function clearAdminBag(): Promise<void> {
  const user = await getUser();
  if (user?.role !== "admin") return;
  const stored = await readBag();
  if (stored.length === 0) return;
  await writeBag([]);
}

/** Adds one unit (or `quantity`) of a product, up to the stock. */
export async function addToBag(
  _previous: BagResult | null,
  formData: FormData,
): Promise<BagResult> {
  const input = readForm(formData, 1);
  if (!input) return INVALID;
  return apply(input.slug, (stored, product) =>
    addLine(stored, input.slug, input.quantity, product),
  );
}

/** Sets a line to an exact quantity; 0 removes it. */
export async function setQuantity(
  _previous: BagResult | null,
  formData: FormData,
): Promise<BagResult> {
  const input = readForm(formData);
  if (!input) return INVALID;
  return apply(input.slug, (stored, product) =>
    setLine(stored, input.slug, input.quantity, product),
  );
}

export async function removeFromBag(
  _previous: BagResult | null,
  formData: FormData,
): Promise<BagResult> {
  const slug = formData.get("slug");
  if (!isValidSlug(slug)) return INVALID;
  return apply(slug, (stored) => removeLine(stored, slug));
}
