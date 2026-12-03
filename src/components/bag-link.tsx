import Link from "next/link";

import { ClearAdminBag } from "@/components/clear-admin-bag";
import { countStored } from "@/lib/bag-model";
import { readBag } from "@/lib/bag";
import { getUser } from "@/lib/session";

// The header's bag entry with the number of items in it. It reads the bag
// cookie, so the header wraps it in <Suspense> (the fallback is a plain "Bag"
// link) and the rest of the header stays in the static shell.
//
// The count is the stored quantity. It can be a little high if stock has dropped
// since; the bag page shows the settled numbers. Admins do not shop: hide the
// link and clear any leftover cookie via ClearAdminBag.
export async function BagLink() {
  const lines = await readBag();
  const count = countStored(lines);
  const user = await getUser();

  if (user?.role === "admin") {
    return lines.length > 0 ? <ClearAdminBag /> : null;
  }

  return (
    <Link
      href="/bag"
      className="link-quiet"
      aria-label={count > 0 ? `Bag, ${count} ${count === 1 ? "item" : "items"}` : "Bag"}
    >
      {/* "99+" has no brackets: three digits in them do not fit at 320px. */}
      Bag{count > 99 ? " 99+" : count > 0 && ` (${count})`}
    </Link>
  );
}
