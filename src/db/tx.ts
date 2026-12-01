import "server-only";

import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";

import * as schema from "./schema";

// The one place that can run a database transaction. `src/db/index.ts` uses the
// `neon-http` driver, which sends each query on its own and cannot hold a
// transaction open. Taking stock for an order and writing the order must succeed
// or fail together, so those writes go through here: a connection Pool over
// WebSockets (Node 22+ has a global WebSocket, so no extra package is needed).
//
// Use it only for multi-statement writes that must be atomic. Reads and
// single-statement writes stay on `db` from "@/db".

let pool: Pool | undefined;

function getClient() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
    // An idle connection that drops must not crash the process.
    pool.on("error", (error: Error) => {
      console.error("Database pool error:", error.message);
    });
  }
  return drizzle({ client: pool, schema });
}

export type Tx = Parameters<
  Parameters<ReturnType<typeof getClient>["transaction"]>[0]
>[0];

/** Runs `work` in one transaction: if it throws, everything it wrote is undone. */
export function transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return getClient().transaction(work);
}
