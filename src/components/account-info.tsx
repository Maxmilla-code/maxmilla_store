import type { ReactNode } from "react";

// Building blocks shared by the account pages.

/** A hairline-ruled list of label and value rows. */
export function InfoList({ children }: { children: ReactNode }) {
  return (
    <dl className="border-line divide-line divide-y border-y">{children}</dl>
  );
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 py-4 sm:grid-cols-3 sm:gap-4">
      <dt className="text-label text-muted uppercase">{label}</dt>
      {/* Emails and names can be long and unbroken. */}
      <dd className="break-words sm:col-span-2">{value}</dd>
    </div>
  );
}

/** Same footprint as the loaded content, so nothing shifts when it arrives. */
export function AccountSkeleton({ rows }: { rows: number }) {
  return (
    <div className="animate-pulse" aria-hidden>
      <div className="bg-surface mt-3 h-4 w-48" />
      <div className="mt-8 space-y-px">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="bg-surface h-14" />
        ))}
      </div>
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** "March 4, 2026". UTC, so the date does not depend on the server's zone. */
export const formatDate = (date: Date) => dateFormat.format(date);

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Africa/Nairobi",
});

/** "4 March 2026 at 14:05", in Nairobi time: the shop's customers pay from there. */
export const formatDateTime = (date: Date) => dateTimeFormat.format(date);

/** The name to greet someone by: the first word, or the whole thing. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
