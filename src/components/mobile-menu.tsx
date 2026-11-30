"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type NavLink = { readonly label: string; readonly href: string };

// Below lg the primary navigation collapses into this full-width panel.
// The panel is positioned against the sticky <header> that renders this.
export function MobileMenu({ links }: { links: readonly NavLink[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        className="link-quiet text-label inline-flex min-h-11 items-center uppercase"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Close" : "Menu"}
      </button>

      {open && (
        <nav
          id="mobile-menu"
          aria-label="Mobile"
          className="bg-background border-line absolute inset-x-0 top-full max-h-[calc(100svh-var(--spacing-header))] overflow-y-auto border-b"
        >
          <ul className="page-container py-2">
            {links.map((link) => (
              <li key={link.href} className="border-line border-b last:border-b-0">
                <Link
                  href={link.href}
                  className="text-heading block py-4"
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
