import type { StockStatus as Status } from "@/lib/products";

/** Dot + label for derived stock from `getStock` (in / low / sold out). */
export function StockStatus({
  status,
  label,
  className = "mt-3",
}: {
  status: Status;
  label: string;
  className?: string;
}) {
  const dot = {
    "in-stock": "bg-accent",
    "low-stock": "bg-foreground",
    "out-of-stock": "bg-danger",
  }[status];

  return (
    <p
      className={`text-caption flex items-center gap-2 ${
        status === "out-of-stock" ? "text-danger" : ""
      } ${className}`}
    >
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${dot}`} />
      {label}
    </p>
  );
}
