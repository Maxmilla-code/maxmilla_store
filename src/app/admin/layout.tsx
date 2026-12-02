import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AccountNav, AccountNavFallback } from "@/components/account-nav";
import { adminSections } from "@/lib/site";

export const metadata: Metadata = {
  robots: { index: false },
};

// Frame for every page under /admin: navigation beside (lg) or above the
// content. Nothing here reads the session, so it is part of the prerendered
// shell.
//
// This layout does NOT protect anything. Layouts do not re-run on client
// navigation, so each page and Server Action calls `requireAdmin` itself.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="page-container pt-4 pb-section md:pt-8 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-16 lg:pt-12">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <p className="text-label text-muted mb-3 uppercase">Admin</p>
        {/* usePathname() needs a boundary on routes like /admin/orders/[id]. */}
        <Suspense
          fallback={
            <AccountNavFallback sections={adminSections} label="Admin" />
          }
        >
          <AccountNav sections={adminSections} label="Admin" />
        </Suspense>
        <p className="mt-6">
          <Link href="/account" className="link-cta text-muted">
            Back to account
          </Link>
        </p>
      </div>

      <div className="mt-8 max-w-3xl lg:mt-0">{children}</div>
    </div>
  );
}
