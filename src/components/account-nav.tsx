"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Section = { label: string; href: string };

// Navigation for the signed-in area: a row of tabs below lg, a vertical list
// beside the content from lg. The current page is marked with aria-current and
// a rule (underline in the row, a bar on the left in the list), so it does not
// rely on colour alone. Links are plain, so every section works without
// scripting and prefetches like any other page.
function NavList({
  sections,
  pathname,
  label,
}: {
  sections: readonly Section[];
  pathname: string | null;
  label: string;
}) {
  return (
    <nav aria-label={label}>
      <ul className="border-line flex gap-6 overflow-x-auto border-b lg:flex-col lg:gap-0 lg:overflow-visible lg:border-b-0">
        {sections.map((section) => {
          // Overview roots (/account, /admin) are exact-only so nested routes
          // do not keep them marked current.
          const isRoot =
            section.href === "/account" || section.href === "/admin";
          const current =
            pathname === section.href ||
            (!isRoot &&
              pathname !== null &&
              pathname.startsWith(`${section.href}/`));
          return (
            <li key={section.href} className="shrink-0">
              <Link
                href={section.href}
                aria-current={current ? "page" : undefined}
                className={`text-label flex min-h-12 items-center border-b-2 whitespace-nowrap uppercase lg:border-b-0 lg:border-l-2 lg:pl-4 ${
                  current
                    ? "border-foreground text-foreground"
                    : "text-muted hover:text-foreground border-transparent"
                }`}
              >
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Reads the pathname, which a route with a dynamic segment (an order page) only
// knows at request time, so render it inside <Suspense> with AccountNavFallback.
export function AccountNav({
  sections,
  label = "Account",
}: {
  sections: readonly Section[];
  label?: string;
}) {
  return (
    <NavList sections={sections} pathname={usePathname()} label={label} />
  );
}

/** The same links with nothing marked current, for the <Suspense> fallback. */
export function AccountNavFallback({
  sections,
  label = "Account",
}: {
  sections: readonly Section[];
  label?: string;
}) {
  return <NavList sections={sections} pathname={null} label={label} />;
}
