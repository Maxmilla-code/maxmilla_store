import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthForm } from "@/components/auth-form";
import { AuthFormSkeleton, AuthShell } from "@/components/auth-shell";
import { authPageHref, safeNextPath } from "@/lib/safe-path";
import { getUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SignInPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <AuthShell title="Sign in" intro="Welcome back.">
      <Suspense fallback={<AuthFormSkeleton fields={2} />}>
        <SignIn searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function SignIn({ searchParams }: { searchParams: SearchParams }) {
  const next = safeNextPath((await searchParams).next);
  // Already signed in: nothing to do here.
  if (await getUser()) redirect(next);

  return (
    <>
      <AuthForm mode="sign-in" next={next} />
      <p className="text-caption text-muted mt-6">
        New here?{" "}
        <Link href={authPageHref("sign-up", next)} className="link text-foreground">
          Create an account
        </Link>
      </p>
    </>
  );
}
