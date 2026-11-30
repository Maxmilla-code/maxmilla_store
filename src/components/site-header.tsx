import Link from "next/link";

import { primaryNav, siteName } from "@/lib/site";

import { MobileMenu } from "./mobile-menu";

export function SiteHeader() {
  return (
    <>
      <div className="surface-inverse">
        <p className="text-label px-gutter py-2.5 text-center uppercase">
          Complimentary shipping on orders over $250
        </p>
      </div>

      <header className="site-header sticky top-0 z-40">
        <div className="flex flex-1 items-center">
          <MobileMenu links={primaryNav} />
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
          </nav>
        </div>

        <Link
          href="/"
          className="tracking-wordmark shrink-0 text-base font-light uppercase sm:text-xl"
        >
          {siteName}
        </Link>

        <div className="text-label flex flex-1 items-center justify-end gap-4 whitespace-nowrap uppercase sm:gap-5">
          <Link href="/search" className="link-quiet">
            Search
          </Link>
          <Link href="/account" className="link-quiet hidden lg:inline">
            Account
          </Link>
          <Link href="/bag" className="link-quiet">
            Bag (0)
          </Link>
        </div>
      </header>
    </>
  );
}
