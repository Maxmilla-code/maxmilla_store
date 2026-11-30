<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# maxmilla_store

## Project state

The catalogue (`categories`, `products`) is in Postgres and the storefront reads it through `src/lib/products.ts`. The Better Auth tables have not been generated, so auth endpoints fail on any DB call. Fix: `npx @better-auth/cli generate --output src/db/auth-schema.ts`, add `export * from "./auth-schema";` to `src/db/schema.ts`, then `pnpm db:generate` and `pnpm db:migrate` (a second migration, separate from the catalogue). Remove this note once done.

## Database workflow

- Schema changes go through migrations: edit the table, `pnpm db:generate`, review the SQL, `pnpm db:migrate`, commit `drizzle/`. `db:push` skips migration files; scratch databases only.
- Keep inventory to the single `products.stock_quantity` column. No warehouses, locations, reservations or movement tables until an order flow needs them.
- Money is integer cents; format with `formatPrice`.
- `pnpm db:seed` resets every seeded column, including `stock_quantity`. Never run it against a database with real inventory.
- After writing to the catalogue, call `updateTag("products")` (or `"categories"`) so cached pages refresh at once instead of within a minute.

## Gotchas

- `src/db/index.ts` throws at import if `DATABASE_URL` is unset. Anything importing `@/lib/auth` (including the auth route) or `@/lib/products` breaks with it.
- `next build` queries the database to prerender listings and product pages, so it needs `DATABASE_URL` pointing at a database that is migrated and seeded. An empty `products` table fails the build, because `generateStaticParams` must return at least one param.
- The DB client uses Drizzle's `neon-http` driver, which throws on `db.transaction()`. If transactions are needed, switch to `drizzle-orm/neon-serverless` (Pool over WebSockets).
- The design system lives in `src/app/globals.css` (tokens in `@theme`, primitives as `@utility`). Tailwind's default colors, radii and shadows are deliberately removed: `bg-zinc-*`, `rounded-xl`, `shadow-md` etc. generate nothing. Use the tokens (`bg-surface`, `text-muted`, `border-line`, `rounded-sm`) and extend the theme there instead of using arbitrary values. There is no dark mode.
- Remote images: `next/image` only serves hosts and exact query strings listed in `images.remotePatterns` (`next.config.ts`). Build Unsplash URLs only with `unsplash()` from `src/lib/catalog.ts`; its widths must match the config. Product images are stored as full `unsplash()` URLs in `products.image_url`, so any new product image must be built the same way. Collection and campaign images in that file are sample content. Use `size="wide"` only for full-bleed images, since large sources time out the optimizer (7s) on slow networks.
- Tailwind 4 is wired through a Turbopack CSS rule in `next.config.ts` (`@tailwindcss/turbopack`), not PostCSS. Do not add a `postcss.config` or `tailwind.config`; define tokens with `@theme` in `globals.css`. A running `next dev` keeps serving the old CSS after you add or change an `@utility` or `@theme` entry (new class names in components are picked up, new definitions are not), even after a reload. Restart `pnpm dev`, or check with `pnpm build` and `next start`.
- `next.config.ts` enables `cacheComponents` and `partialPrefetching`. Uncached data reads (e.g. DB queries) and runtime APIs (`cookies()`, `headers()`, `params`, `searchParams`) must sit inside a `<Suspense>` boundary or the route is flagged as blocking. See `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md`.
