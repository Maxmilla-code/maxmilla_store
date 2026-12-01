import type { ReactNode } from "react";

// Layout shared by the sign-in and sign-up pages. The heading is static, so it
// is part of the prerendered shell; the form below streams in after the page
// has read `searchParams`.
export function AuthShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="page-container-narrow pt-8 pb-section md:pt-12">
      <h1 className="text-heading uppercase">{title}</h1>
      <p className="text-muted mt-2">{intro}</p>
      <div className="mt-8">{children}</div>
    </div>
  );
}

// Same proportions as AuthForm (label, 48px field, 48px button), so the page
// does not shift when the real form arrives.
export function AuthFormSkeleton({ fields }: { fields: number }) {
  return (
    <div className="animate-pulse space-y-5" aria-hidden>
      {Array.from({ length: fields }, (_, index) => (
        <div key={index}>
          <div className="bg-surface mb-2 h-4 w-20" />
          <div className="bg-surface h-12" />
        </div>
      ))}
      <div className="bg-surface h-12" />
    </div>
  );
}
