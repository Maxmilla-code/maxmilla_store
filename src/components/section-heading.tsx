import Link from "next/link";

type SectionHeadingProps = {
  id?: string;
  title: string;
  href?: string;
  linkLabel?: string;
};

export function SectionHeading({
  id,
  title,
  href,
  linkLabel = "View all",
}: SectionHeadingProps) {
  return (
    <div className="flex items-baseline justify-between gap-6">
      <h2 id={id} className="text-heading">
        {title}
      </h2>
      {href && (
        <Link href={href} className="link-cta shrink-0 py-2">
          {linkLabel}
        </Link>
      )}
    </div>
  );
}
