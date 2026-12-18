import React, { useId } from "react";
import { cn } from "@/lib/utils";
import { CN, getAvatarPastel, getInitials } from "@/theme/cornerNook";

/* ─────────────────────────────────────────────────────────────
 * PastelAvatar
 * Six Corner Nook pastel identity discs with dark same-hue initial.
 * Pastels are reserved exclusively for avatars per DESIGN.md.
 * ───────────────────────────────────────────────────────────── */
export interface PastelAvatarProps {
  name?: string | null;
  seed?: string | number | null;
  size?: number;
  ring?: "unseen" | "seen" | "white" | "none";
  className?: string;
  dimmed?: boolean;
}

export function PastelAvatar({
  name,
  seed,
  size = 40,
  ring = "none",
  className,
  dimmed = false,
}: PastelAvatarProps) {
  const pastel = getAvatarPastel(seed ?? name ?? "P");
  const initial = getInitials(name);
  const fontSize = Math.max(11, Math.round(size * 0.42));

  const ringStyle: React.CSSProperties =
    ring === "unseen"
      ? { boxShadow: `0 0 0 2.5px ${CN.accent}`, outline: `2px solid ${CN.canvas}`, outlineOffset: -2 }
      : ring === "seen"
      ? { boxShadow: `0 0 0 2px ${CN.hairline}` }
      : ring === "white"
      ? { boxShadow: `0 0 0 2.5px ${CN.surface}` }
      : {};

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full shrink-0 select-none font-extrabold leading-none",
        dimmed && "opacity-45",
        className
      )}
      style={{
        width: size,
        height: size,
        backgroundColor: pastel.bg,
        color: pastel.fg,
        fontSize,
        fontFamily: CN.fontRounded,
        ...ringStyle,
      }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

/* ─────────────────────────────────────────────────────────────
 * NookInkCard
 * Signature Corner Nook dark ink hero card with top-trailing
 * concave filleted notch holding a Tomato circular badge disc.
 * ───────────────────────────────────────────────────────────── */
export interface NookInkCardProps {
  children: React.ReactNode;
  badge?: React.ReactNode;
  badgeSize?: number;
  className?: string;
  onClick?: () => void;
  style?: React.CSSProperties;
}

export function NookInkCard({
  children,
  badge,
  badgeSize = 48,
  className,
  onClick,
  style,
}: NookInkCardProps) {
  const maskId = useId().replace(/:/g, "");
  // Notch leaves a 7px gap around the circular tomato badge disc
  const gap = 7;
  const notch = badgeSize + gap;
  const Tag = onClick ? "button" : "div";

  return (
    <div className={cn("relative w-full", className)} style={style}>
      {/* SVG concave cutout surface layer */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
        style={{ overflow: "visible" }}
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" rx="30" ry="30" fill="white" />
            {/* Bitten top-right rounded square notch */}
            <rect
              x={`calc(100% - ${notch}px)`}
              y="0"
              width={notch}
              height={notch}
              rx="24"
              ry="24"
              fill="black"
            />
            {/* Blend corners flush to top & right edges */}
            <rect x={`calc(100% - ${notch - 16}px)`} y="0" width={notch - 16} height={24} fill="black" />
            <rect x={`calc(100% - 24px)`} y="0" width={24} height={notch - 16} fill="black" />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          rx="30"
          ry="30"
          fill={CN.cardInkBg}
          mask={`url(#${maskId})`}
        />
        {/* Subtle concave fillet bridges at notch shoulders */}
        <path
          d={`M 0 0`}
          fill="none"
        />
      </svg>

      {/* Nested tomato disc tucked neatly inside the bitten top-trailing corner */}
      {badge && (
        <div
          className="absolute top-0 right-0 flex items-center justify-center rounded-full z-10 pointer-events-none"
          style={{
            width: badgeSize,
            height: badgeSize,
            backgroundColor: CN.accent,
            color: "#FFFFFF",
          }}
        >
          {badge}
        </div>
      )}

      {/* Card content */}
      <Tag
        {...(onClick ? { type: "button", onClick } : {})}
        className={cn(
          "relative z-0 w-full text-left p-5",
          onClick && "active:scale-[0.985] transition-transform cursor-pointer"
        )}
        style={{ color: CN.cardInkFg }}
      >
        {children}
      </Tag>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
 * NookCard
 * Borderless, shadowless white card separated by the mist/white step.
 * ───────────────────────────────────────────────────────────── */
export interface NookCardProps extends React.HTMLAttributes<HTMLDivElement> {
  radius?: "card" | "tile" | "compact";
  tone?: "surface" | "well" | "ink";
}

export function NookCard({
  radius = "card",
  tone = "surface",
  className,
  style,
  children,
  ...rest
}: NookCardProps) {
  const r = radius === "card" ? 30 : radius === "tile" ? 26 : 22;
  const bg = tone === "well" ? CN.well : tone === "ink" ? CN.cardInkBg : CN.surface;
  const fg = tone === "ink" ? CN.cardInkFg : CN.text;

  return (
    <div
      className={cn("transition-transform", className)}
      style={{
        backgroundColor: bg,
        color: fg,
        borderRadius: r,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
 * NookRankingBar
 * 12px capsule bar on a canvas track inside a white card.
 * Leader bar is Tomato #FF5533, remaining bars are Ink #15171C.
 * ───────────────────────────────────────────────────────────── */
export interface NookRankingBarProps {
  name: string;
  valueLabel: string;
  ratio: number; // 0..1
  isLeader?: boolean;
  seed?: string | number | null;
  onClick?: () => void;
}

export function NookRankingBar({
  name,
  valueLabel,
  ratio,
  isLeader = false,
  seed,
  onClick,
}: NookRankingBarProps) {
  const pct = Math.max(4, Math.min(100, Math.round(ratio * 100)));
  const Row = onClick ? "button" : "div";

  return (
    <Row
      {...(onClick ? { type: "button", onClick } : {})}
      className={cn(
        "w-full flex items-center gap-2.5 text-left py-1.5",
        onClick && "active:scale-[0.985] transition-transform cursor-pointer"
      )}
    >
      <PastelAvatar name={name} seed={seed ?? name} size={30} />
      <div className="min-w-0 w-20 shrink-0">
        <p
          className="text-[13.5px] font-bold truncate leading-tight"
          style={{ color: CN.ink, fontFamily: CN.fontRounded }}
        >
          {name}
        </p>
      </div>
      <div
        className="flex-1 h-3 rounded-full overflow-hidden"
        style={{ backgroundColor: CN.canvas }}
      >
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${pct}%`,
            backgroundColor: isLeader ? CN.accent : CN.ink,
          }}
        />
      </div>
      <span
        className="text-[13.5px] font-extrabold tabular-nums text-right shrink-0 min-w-[44px]"
        style={{ color: isLeader ? CN.accent : CN.ink, fontFamily: CN.fontRounded }}
      >
        {valueLabel}
      </span>
    </Row>
  );
}

/* ─────────────────────────────────────────────────────────────
 * NookCircleButton
 * 44px circular white disc on canvas for top-bar actions.
 * ───────────────────────────────────────────────────────────── */
export interface NookCircleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: number;
  tone?: "surface" | "ink" | "well" | "accent";
}

export function NookCircleButton({
  size = 44,
  tone = "surface",
  className,
  style,
  children,
  ...rest
}: NookCircleButtonProps) {
  const bg =
    tone === "ink"
      ? CN.ink
      : tone === "well"
      ? CN.well
      : tone === "accent"
      ? CN.accent
      : CN.surface;
  const fg =
    tone === "ink"
      ? CN.inkInverse
      : tone === "accent"
      ? "#FFFFFF"
      : CN.ink;

  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center rounded-full shrink-0 transition-transform active:scale-[0.95] cursor-pointer",
        className
      )}
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        color: fg,
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────
 * NookPageHeader
 * Heavy rounded display title block with eyebrow above & optional live dot.
 * ───────────────────────────────────────────────────────────── */
export interface NookPageHeaderProps {
  eyebrow?: string;
  title: string;
  liveDot?: boolean;
  actions?: React.ReactNode;
  className?: string;
}

export function NookPageHeader({
  eyebrow,
  title,
  liveDot = false,
  actions,
  className,
}: NookPageHeaderProps) {
  return (
    <div className={cn("flex items-end justify-between gap-3 px-5 pt-2 pb-1", className)}>
      <div className="min-w-0">
        {eyebrow && (
          <p
            className="text-[13.5px] font-bold leading-tight mb-0.5 truncate"
            style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
          >
            {eyebrow}
          </p>
        )}
        <h2
          className="flex items-center gap-2 text-[32px] font-extrabold leading-[1.05] tracking-[-0.025em] truncate"
          style={{ color: CN.ink, fontFamily: CN.fontRounded }}
        >
          {liveDot && (
            <span
              className="inline-block w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: CN.accent }}
              aria-hidden="true"
            />
          )}
          <span className="truncate">{title}</span>
        </h2>
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
