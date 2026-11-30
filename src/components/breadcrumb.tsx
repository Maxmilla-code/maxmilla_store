import Link from "next/link";
import { Fragment } from "react";

type Crumb = { label: string; href?: string };

// The last item is the current page and is not a link.
export function Breadcrumb({ items }: { items: readonly Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="text-caption text-muted flex flex-wrap items-center gap-x-2">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <Fragment key={item.label}>
              <li aria-current={isLast ? "page" : undefined}>
                {item.href && !isLast ? (
                  <Link href={item.href} className="link-quiet">
                    {item.label}
                  </Link>
                ) : (
                  item.label
                )}
              </li>
              {!isLast && <li aria-hidden>/</li>}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
