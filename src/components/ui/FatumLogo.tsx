import type { SVGProps } from "react";

interface FatumLogoProps extends SVGProps<SVGSVGElement> {
  variant?: "regular" | "minimal";
}

export function FatumLogo({
  variant = "regular",
  className = "",
  ...props
}: FatumLogoProps) {
  if (variant === "minimal") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="444 388 400 400"
        className={className}
        role="img"
        aria-label="fatum"
        {...props}
      >
        <g
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="14"
          strokeLinejoin="round"
        >
          <path d="M663 412 H806 L791 459 H679 L656 484 L637 533 H760 L743 579 H621 L565 764 H513 L571 579 H474 L488 533 H587 L612 455 Z" />
          <path d="M741 694 H813 L791 764 H718 Z" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="340 318 1080 256"
      className={className}
      role="img"
      aria-label="fatum"
      {...props}
    >
      <g
        transform="translate(0 546) skewX(-16.7)"
        fill="none"
        stroke="currentColor"
        strokeWidth="36"
        strokeLinejoin="round"
        strokeLinecap="butt"
      >
        <path d="M414 0 V-170 L440 -196 H505" />
        <path d="M338 -124 H504" />
        <path d="M592 -139 H680 L695 -124 V-13 H600 L584 -30 V-60 L600 -75 H695" />
        <path d="M819 -195 V-30 L832 -13 H895" />
        <path d="M753 -140 H898" />
        <path d="M972 -152 V-30 L987 -13 H1068 L1083 -30 V-152" />
        <path d="M1158 0 V-139 H1335 L1348 -126 V0" />
        <path d="M1230 -139 V0" />
      </g>
    </svg>
  );
}
