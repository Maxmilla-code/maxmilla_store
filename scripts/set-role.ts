// Sets the role of an existing user. This is how the first admin is made: there
// is no sign-up path to the admin role and no admin UI yet.
//
//   pnpm auth:set-role you@example.com admin
//   pnpm auth:set-role you@example.com customer
//
// The user must already exist (sign up first). A role change applies on the
// user's next request: sessions are read from the database every time.
//
// Run with `pnpm auth:set-role` (loads .env.local, then .env).

import { eq } from "drizzle-orm";

import { db } from "../src/db";
import { user } from "../src/db/schema";
import { isRole, roles } from "../src/lib/roles";

async function main() {
  const [emailArg, roleArg] = process.argv.slice(2);

  if (!emailArg || !roleArg) {
    throw new Error(
      `Usage: pnpm auth:set-role <email> <${roles.join("|")}>`,
    );
  }
  if (!isRole(roleArg)) {
    throw new Error(
      `"${roleArg}" is not a role. Use one of: ${roles.join(", ")}.`,
    );
  }

  // Better Auth stores emails in lower case.
  const email = emailArg.trim().toLowerCase();

  const [updated] = await db
    .update(user)
    .set({ role: roleArg })
    .where(eq(user.email, email))
    .returning({ email: user.email, role: user.role });

  if (!updated) {
    throw new Error(`No user with the email "${email}". Sign up first.`);
  }

  console.log(`${updated.email} is now: ${updated.role}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
