"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type ControlOption = {
  label: string;
  href: string;
  active: boolean;
};

export type ControlMenu = {
  id: string;
  label: string;
  /** Shown instead of the label while a non-default option is active. */
  activeLabel?: string;
  options: readonly ControlOption[];
};

// Sticky bar under the site header with one dropdown per menu. The options
// are plain links, so the URL stays the single source of truth and the
// server renders the filtered grid. The panel opens as a full-width strip
// (like the mobile menu) rather than a floating popover.
export function ListingControls({
  menus,
  count,
}: {
  menus: readonly ControlMenu[];
  count: number;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenId(null);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [openId]);

  const openMenu = menus.find((menu) => menu.id === openId);

  return (
    <div
      ref={rootRef}
      className="bg-background border-line sticky top-header z-30 border-y"
    >
      <div className="page-container flex min-h-12 items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          {menus.map((menu) => {
            const isOpen = menu.id === openId;
            return (
              <button
                key={menu.id}
                type="button"
                className="link-quiet text-label inline-flex min-h-12 items-center gap-1.5 uppercase"
                aria-expanded={isOpen}
                aria-controls={`${menu.id}-options`}
                onClick={() => setOpenId(isOpen ? null : menu.id)}
              >
                <span>{menu.activeLabel ?? menu.label}</span>
                <svg
                  aria-hidden
                  viewBox="0 0 10 6"
                  className={`h-1.5 w-2.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.25"
                >
                  <path d="m1 1 4 4 4-4" />
                </svg>
              </button>
            );
          })}
        </div>

        <p className="text-caption text-muted" aria-live="polite">
          {count} {count === 1 ? "item" : "items"}
        </p>
      </div>

      {openMenu && (
        <div className="bg-background border-line absolute inset-x-0 top-full border-b">
          <ul
            id={`${openMenu.id}-options`}
            aria-label={openMenu.label}
            className="page-container flex flex-col py-2 md:flex-row md:flex-wrap md:gap-x-8 md:py-4"
          >
            {openMenu.options.map((option) => (
              <li key={option.label}>
                <Link
                  href={option.href}
                  // Keep the scroll position so the grid does not jump.
                  scroll={false}
                  aria-current={option.active ? "true" : undefined}
                  onClick={() => setOpenId(null)}
                  className={`text-body flex min-h-11 items-center ${
                    option.active
                      ? "underline underline-offset-4"
                      : "text-muted hover:text-foreground link-quiet"
                  }`}
                >
                  {option.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
