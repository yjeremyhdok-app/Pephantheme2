import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

/**
 * Corner Nook Navigation & Core Icon Set
 * Crisp rounded monochrome duotone SVGs (currentColor + soft tonal fill).
 * Zero gradients, zero glossy stripes, zero drop shadows.
 */
function Svg({ size = 24, className, style, children }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
    >
      {children}
    </svg>
  );
}

// ─── Nhà (House) ─────────────────────────────────────────────────────────────
export function IconNha(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        d="M3.5 10.6L12 3.5l8.5 7.1V19a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-8.4Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path d="M9.5 21v-5.2a2.5 2.5 0 0 1 5 0V21" fill="currentColor" fillOpacity={0.22} />
    </Svg>
  );
}

// ─── Người (Person) ───────────────────────────────────────────────────────────
export function IconNguoi(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="8" r="4" fill="currentColor" fillOpacity={0.16} />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" fill="currentColor" fillOpacity={0.14} />
    </Svg>
  );
}

// ─── Thêm người (Add Person) ──────────────────────────────────────────────────
export function IconThemNguoi(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="9.5" cy="8.2" r="3.6" fill="currentColor" fillOpacity={0.16} />
      <path d="M3 20a6.5 6.5 0 0 1 13 0" fill="currentColor" fillOpacity={0.14} />
      <path d="M19 8v6M16 11h6" strokeWidth={2.2} />
    </Svg>
  );
}

// ─── Thêm chủ (Add Owner / Person + Crown) ────────────────────────────────────
export function IconThemChu(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10.5" cy="9.2" r="3.6" fill="currentColor" fillOpacity={0.16} />
      <path d="M3.5 20.5a7 7 0 0 1 14 0" fill="currentColor" fillOpacity={0.14} />
      <path
        d="M15 8.5l1-3.2 2 1.6 2-1.8 1 3.4H15Z"
        fill="currentColor"
        fillOpacity={0.22}
        strokeWidth={1.7}
      />
    </Svg>
  );
}

// ─── Lịch sử (History Clock) ──────────────────────────────────────────────────
export function IconLichSu(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity={0.1} stroke="none" />
      <path d="M3.8 12a8.2 8.2 0 1 0 2.4-5.8L4 8.4" />
      <path d="M4 4.5v3.9h3.9" />
      <path d="M12 7.8v4.4l2.8 1.8" />
    </Svg>
  );
}

// ─── Tính tổng (Bar Chart) ────────────────────────────────────────────────────
export function IconTinhTong(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="13.5" width="4.2" height="7" rx="1.6" fill="currentColor" fillOpacity={0.16} />
      <rect x="9.9" y="8.5" width="4.2" height="12" rx="1.6" fill="currentColor" fillOpacity={0.2} />
      <rect x="16.3" y="4" width="4.2" height="16.5" rx="1.6" fill="currentColor" fillOpacity={0.9} />
    </Svg>
  );
}

// ─── Menu ─────────────────────────────────────────────────────────────────────
export function IconMenu(props: IconProps) {
  return (
    <Svg {...props} strokeWidth={2.3}>
      <path d="M4.5 7h15" />
      <path d="M4.5 12h15" />
      <path d="M4.5 17h10.5" />
    </Svg>
  );
}

// ─── Hôm nay (Today Calendar) ────────────────────────────────────────────────
export function IconHomNay(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3.2" fill="currentColor" fillOpacity={0.12} />
      <path d="M3.5 9.8h17" />
      <path d="M8.5 3.2v3.3M15.5 3.2v3.3" />
      <circle cx="12" cy="15" r="2.2" fill="currentColor" stroke="none" />
    </Svg>
  );
}

// ─── Lịch (Calendar with grid dots) ──────────────────────────────────────────
export function IconLich(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3.2" fill="currentColor" fillOpacity={0.12} />
      <path d="M3.5 9.8h17" />
      <path d="M8.5 3.2v3.3M15.5 3.2v3.3" />
      <circle cx="8.5" cy="13.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="13.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="13.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="17.2" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="17.2" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="17.2" r="1" fill="currentColor" stroke="none" />
    </Svg>
  );
}

// ─── Khoán (Harvest basket) ───────────────────────────────────────────────────
export function IconKhoan(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7.5 11.5C7.5 6.8 16.5 6.8 16.5 11.5" />
      <rect x="3.8" y="11.5" width="16.4" height="8.5" rx="2.8" fill="currentColor" fillOpacity={0.16} />
      <path d="M4.2 15.8h15.6" strokeOpacity={0.55} />
    </Svg>
  );
}

// ─── Lịch (Calendar with check) ──────────────────────────────────────────────
export function IconLichCheck(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3.2" fill="currentColor" fillOpacity={0.12} />
      <path d="M3.5 9.8h17" />
      <path d="M8.5 3.2v3.3M15.5 3.2v3.3" />
      <path d="M8.6 15.2l2.3 2.3 4.5-4.5" strokeWidth={2.2} />
    </Svg>
  );
}
