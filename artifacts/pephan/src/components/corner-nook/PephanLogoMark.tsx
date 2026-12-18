import { CN } from "@/theme/cornerNook";

export interface PephanLogoMarkProps {
  /** Pixel width & height (square). Defaults to 48. */
  size?: number;
  /** "dark" = Ink tile + white P (on light/mist canvas); "light" = white tile + Ink P (on dark Ink card). */
  variant?: "dark" | "light";
  /** Optional className for layout/sizing overrides. */
  className?: string;
}

/**
 * Unified Corner Nook brand mark for PEPHAN:
 * Notched squircle tile with a nested Tomato circular dot and bold geometric "P".
 * Zero gradients, zero drop shadows, crisp at 16px–512px.
 */
export function PephanLogoMark({
  size = 48,
  variant = "dark",
  className,
}: PephanLogoMarkProps) {
  const tileBg = variant === "light" ? "#FFFFFF" : CN.ink;
  const glyphFg = variant === "light" ? "#15171C" : CN.inkInverse;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="PEPHAN"
      role="img"
    >
      {/* Ink/Surface squircle with concave filleted top-right corner notch */}
      <path
        d="M32 10 H68 C74 10 77 14 78 21 C80 35 89 44 103 46 C108 47 110 50 110 56 V88 C110 100.15 100.15 110 88 110 H32 C19.85 110 10 100.15 10 88 V32 C10 19.85 19.85 10 32 10 Z"
        fill={tileBg}
      />
      {/* Nested Tomato dot cradled inside the top-right notch */}
      <circle cx="96" cy="24" r="14" fill="#FF5533" />
      {/* Bold geometric rounded "P" letterform (optically centered) */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M34 43 C34 38.5817 37.5817 35 42 35 H59 C72.2548 35 81 43.1 81 55.5 C81 67.9 72.2548 76 59 76 H50 V87 C50 91.4183 46.4183 95 42 95 C37.5817 95 34 91.4183 34 87 V43 Z M50 51.5 C50 50.1193 51.1193 49 52.5 49 H58.5 C63.6 49 66.2 51.4 66.2 55.5 C66.2 59.6 63.6 62 58.5 62 H52.5 C51.1193 62 50 60.8807 50 59.5 V51.5 Z"
        fill={glyphFg}
      />
    </svg>
  );
}

export interface PephanWordmarkProps {
  size?: "sm" | "md" | "lg";
  variant?: "dark" | "light";
  showMark?: boolean;
  className?: string;
}

/**
 * Corner Nook PEPHAN wordmark: Nunito 900 rounded caps + Tomato period dot.
 */
export function PephanWordmark({
  size = "md",
  variant = "dark",
  showMark = false,
  className,
}: PephanWordmarkProps) {
  const fg = variant === "light" ? "#FFFFFF" : CN.ink;
  const textSize =
    size === "lg" ? "text-[42px]" : size === "sm" ? "text-[18px]" : "text-[26px]";
  const markSize = size === "lg" ? 44 : size === "sm" ? 32 : 38;
  const dotSize = size === "lg" ? 10 : size === "sm" ? 5 : 7;

  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none ${className ?? ""}`}
      style={{ color: fg, fontFamily: CN.fontRounded }}
    >
      {showMark && <PephanLogoMark size={markSize} variant={variant} />}
      <span className={`inline-flex items-baseline gap-1 font-black tracking-[0.06em] leading-none ${textSize}`}>
        <span>PEPHAN</span>
        <span
          className="inline-block rounded-full shrink-0"
          style={{ width: dotSize, height: dotSize, backgroundColor: CN.accent }}
          aria-hidden="true"
        />
      </span>
    </span>
  );
}
