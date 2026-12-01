import Link from "next/link";

import { countStored } from "@/lib/bag-model";
import { readBag } from "@/lib/bag";

// The header's bag entry with the number of items in it. It reads the bag
// cookie, so the header wraps it in <Suspense> (the fallback is a plain "Bag"
// link) and the rest of the header stays in the static shell.
//
// The count is the stored quantity. It can be a little high if stock has dropped
// since; the bag page shows the settled numbers.
export async function BagLink() {
  const count = countStored(await readBag());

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
