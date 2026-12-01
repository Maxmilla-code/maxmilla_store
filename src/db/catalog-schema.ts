import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// Storefront catalogue: categories and products. Price is stored as integer
// cents (of a Kenyan shilling, KES) and stock as a plain quantity on the product row. Whether a
// product is in stock, low or sold out is derived in code (see
// src/lib/products.ts), not stored.

export const department = pgEnum("department", ["women", "men"]);

// Category slugs are URLs (/bags), so a category cannot take the slug of a
// listing defined in code ("new", "women", "men") or of a route that wins over
// /[listing] ("collections", "search", "products", "api", "account", "admin",
// "sign-in", "sign-up", "bag", "checkout"). Add to this list when adding a top-level route; the
// check constraint below follows it after `pnpm db:generate`.
export const reservedCategorySlugs = [
  "new",
  "women",
  "men",
  "collections",
  "search",
  "products",
  "api",
  "account",
  "admin",
  "sign-in",
  "sign-up",
  "bag",
  "checkout",
] as const;

export const categories = pgTable(
  "categories",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    // Also the URL of the category listing (/bags). Some slugs are reserved
    // (see `reservedCategorySlugs`).
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    // Intro line on the category's listing page.
    description: text("description").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    check(
      "categories_slug_not_reserved",
      // Literals, not parameters: a check constraint cannot be parameterised.
      sql`${table.slug} not in (${sql.raw(
        reservedCategorySlugs.map((slug) => `'${slug}'`).join(", "),
      )})`,
    ),
  ],
);

export const products = pgTable(
  "products",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    department: department("department").notNull(),
    // Cents of a Kenyan shilling (KES). 54000 is KES 540. Always a whole number
    // of shillings (a check below), because M-Pesa only charges whole shillings.
    priceCents: integer("price_cents").notNull(),
    imageUrl: text("image_url").notNull(),
    imageAlt: text("image_alt").notNull(),
    // Merchandising flag for the "New" tag and the /new listing.
    isNew: boolean("is_new").notNull().default(false),
    // Units on hand. The only inventory data there is.
    stockQuantity: integer("stock_quantity").notNull().default(0),
    // When the product was added. Orders the "Newest" sort and New arrivals.
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("products_category_id_idx").on(table.categoryId),
    check("products_price_nonnegative", sql`${table.priceCents} >= 0`),
    check("products_price_whole_shillings", sql`${table.priceCents} % 100 = 0`),
    check("products_stock_nonnegative", sql`${table.stockQuantity} >= 0`),
  ],
);
