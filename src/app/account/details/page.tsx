import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import {
  AccountSkeleton,
  InfoList,
  InfoRow,
  formatDate,
} from "@/components/account-info";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Personal details",
};

export default function PersonalDetailsPage() {
  return (
    <>
      <h1 className="text-heading uppercase">Personal details</h1>
      <Suspense fallback={<AccountSkeleton rows={3} />}>
        <Details />
      </Suspense>
    </>
  );
}

async function Details() {
  const user = await requireUser("/account/details");

  return (
    <>
      <p className="text-muted mt-2">The details your account was created with.</p>

      <div className="mt-8">
        <InfoList>
          <InfoRow label="Name" value={user.name} />
          <InfoRow label="Email" value={user.email} />
          <InfoRow label="Member since" value={formatDate(user.createdAt)} />
        </InfoList>
      </div>

      <p className="text-caption text-muted mt-6">
        Need to change something?{" "}
        <Link href="/contact" className="link text-foreground">
          Contact us
        </Link>
        .
      </p>
    </>
  );
}
