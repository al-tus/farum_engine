interface SplitMaximizeIconProps {
  size?: number;
  className?: string;
}

export function SplitMaximizeIcon({
  size = 18,
  className = "text-primary overflow-visible",
}: SplitMaximizeIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <g className="portrait-arrow-tr">
        <polyline points="15 3 21 3 21 9" />
        <line x1="21" y1="3" x2="14" y2="10" />
      </g>
      <g className="portrait-arrow-bl">
        <polyline points="9 21 3 21 3 15" />
        <line x1="3" y1="21" x2="10" y2="14" />
      </g>
    </svg>
  );
}
