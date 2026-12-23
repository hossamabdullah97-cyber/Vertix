'use client';

/**
 * The Vertex mark: a V made of two business cards leaning together, with the
 * gap of a tap between them. One solid colour (`currentColor`), so it holds
 * from a browser tab to a printed card. The same drawing is in
 * scripts/brand-icons.mjs, which makes the app's icons.
 */
export function VMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="currentColor" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path d="M4.54 14.51A2.50 2.50 0 0 1 6.83 11.00L28.37 11.00A2.50 2.50 0 0 1 30.66 12.49L62.78 85.49A2.50 2.50 0 0 1 60.49 89.00L38.95 89.00A2.50 2.50 0 0 1 36.66 87.51Z" />
      <path d="M69.34 12.49A2.50 2.50 0 0 1 71.63 11.00L93.17 11.00A2.50 2.50 0 0 1 95.46 14.51L68.37 76.06A1.50 1.50 0 0 1 65.63 76.06L53.94 49.51A2.50 2.50 0 0 1 53.94 47.49Z" />
    </svg>
  );
}

// The mark, breathing while something loads.
export function VLoader({ size = 28 }: { size?: number }) {
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <VMark size={size} className="animate-pulse" />
    </div>
  );
}
