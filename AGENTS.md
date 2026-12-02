<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# maxmilla_store

Durable project decisions. Prefer reading the code for file layouts, env names, timeouts, and exact APIs.

## Data

- Schema changes go through migrations (`pnpm db:generate` → review SQL → `pnpm db:migrate` → commit `drizzle/`). `db:push` is for scratch databases only.
- Catalogue schema is hand-maintained; Better Auth’s schema is generated — do not hand-edit it. Both are re-exported from `src/db/schema.ts`.
- Inventory stays on one column: `products.stock_quantity` means units free to sell. Held checkout units are derived from open unpaid orders — no warehouses, locations, reservation rows, or stock-movement tables.
- Money is integer cents of a Kenyan shilling (KES). Prices and order totals must be whole shillings (M-Pesa). Format for display; do not invent a second money type.
- Atomic multi-statement writes go only through `transaction()` in `src/db/tx.ts`. Everything else uses `db` (`neon-http`); `db.transaction()` throws.
- `pnpm db:seed` resets seeded columns, including stock. Never run it against a database with real inventory.
- After catalogue writes (and stock changes that must show immediately), call `updateTag` for the relevant tags so storefront cache does not wait out its TTL.

## Auth and admin

- Read the signed-in user only via `src/lib/session.ts` (`getUser` / `requireUser` / `requireAdmin`), inside `<Suspense>`, in the page — not in a layout.
- Every admin page, Server Action, and Route Handler must call `requireAdmin` itself. `src/proxy.ts` only checks that a session cookie exists (forgeable) and may miss paths.
- Roles are `customer` (default) and `admin`. Sign-up cannot set role. Promote with `pnpm auth:set-role <email> admin`.
- A customer on `/admin` gets `forbidden()` / Access denied; streaming may still yield HTTP 200, but no admin content.
- New account pages need their own `requireUser` in Suspense plus an `accountSections` entry; proxy already covers `/account/*` and `/checkout`.
- Auth needs a real `BETTER_AUTH_SECRET` (32+) for production; changing it signs everyone out. `authClient` has no `baseURL` on purpose (any origin).

## Next.js / UI

- `cacheComponents` and `partialPrefetching` are on: uncached data and `cookies` / `headers` / `params` / `searchParams` must sit in `<Suspense>`.
- After `headers()` or `cookies()`, call `connection()` before uncached DB work (partial prefetch otherwise aborts those fetches and Better Auth logs errors).
- Search is intentionally uncached. Client components must not import modules that pull in the database or cache layer — pass values as props.
- Visited routes stay mounted but hidden: do not leave a control “pending” across navigation; navigate in `useTransition` and reset forms on success.
- Design tokens live in `src/app/globals.css` (`@theme` / `@utility`). Default Tailwind colors, radii, and shadows are removed — use tokens (`bg-surface`, `text-muted`, `border-line`, `rounded-sm`, …). No dark mode. Tailwind 4 is wired via Turbopack in `next.config.ts` (no PostCSS / `tailwind.config`); restart `pnpm dev` after changing `@theme` or `@utility` definitions.
- Category pages are `/[listing]`. Adding a top-level route means adding its slug to `reservedCategorySlugs` and migrating.
- Product images: build Unsplash URLs only with `unsplash()` so they match `images.remotePatterns`. Store those full URLs on products. Prefer `size="wide"` only for full-bleed images (optimizer timeouts).

## Bag, checkout, orders

- The bag is an HttpOnly cookie of `[slug, quantity]` pairs — never signed, never trusted for price or payment state. Only the bag Server Actions write it. Actions take slug and quantity, never money; the server prices from live `price_cents`.
- Bag and checkout must use live product reads, not the `"use cache"` catalogue helpers. Adding to the bag checks stock but does not reserve or decrement it.
- Checkout is M-Pesa STK Push for signed-in customers only; the bag stays guest-friendly. Daraja credentials are server-only env vars, read on use (never at import, never `NEXT_PUBLIC_*`). Without them, checkout creates nothing.
- The M-Pesa callback is unsigned: authenticate with the path secret, ensure the `CheckoutRequestID` is one we issued, check amount/receipt on success, and confirm with STK Query before marking paid. Do not log callback bodies. Safaricom needs a public HTTPS callback URL (tunnel in local dev); the order page can settle via STK Query if the callback is late.
- Reserve stock when the order is created (conditional update in one transaction). Release once (`stock_released_at`). Copy prices into `order_items` at create time. Never take price, quantity, or payment status from the client. Status changes are compare-and-set. Late pay after expiry re-reserves or marks `needs_refund` — no automatic refunds. `sweepExpiredOrders` must run (checkout, polling, and/or cron).
- The browser never reports payment success; the server does (`refreshOrder` / callback). Settling the bag cookie after pay is server-side and time-bounded.
- Admin: initial stock may be set on product create; later stock changes go through the stock admin UI (available vs held). Do not expose absolute stock edits that ignore held units without making that explicit.

## Environment gotchas

- `src/db/index.ts` throws at import if `DATABASE_URL` is unset — anything that imports auth or catalogue code fails with it.
- `next build` hits the database for listings/PDPs; the DB must be migrated and seeded (`generateStaticParams` needs at least one product).
- Agent edits to `.env` / `.env.*` / `.env.example` are denied; add new env names to `.env.example` by hand when introducing them.
