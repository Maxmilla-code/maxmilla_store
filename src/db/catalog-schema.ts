import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
} from "drizzle-orm/pg-core";

// Storefront catalogue: categories and products. Price is stored as integer
// cents (USD) and stock as a plain quantity on the product row. Whether a
// product is in stock, low or sold out is derived in code (see
// src/lib/products.ts), not stored.

export const department = pgEnum("department", ["women", "men"]);

export const categories = pgTable("categories", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  // Also the URL of the category listing (/bags). Must not be "new", "women"
  // or "men", which are listings defined in code.
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  // Intro line on the category's listing page.
  description: text("description").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
});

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
    // Whole cents, USD. 54000 is $540.
    priceCents: integer("price_cents").notNull(),
    imageUrl: text("image_url").notNull(),
    imageAlt: text("image_alt").notNull(),
    // Merchandising flag for the "New" tag and the /new listing.
    isNew: boolean("is_new").notNull().default(false),
    // Units on hand. The only inventory data there is.
    stockQuantity: integer("stock_quantity").notNull().default(0),
  },
  (table) => [
    index("products_category_id_idx").on(table.categoryId),
    check("products_price_nonnegative", sql`${table.priceCents} >= 0`),
    check("products_stock_nonnegative", sql`${table.stockQuantity} >= 0`),
  ],
);
