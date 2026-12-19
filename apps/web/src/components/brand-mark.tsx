/**
 * CodexIQ mark: a lime tile with a "C" whose open end is two graph nodes, and a source node inside.
 * Same geometry as app/icon.svg, so the header, OG image and favicon match.
 */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden
      focusable={false}
    >
      <rect width="64" height="64" rx="16" fill="#59c837" />
      <path
        d="M43 21.5 A16 16 0 1 0 43 42.5"
        fill="none"
        stroke="#0c1c08"
        strokeWidth={6}
        strokeLinecap="round"
      />
      <circle cx={43} cy={21.5} r={5} fill="#0c1c08" />
      <circle cx={43} cy={42.5} r={5} fill="#0c1c08" />
      <circle cx={31} cy={32} r={4.5} fill="#0c1c08" />
    </svg>
  );
}
