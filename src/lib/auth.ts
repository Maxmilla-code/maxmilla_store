import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/db";
import type { Role } from "@/lib/roles";

// Needs BETTER_AUTH_SECRET (32+ characters) and BETTER_AUTH_URL in the
// environment. Without the secret Better Auth falls back to a default and
// refuses to run in production.
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg" }),
  // Defaults apply: 8-character minimum password, signed in after sign-up.
  emailAndPassword: { enabled: true },
  user: {
    additionalFields: {
      // `input: false` keeps it out of sign-up and update requests, so nobody
      // can pick their own role. Admins are made with `pnpm auth:set-role`.
      role: {
        type: "string",
        required: true,
        defaultValue: "customer" satisfies Role,
        input: false,
      },
    },
  },
  // Sessions are rows in the `session` table (so they survive restarts) and
  // the cookie carries a Max-Age. They last 7 days and slide forward at most
  // once a day. There is no cookie cache: every protected request reads the
  // session and user from the database, so a role change applies at once.
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  // Keep last so server actions can set cookies.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
