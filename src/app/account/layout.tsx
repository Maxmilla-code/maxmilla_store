import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AccountNav, AccountNavFallback } from "@/components/account-nav";
import { SignOutButton } from "@/components/sign-out-button";
import { accountSections } from "@/lib/site";

export const metadata: Metadata = {
  robots: { index: false },
};

// Frame for every page under /account: navigation beside (lg) or above the
// content, and sign out at the end of it. Nothing here reads the session, so it
// is part of the prerendered shell.
//
// This layout does NOT protect anything. Layouts do not re-run on client
// navigation, so each page calls `requireUser` itself (src/lib/session.ts).
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="page-container pt-4 pb-section md:pt-8 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-16 lg:pt-12">
      <div className="lg:sticky lg:top-24 lg:self-start">
        {/* usePathname() needs a boundary on routes like /account/orders/[id]. */}
        <Suspense fallback={<AccountNavFallback sections={accountSections} />}>
          <AccountNav sections={accountSections} />
        </Suspense>
      </div>

      <div className="mt-8 max-w-2xl lg:mt-0">
        {children}
        <div className="border-line mt-12 border-t pt-8">
          <SignOutButton />
        </div>
      </div>
    </div>
  );
}
