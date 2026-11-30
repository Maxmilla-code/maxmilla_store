// Drizzle schema entry point (drizzle.config.ts and src/db/index.ts read this).
// Each area keeps its tables in its own file so generators never overwrite
// another area's tables. Better Auth's tables will go in ./auth-schema.ts:
//   pnpm dlx @better-auth/cli generate --output src/db/auth-schema.ts
export * from "./catalog-schema";
