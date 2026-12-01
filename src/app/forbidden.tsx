import Link from "next/link";

// Rendered when a page calls `forbidden()`: a signed-in customer opening an
// admin route (see requireAdmin in src/lib/session.ts).
export default function Forbidden() {
  return (
    <div className="page-container-narrow py-section text-center">
      <p className="text-label text-muted uppercase">403</p>
      <h1 className="text-heading mt-3 uppercase">Access denied</h1>
      <p className="text-muted mt-3">
        Your account does not have permission to view this page.
      </p>
      <Link href="/" className="btn btn-secondary mt-8">
        Back to the shop
      </Link>
    </div>
  );
}
