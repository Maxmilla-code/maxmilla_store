import { Suspense } from "react";

import { AddToBagForm } from "@/components/add-to-bag-form";
import { getUser } from "@/lib/session";

// Product pages are statically rendered; the role check sits behind Suspense so
// the rest of the PDP can stay in the static shell. Admins see no add control.
export function ProductBagCta({ slug }: { slug: string }) {
  return (
    <Suspense
      fallback={
        <button
          type="button"
          disabled
          className="btn btn-primary btn-block"
          aria-hidden
        >
          Add to bag
        </button>
      }
    >
      <ProductBagCtaInner slug={slug} />
    </Suspense>
  );
}

async function ProductBagCtaInner({ slug }: { slug: string }) {
  const user = await getUser();
  if (user?.role === "admin") return null;
  return <AddToBagForm slug={slug} />;
}
