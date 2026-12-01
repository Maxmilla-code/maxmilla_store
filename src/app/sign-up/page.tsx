import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthForm } from "@/components/auth-form";
import { AuthFormSkeleton, AuthShell } from "@/components/auth-shell";
import { authPageHref, safeNextPath } from "@/lib/safe-path";
import { getUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Create account",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SignUpPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <AuthShell
      title="Create account"
      intro="Save your details for a quicker checkout."
    >
      <Suspense fallback={<AuthFormSkeleton fields={3} />}>
        <SignUp searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function SignUp({ searchParams }: { searchParams: SearchParams }) {
  const next = safeNextPath((await searchParams).next);
  // Already signed in: nothing to do here.
  if (await getUser()) redirect(next);

  return (
    <>
      <AuthForm mode="sign-up" next={next} />
      <p className="text-caption text-muted mt-6">
        Already have an account?{" "}
        <Link href={authPageHref("sign-in", next)} className="link text-foreground">
          Sign in
        </Link>
      </p>
    </>
  );
}
