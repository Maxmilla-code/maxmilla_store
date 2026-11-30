// Placeholder while the filtered grid streams in. Mirrors ProductCard's
// proportions so the page does not shift when the real cards arrive.
export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="product-grid animate-pulse" aria-hidden>
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          // Same rule as the homepage grid: keep the 3-column grid full.
          className={index >= 6 ? "md:max-lg:hidden" : undefined}
        >
          <div className="media-frame" />
          <div className="bg-surface mt-3 h-3 w-3/5" />
          <div className="bg-surface mt-2 h-3 w-1/5" />
        </div>
      ))}
    </div>
  );
}
