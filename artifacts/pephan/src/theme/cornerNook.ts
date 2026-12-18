/**
 * Centralized "Corner Nook" Design Tokens
 * Single source of truth mirrored from /DESIGN.md.
 */

export const CORNER_NOOK_COLORS = {
  light: {
    canvas: "#ECEEF2",
    surface: "#FFFFFF",
    well: "#E1E4EA",
    hairline: "#D9DCE3",
    ink: "#15171C",
    text: "#2A2D34",
    secondary: "#6A6F7A",
    tertiary: "#A3A8B2",
    accent: "#FF5533",
    accentSoft: "#FFE2DA",
  },
  dark: {
    canvas: "#0F1114",
    surface: "#1B1E23",
    well: "#262A31",
    hairline: "#2F343C",
    ink: "#F3F4F6",
    text: "#DFE1E6",
    secondary: "#9499A3",
    tertiary: "#636872",
    accent: "#FF6A4A",
    accentSoft: "#47211A",
  },
} as const;

/** Six pastel identity discs reserved exclusively for avatars */
export const AVATAR_PASTELS = [
  { key: "butter", bg: "#F8D66B", fg: "#5C4404" },
  { key: "sky", bg: "#9CC7FF", fg: "#0E3C73" },
  { key: "mint", bg: "#9EE2C1", fg: "#0F4D32" },
  { key: "lilac", bg: "#CDBBFF", fg: "#3B2378" },
  { key: "peach", bg: "#FFB999", fg: "#6B290E" },
  { key: "rose", bg: "#FFA3BB", fg: "#6B122B" },
] as const;

export const CORNER_NOOK_RADII = {
  photoHero: 34,
  photo: 30,
  photoSmall: 26,
  nook: 20,
  card: 30,
  tile: 26,
  dayTile: 11,
  pill: 9999,
} as const;

export const CORNER_NOOK_SPACING = {
  margin: 20,
  nookGap: 7,
  avatarNook: 40,
  cardPadding: 16,
  cardGap: 10,
  sectionGap: 22,
  dockHeight: 64,
} as const;

export const CORNER_NOOK_FONTS = {
  rounded: "'Nunito', -apple-system, BlinkMacSystemFont, 'SF Pro Rounded', 'Be Vietnam Pro', sans-serif",
  body: "'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif",
} as const;

/** Semantic CSS variable references for inline styles */
export const CN = {
  canvas: "var(--cn-canvas)",
  surface: "var(--cn-surface)",
  well: "var(--cn-well)",
  hairline: "var(--cn-hairline)",
  ink: "var(--cn-ink)",
  inkInverse: "var(--cn-ink-inverse)",
  text: "var(--cn-text)",
  secondary: "var(--cn-secondary)",
  tertiary: "var(--cn-tertiary)",
  accent: "var(--cn-accent)",
  accentSoft: "var(--cn-accent-soft)",
  cardInkBg: "var(--cn-card-ink-bg)",
  cardInkFg: "var(--cn-card-ink-fg)",
  cardInkMuted: "var(--cn-card-ink-muted)",
  dockShadow: "var(--cn-dock-shadow)",
  fontRounded: "var(--font-display)",
  fontBody: "var(--font-sans)",
} as const;

/** Deterministic pastel avatar color pair from any name or ID */
export function getAvatarPastel(seed?: string | number | null) {
  const s = String(seed ?? "P");
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % AVATAR_PASTELS.length;
  return AVATAR_PASTELS[idx];
}

/** Extract 1–2 uppercase initials cleanly (preserving Vietnamese letters) */
export function getInitials(name?: string | null): string {
  const cleaned = (name ?? "").trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase().slice(0, 1);
}
