// Loads the sample catalogue. Safe to run repeatedly: rows are upserted by
// slug, so a second run changes nothing.
//
// Re-running resets every seeded column, including stock_quantity, to the
// values in src/db/seed-data.ts. That is intended for sample content; do not
// point it at a database holding real inventory.
//
// Run with `pnpm db:seed` (loads .env.local, then .env).

import { sql } from "drizzle-orm";

import { db } from "../src/db";
import {
  SEED_NEWEST_AT,
  seedCategories,
  seedProducts,
} from "../src/db/seed-data";
import { categories, products } from "../src/db/schema";
import { unsplash } from "../src/lib/catalog";

const excluded = (column: string) => sql.raw(`excluded."${column}"`);

async function main() {
  await db
    .insert(categories)
    .values(seedCategories)
    .onConflictDoUpdate({
      target: categories.slug,
      set: {
        name: excluded("name"),
        description: excluded("description"),
        sortOrder: excluded("sort_order"),
      },
    });

  const categoryRows = await db
    .select({ id: categories.id, slug: categories.slug })
    .from(categories);
  const categoryIds = new Map(categoryRows.map((row) => [row.slug, row.id]));
  const categoryDescriptions = new Map(
    seedCategories.map((row) => [row.slug, row.description]),
  );

  const DAY_MS = 24 * 60 * 60 * 1000;
  const newestAt = new Date(SEED_NEWEST_AT).getTime();

  const rows = seedProducts.map((product, index) => {
    const categoryId = categoryIds.get(product.category);
    if (categoryId === undefined) {
      throw new Error(
        `Unknown category "${product.category}" on product "${product.slug}"`,
      );
    }
    return {
      slug: product.slug,
      name: product.name,
      // Placeholder copy: products share their category's description.
      description: categoryDescriptions.get(product.category) ?? "",
      categoryId,
      department: product.department,
      priceCents: Math.round(product.price * 100),
      imageUrl: unsplash(product.photoId),
      imageAlt: product.alt,
      isNew: product.isNew ?? false,
      stockQuantity: product.stock,
      // One day apart, first listed newest, so "Newest" matches "Featured".
      createdAt: new Date(newestAt - index * DAY_MS),
    };
  });

  // One statement, so rows get ids in seed order (the "Featured" order).
  await db
    .insert(products)
    .values(rows)
    .onConflictDoUpdate({
      target: products.slug,
      set: {
        name: excluded("name"),
        description: excluded("description"),
        categoryId: excluded("category_id"),
        department: excluded("department"),
        priceCents: excluded("price_cents"),
        imageUrl: excluded("image_url"),
        imageAlt: excluded("image_alt"),
        isNew: excluded("is_new"),
        stockQuantity: excluded("stock_quantity"),
        createdAt: excluded("created_at"),
      },
    });

  console.log(
    `Seeded ${seedCategories.length} categories and ${rows.length} products.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
