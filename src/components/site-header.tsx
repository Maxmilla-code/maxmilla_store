import Link from "next/link";
import { Suspense } from "react";

import { accountNav, collectionsNav, primaryNav, siteName } from "@/lib/site";

import { AccountLink } from "./account-link";
import { BagLink } from "./bag-link";
import { MobileMenu } from "./mobile-menu";

export function SiteHeader() {
  return (
    <>
      <div className="surface-inverse">
        <p className="text-label px-gutter py-2.5 text-center uppercase">
          Complimentary shipping on orders over KES 2,500
        </p>
      </div>

      <header className="site-header sticky top-0 z-40">
        <div className="flex flex-1 items-center">
          <MobileMenu links={[...primaryNav, collectionsNav, accountNav]} />
          <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
            {primaryNav.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="link-quiet text-label uppercase"
              >
                {link.label}
              </Link>
            ))}
            <Link
              href={collectionsNav.href}
              className="link-quiet text-label hidden uppercase xl:inline"
            >
              {collectionsNav.label}
            </Link>
          </nav>
        </div>

        <Link
          href="/"
          className="tracking-wordmark shrink-0 text-base font-light uppercase sm:text-xl"
        >
          {siteName}
        </Link>

        <div className="text-label flex flex-1 items-center justify-end gap-3 whitespace-nowrap uppercase sm:gap-5">
          <Link href="/search" className="link-quiet">
            Search
          </Link>
          <Suspense
            fallback={
              <Link href="/account" className="link-quiet hidden lg:inline">
                Account
              </Link>
            }
          >
            <AccountLink />
          </Suspense>
          {/* Fallback is empty: admins hide the bag link, and a brief blank is
              better than flashing "Bag" for them. */}
          <Suspense fallback={null}>
            <BagLink />
          </Suspense>
        </div>
      </header>
    </>
  );
}
