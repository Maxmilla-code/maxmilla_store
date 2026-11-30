import Link from "next/link";

import { footerLinks, siteName } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-line border-t">
      <div className="page-container section-y grid gap-12 md:grid-cols-4">
        <p className="tracking-wordmark text-xl font-light uppercase md:col-span-1">
          {siteName}
        </p>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-3">
          {footerLinks.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="text-label mb-4 uppercase">{group.title}</h2>
              <ul className="text-caption text-muted space-y-3">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="link-quiet">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      <div className="border-line border-t">
        <p className="page-container text-label text-muted py-6 uppercase">
          © {siteName}. Sample store, not a real shop.
        </p>
      </div>
    </footer>
  );
}
