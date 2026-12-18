import type { SVGProps } from "react";

type SvgProps = { className?: string; style?: React.CSSProperties; size?: number } & Omit<SVGProps<SVGSVGElement>, "style" | "className">;

/**
 * Shared Corner Nook Icon Wrapper
 * Flat rounded monochrome duotone SVGs (24x24, currentColor + soft tonal fill).
 * Zero gradients, zero drop shadows, zero glossy highlights.
 * Adapts cleanly to Light mode, Dark mode, active Ink pills, and Tomato badges.
 */
function CnIcon({ className = "w-6 h-6", style, size, strokeWidth = 2, children }: SvgProps & { strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

export function IcoDevCode(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="3.2" fill="currentColor" fillOpacity={0.12} />
      <path d="M9 10l-2.5 2 2.5 2M15 10l2.5 2-2.5 2M13 9.2l-2 5.6" />
    </CnIcon>
  );
}

export function IcoNguoi(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="12" cy="8" r="3.8" fill="currentColor" fillOpacity={0.16} />
      <path d="M4.8 19.8a7.2 7.2 0 0 1 14.4 0" fill="currentColor" fillOpacity={0.14} />
    </CnIcon>
  );
}

export function IcoThemNguoi(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="9.4" cy="8.2" r="3.5" fill="currentColor" fillOpacity={0.16} />
      <path d="M3 19.8a6.4 6.4 0 0 1 12.8 0" fill="currentColor" fillOpacity={0.14} />
      <path d="M19 8.2v5.6M16.2 11h5.6" strokeWidth={2.2} />
    </CnIcon>
  );
}

export function IcoThemChu(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="10.2" cy="9.2" r="3.5" fill="currentColor" fillOpacity={0.16} />
      <path d="M3.5 20a6.7 6.7 0 0 1 13.4 0" fill="currentColor" fillOpacity={0.14} />
      <path d="M14.8 8.5l1-3.2 2 1.6 2-1.8 1 3.4h-6Z" fill="currentColor" fillOpacity={0.22} strokeWidth={1.7} />
    </CnIcon>
  );
}

export function IcoCaiDat(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="12" cy="12" r="3.2" fill="currentColor" fillOpacity={0.18} />
      <path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
        fill="currentColor"
        fillOpacity={0.08}
      />
    </CnIcon>
  );
}

export function IcoThongTin(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="12" cy="12" r="8.8" fill="currentColor" fillOpacity={0.12} />
      <path d="M12 11.2v4.8" strokeWidth={2.2} />
      <circle cx="12" cy="7.8" r="1.1" fill="currentColor" stroke="none" />
    </CnIcon>
  );
}

export function IcoBaoMat(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M12 3.2l7 2.8v5.8c0 4.4-3 7.9-7 9.1-4-1.2-7-4.7-7-9.1V6l7-2.8Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path d="M9.2 12l2 2 3.8-3.8" strokeWidth={2.1} />
    </CnIcon>
  );
}

export function IcoBaomatOff(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M12 3.2l7 2.8v5.8c0 1.3-.3 2.5-.8 3.6M15.4 18.8c-1 .9-2.2 1.6-3.4 2.1-4-1.2-7-4.7-7-9.1V6l2.8-1.1"
        fill="currentColor"
        fillOpacity={0.1}
      />
      <path d="M4 4l16 16" strokeWidth={2.1} />
    </CnIcon>
  );
}

export function IcoLichSu(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity={0.1} stroke="none" />
      <path d="M3.8 12a8.2 8.2 0 1 0 2.4-5.8L4 8.4" />
      <path d="M4 4.5v3.9h3.9" />
      <path d="M12 7.8v4.4l2.8 1.8" />
    </CnIcon>
  );
}

export function IcoTinhTong(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <rect x="3.5" y="13.5" width="4.2" height="7" rx="1.6" fill="currentColor" fillOpacity={0.16} />
      <rect x="9.9" y="8.5" width="4.2" height="12" rx="1.6" fill="currentColor" fillOpacity={0.22} />
      <rect x="16.3" y="4" width="4.2" height="16.5" rx="1.6" fill="currentColor" fillOpacity={0.85} />
    </CnIcon>
  );
}

export function IcoNha(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M3.5 10.6L12 3.5l8.5 7.1V19a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-8.4Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path d="M9.5 21v-5.2a2.5 2.5 0 0 1 5 0V21" fill="currentColor" fillOpacity={0.2} />
    </CnIcon>
  );
}

export function IcoMenu(props: SvgProps) {
  return (
    <CnIcon {...props} strokeWidth={2.2}>
      <path d="M4.5 7h15M4.5 12h15M4.5 17h10.5" />
    </CnIcon>
  );
}

export function IcoHomNay(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3.2" fill="currentColor" fillOpacity={0.12} />
      <path d="M3.5 9.8h17" />
      <path d="M8.5 3.2v3.3M15.5 3.2v3.3" />
      <circle cx="12" cy="15" r="2.2" fill="currentColor" stroke="none" />
    </CnIcon>
  );
}

export function IcoLich(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3.2" fill="currentColor" fillOpacity={0.12} />
      <path d="M3.5 9.8h17" />
      <path d="M8.5 3.2v3.3M15.5 3.2v3.3" />
      <circle cx="8.5" cy="13.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="13.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="13.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="17.2" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="17.2" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="17.2" r="1" fill="currentColor" stroke="none" />
    </CnIcon>
  );
}

export function IcoXuatDuLieu(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M4.5 14.5v3.5a2.5 2.5 0 0 0 2.5 2.5h10a2.5 2.5 0 0 0 2.5-2.5v-3.5" fill="currentColor" fillOpacity={0.1} />
      <path d="M12 4v10.5M8 8l4-4 4 4" strokeWidth={2.1} />
    </CnIcon>
  );
}

export function IcoNhapDuLieu(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M4.5 14.5v3.5a2.5 2.5 0 0 0 2.5 2.5h10a2.5 2.5 0 0 0 2.5-2.5v-3.5" fill="currentColor" fillOpacity={0.1} />
      <path d="M12 14.5V4M8 10.5l4 4 4-4" strokeWidth={2.1} />
    </CnIcon>
  );
}

export function IcoCongViec(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <rect x="3.5" y="7.5" width="17" height="12.5" rx="3" fill="currentColor" fillOpacity={0.14} />
      <path d="M8.8 7.5V5.8a2 2 0 0 1 2-2h2.4a2 2 0 0 1 2 2v1.7" />
      <path d="M3.8 12.6h16.4" strokeOpacity={0.6} />
    </CnIcon>
  );
}

export function IcoKetHop(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="8.8" cy="12" r="5" fill="currentColor" fillOpacity={0.14} />
      <circle cx="15.2" cy="12" r="5" fill="currentColor" fillOpacity={0.2} />
    </CnIcon>
  );
}

export function IcoKhoa(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <rect x="5" y="10.5" width="14" height="10" rx="3" fill="currentColor" fillOpacity={0.16} />
      <path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" />
      <circle cx="12" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
    </CnIcon>
  );
}

export function IcoMatTroi(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="12" cy="12" r="4.2" fill="currentColor" fillOpacity={0.18} />
      <path d="M12 2.8v2.2M12 19v2.2M2.8 12H5M19 12h2.2M5.5 5.5l1.5 1.5M17 17l1.5 1.5M18.5 5.5L17 7M7 17l-1.5 1.5" />
    </CnIcon>
  );
}

export function IcoMatTrang(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M20 14.5A8.2 8.2 0 1 1 9.5 4a6.4 6.4 0 0 0 10.5 10.5Z"
        fill="currentColor"
        fillOpacity={0.16}
      />
    </CnIcon>
  );
}

export function IcoMauSac(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M12 3.2a8.8 8.8 0 1 0 0 17.6c1.2 0 2-.8 2-1.8 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.9-1.8h2.2a3.7 3.7 0 0 0 3.7-3.7c0-4.3-4-7.7-8.8-7.7Z"
        fill="currentColor"
        fillOpacity={0.12}
      />
      <circle cx="8" cy="11" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="10.8" cy="7.8" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15.2" cy="8.6" r="1.2" fill="currentColor" stroke="none" />
    </CnIcon>
  );
}

export function IcoCayNong(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M12 20.5v-8.5" />
      <path
        d="M12 12c0-4.2 3.2-7.5 7.5-7.5 0 4.3-3.3 7.5-7.5 7.5Z"
        fill="currentColor"
        fillOpacity={0.18}
      />
      <path
        d="M12 14.5c0-3.5-2.7-6.3-6.3-6.3 0 3.6 2.8 6.3 6.3 6.3Z"
        fill="currentColor"
        fillOpacity={0.12}
      />
    </CnIcon>
  );
}

export function IcoViTri(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M12 21s6.5-5.8 6.5-10.8a6.5 6.5 0 1 0-13 0C5.5 15.2 12 21 12 21Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <circle cx="12" cy="10" r="2.3" fill="currentColor" fillOpacity={0.28} />
    </CnIcon>
  );
}

export function IcoDollar(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="12" cy="12" r="8.8" fill="currentColor" fillOpacity={0.12} />
      <path d="M12 6.8v10.4M14.8 9.2c0-1.2-1.2-2-2.8-2s-2.8.8-2.8 2 1 1.7 2.8 2.1c1.8.4 2.8 1 2.8 2.3s-1.2 2.1-2.8 2.1-2.8-.9-2.8-2.1" />
    </CnIcon>
  );
}

export function IcoPrint(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M7.5 8V4.2h9V8" />
      <rect x="3.8" y="8" width="16.4" height="8" rx="2.4" fill="currentColor" fillOpacity={0.14} />
      <rect x="7.5" y="13.5" width="9" height="6.5" rx="1.4" fill="currentColor" fillOpacity={0.2} />
      <circle cx="16.5" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
    </CnIcon>
  );
}

export function IcoTrophy(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M7.5 4.5h9v5.2a4.5 4.5 0 0 1-9 0V4.5Z" fill="currentColor" fillOpacity={0.16} />
      <path d="M7.5 6.5H5.2a2.2 2.2 0 0 0 2.3 4M16.5 6.5h2.3a2.2 2.2 0 0 1-2.3 4" />
      <path d="M12 14.2v4.3M8.2 19.5h7.6" />
    </CnIcon>
  );
}

export function IcoScale(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <rect x="4" y="6.5" width="16" height="14" rx="3.2" fill="currentColor" fillOpacity={0.12} />
      <circle cx="12" cy="12.5" r="3.6" fill="currentColor" fillOpacity={0.18} />
      <path d="M12 12.5l1.8-1.6M9.5 3.8h5" />
    </CnIcon>
  );
}

export function IcoCart(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M3.5 5h2.4l1.8 9.2a2 2 0 0 0 2 1.6h7.4a2 2 0 0 0 1.9-1.5L20.5 8H6.5" fill="currentColor" fillOpacity={0.12} />
      <circle cx="9.8" cy="19.2" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="16.8" cy="19.2" r="1.4" fill="currentColor" stroke="none" />
    </CnIcon>
  );
}

export function IcoWallet(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <rect x="3.5" y="6.2" width="17" height="12.8" rx="3" fill="currentColor" fillOpacity={0.14} />
      <path d="M14.5 11.2h6v3.6h-6a1.8 1.8 0 0 1 0-3.6Z" fill="currentColor" fillOpacity={0.22} />
      <path d="M6.8 6.2l8.5-2.2a1.5 1.5 0 0 1 1.9 1.4v.8" strokeOpacity={0.6} />
    </CnIcon>
  );
}

export function IcoCuoc(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M5.5 19.5l10-10" strokeWidth={2.2} />
      <path d="M10.5 5.2l7.8 7.8c1-2.8.4-5.9-1.8-7.6a6.2 6.2 0 0 0-6-.2Z" fill="currentColor" fillOpacity={0.2} />
      <path d="M15.5 9.5l2.5-2.5" />
    </CnIcon>
  );
}

export function IcoGear(props: SvgProps) {
  return <IcoCaiDat {...props} />;
}

export function IcoBox(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M12 3.2l8 4.4v8.8L12 20.8l-8-4.4V7.6l8-4.4Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path d="M4 7.6l8 4.4 8-4.4M12 12v8.8" />
    </CnIcon>
  );
}

export function IcoCoffee(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M4.5 9.5h11.5v5.8a4.2 4.2 0 0 1-4.2 4.2H8.7a4.2 4.2 0 0 1-4.2-4.2V9.5Z" fill="currentColor" fillOpacity={0.14} />
      <path d="M16 11h1.8a2.3 2.3 0 0 1 0 4.6H16" />
      <path d="M8 5.2v1.8M12 4.2v2.8" strokeOpacity={0.65} />
    </CnIcon>
  );
}

export function IcoSprout(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M12 20v-7.5" />
      <path d="M12 13.5C12 9.5 15 6.8 19 6.8c0 4-2.8 6.7-7 6.7Z" fill="currentColor" fillOpacity={0.18} />
      <path d="M12 15.5c0-3.2-2.4-5.7-5.7-5.7 0 3.3 2.5 5.7 5.7 5.7Z" fill="currentColor" fillOpacity={0.12} />
    </CnIcon>
  );
}

export function IcoLeaf(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M5.5 18.5C5.5 10.5 10.5 5 19 4.5c-.5 8.5-6 13.5-13.5 14Z"
        fill="currentColor"
        fillOpacity={0.16}
      />
      <path d="M5 19l8-8" />
    </CnIcon>
  );
}

export function IcoTrendingUp(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M3.5 16.5l5.5-5.5 4 4 7-7" strokeWidth={2.2} />
      <path d="M15.2 8h4.8v4.8" strokeWidth={2.2} />
    </CnIcon>
  );
}

export function IcoInbox(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M4 12.5L6.5 5.5a2 2 0 0 1 1.9-1.3h7.2a2 2 0 0 1 1.9 1.3L20 12.5V18a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 18v-5.5Z"
        fill="currentColor"
        fillOpacity={0.12}
      />
      <path d="M4 12.5h4.5a3.5 3.5 0 0 0 7 0H20" />
    </CnIcon>
  );
}

export function IcoBookOpen(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M3.5 5.8c3.2-.5 6.4.3 8.5 2v12c-2.1-1.6-5.3-2.4-8.5-2V5.8Z" fill="currentColor" fillOpacity={0.14} />
      <path d="M20.5 5.8c-3.2-.5-6.4.3-8.5 2v12c2.1-1.6 5.3-2.4 8.5-2V5.8Z" fill="currentColor" fillOpacity={0.1} />
    </CnIcon>
  );
}

export function IcoGlobe(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="12" cy="12" r="8.6" fill="currentColor" fillOpacity={0.12} />
      <ellipse cx="12" cy="12" rx="3.8" ry="8.6" />
      <path d="M3.8 12h16.4M5 8h14M5 16h14" strokeOpacity={0.7} />
    </CnIcon>
  );
}

export function IcoEraser(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M14.2 4.8l5 5a2 2 0 0 1 0 2.8L12 19.8H7.5L4.8 17.1a2 2 0 0 1 0-2.8l6.6-9.5a2 2 0 0 1 2.8 0Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path d="M8.5 11l5.5 5.5M12 19.8h8" />
    </CnIcon>
  );
}

export function IcoAlertCircle(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="12" cy="12" r="8.8" fill="currentColor" fillOpacity={0.14} />
      <path d="M12 7.8v5.2" strokeWidth={2.2} />
      <circle cx="12" cy="16.2" r="1.1" fill="currentColor" stroke="none" />
    </CnIcon>
  );
}

export function IcoTinhHo(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <ellipse cx="12" cy="14" rx="7.8" ry="4.5" fill="currentColor" fillOpacity={0.16} />
      <path d="M12 4.2v6.2M9 7.5l3 3 3-3" strokeWidth={2} />
    </CnIcon>
  );
}

export function IcoTinhKg(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M7.5 8.5h9l1.8 10.2a1.8 1.8 0 0 1-1.8 2.1H7.5a1.8 1.8 0 0 1-1.8-2.1L7.5 8.5Z"
        fill="currentColor"
        fillOpacity={0.16}
      />
      <path d="M9.2 8.5a2.8 2.8 0 1 1 5.6 0" />
      <path d="M9.5 14.5h5" strokeOpacity={0.75} />
    </CnIcon>
  );
}

export function IcoTinhHecta(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <rect x="3.5" y="5" width="17" height="14" rx="2.6" fill="currentColor" fillOpacity={0.12} />
      <path d="M3.5 10.5h17M9.2 5v14M14.8 10.5V19" strokeOpacity={0.75} />
    </CnIcon>
  );
}

export function IcoSearch(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="11" cy="11" r="6.8" fill="currentColor" fillOpacity={0.12} />
      <path d="M16 16l4.4 4.4" strokeWidth={2.2} />
    </CnIcon>
  );
}

export function IcoNhom(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <circle cx="9.2" cy="8.5" r="3.2" fill="currentColor" fillOpacity={0.18} />
      <path d="M3.2 19.5a6 6 0 0 1 12 0" fill="currentColor" fillOpacity={0.14} />
      <circle cx="16.4" cy="9.4" r="2.6" fill="currentColor" fillOpacity={0.12} />
      <path d="M16.4 14.2a4.6 4.6 0 0 1 4.4 4.8" />
    </CnIcon>
  );
}

export function IcoXoa(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path d="M4.5 7h15M9.2 4.2h5.6" />
      <path d="M6.8 7l.9 11.4a2 2 0 0 0 2 1.8h4.6a2 2 0 0 0 2-1.8L17.2 7" fill="currentColor" fillOpacity={0.12} />
      <path d="M10.2 11v5.2M13.8 11v5.2" strokeOpacity={0.75} />
    </CnIcon>
  );
}

export function IcoCaPheLogo({ className = "w-6 h-6", style, size }: SvgProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} style={style} width={size} height={size} fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M25.5 11.5 C26.5 6.5 31.5 4.5 36.5 5.5 C36 10.5 32.5 14 27 13.5 C26.3 13.4 25.8 12.6 25.5 11.5 Z"
        fill="currentColor"
        fillOpacity={0.72}
      />
      <path
        d="M23.5 14 C23.5 10.5 25 8 27.5 6.5"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeOpacity={0.85}
      />
      <rect x="11" y="13" width="26" height="28" rx="13" fill="#FF5533" />
      <path
        d="M24 19.5 C20.8 23.2 27.2 29.8 24 34.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IcoTieuLogo({ className = "w-6 h-6", style, size }: SvgProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} style={style} width={size} height={size} fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M24 6 C25.5 16 25 27 24 39"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeOpacity={0.55}
      />
      <path d="M24.5 15 L17 17" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeOpacity={0.55} />
      <path d="M25 23 L32.5 21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeOpacity={0.55} />
      <path d="M24.2 31 L16.5 31.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeOpacity={0.55} />
      <circle cx="13.5" cy="17.5" r="5.5" fill="currentColor" />
      <circle cx="34.5" cy="20.5" r="5.8" fill="#FF5533" />
      <circle cx="14" cy="31.5" r="5.5" fill="currentColor" />
      <circle cx="24.5" cy="40.5" r="5.5" fill="currentColor" />
      <circle cx="31.5" cy="10.5" r="3.6" fill="currentColor" fillOpacity={0.45} />
    </svg>
  );
}


export function IcoXinChao(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M17.5 11.5l1.2-1.2a1.6 1.6 0 0 1 2.2 2.2l-5.8 6.3a6.5 6.5 0 0 1-9.2 0 6.5 6.5 0 0 1 0-9.2L11 4.5a1.6 1.6 0 0 1 2.3 2.2L9.8 10.2"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path d="M12.5 7.5l2.8-2.8a1.6 1.6 0 0 1 2.2 2.2l-2.6 2.6" />
      <path d="M15 9.8l2.5-2.5a1.6 1.6 0 0 1 2.2 2.2l-2.2 2.2" />
      <circle cx="5.2" cy="5.2" r="1.4" fill="#FF5533" stroke="none" />
    </CnIcon>
  );
}

export function IcoTinhBao(props: SvgProps) {
  return (
    <CnIcon {...props}>
      <path
        d="M7.5 8.5h9l2 10.2a2.4 2.4 0 0 1-2.4 2.8H7.9a2.4 2.4 0 0 1-2.4-2.8l2-10.2Z"
        fill="currentColor"
        fillOpacity={0.16}
      />
      <path d="M9 8.5L7.5 4.8h9L15 8.5" fill="currentColor" fillOpacity={0.1} />
      <path d="M9.5 14.5h5" strokeOpacity={0.75} />
    </CnIcon>
  );
}
