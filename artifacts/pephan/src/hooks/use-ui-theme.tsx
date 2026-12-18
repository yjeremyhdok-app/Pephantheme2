import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";

export type OSThemeKey =
  | "ios"
  | "coloros"
  | "harmonyos"
  | "oneui"
  | "hyperos"
  | "funtouch";

export type UIPreset = {
  key: OSThemeKey;
  brandName: string;
  deviceBrand: string;
  osVersion: string;
  tagline: string;
  swatch: string;
  accentColor: string;
  navBg: string;
  navBorder: string;
  navShadow: string;
  headerFrom: string;
  headerTo: string;
  fontFamily: string;
  cardRadius: string;
  buttonRadius: string;
  cardShadow: string;
  navEffect: "floating" | "frosted" | "flat";
  primaryHsl: string;
  primaryDarkHsl: string;
  cssRadius: string;
  brandLetter: string;
  brandLetterSecond?: string;
};

const CN_FONT = "'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";

export const OS_THEMES: UIPreset[] = [
  {
    key: "ios",
    brandName: "Corner Nook",
    deviceBrand: "Mist Grey",
    osVersion: "Light",
    tagline: "Airy · Rounded · Monochrome",
    swatch: "#15171C",
    accentColor: "#FF5533",
    primaryHsl: "223 14% 10%",
    primaryDarkHsl: "220 14% 96%",
    navBg: "#FFFFFF",
    navBorder: "transparent",
    navShadow: "0 10px 22px rgba(21,23,28,0.10)",
    headerFrom: "#15171C",
    headerTo: "#15171C",
    fontFamily: CN_FONT,
    cardRadius: "1.875rem",
    buttonRadius: "9999px",
    cardShadow: "none",
    navEffect: "floating",
    cssRadius: "1.875rem",
    brandLetter: "C",
  },
  {
    key: "coloros",
    brandName: "OPPO ColorOS",
    deviceBrand: "Corner Nook",
    osVersion: "ColorOS 15",
    tagline: "Cool mist · Borderless white",
    swatch: "#15171C",
    accentColor: "#FF5533",
    primaryHsl: "223 14% 10%",
    primaryDarkHsl: "220 14% 96%",
    navBg: "#FFFFFF",
    navBorder: "transparent",
    navShadow: "0 10px 22px rgba(21,23,28,0.10)",
    headerFrom: "#15171C",
    headerTo: "#15171C",
    fontFamily: CN_FONT,
    cardRadius: "1.875rem",
    buttonRadius: "9999px",
    cardShadow: "none",
    navEffect: "floating",
    cssRadius: "1.875rem",
    brandLetter: "O",
  },
  {
    key: "harmonyos",
    brandName: "Huawei HarmonyOS",
    deviceBrand: "Corner Nook",
    osVersion: "HarmonyOS 4",
    tagline: "Cool mist · Borderless white",
    swatch: "#15171C",
    accentColor: "#FF5533",
    primaryHsl: "223 14% 10%",
    primaryDarkHsl: "220 14% 96%",
    navBg: "#FFFFFF",
    navBorder: "transparent",
    navShadow: "0 10px 22px rgba(21,23,28,0.10)",
    headerFrom: "#15171C",
    headerTo: "#15171C",
    fontFamily: CN_FONT,
    cardRadius: "1.875rem",
    buttonRadius: "9999px",
    cardShadow: "none",
    navEffect: "floating",
    cssRadius: "1.875rem",
    brandLetter: "H",
  },
  {
    key: "oneui",
    brandName: "Samsung One UI",
    deviceBrand: "Corner Nook",
    osVersion: "One UI 7",
    tagline: "Cool mist · Borderless white",
    swatch: "#15171C",
    accentColor: "#FF5533",
    primaryHsl: "223 14% 10%",
    primaryDarkHsl: "220 14% 96%",
    navBg: "#FFFFFF",
    navBorder: "transparent",
    navShadow: "0 10px 22px rgba(21,23,28,0.10)",
    headerFrom: "#15171C",
    headerTo: "#15171C",
    fontFamily: CN_FONT,
    cardRadius: "1.875rem",
    buttonRadius: "9999px",
    cardShadow: "none",
    navEffect: "floating",
    cssRadius: "1.875rem",
    brandLetter: "S",
  },
  {
    key: "hyperos",
    brandName: "Xiaomi HyperOS",
    deviceBrand: "Corner Nook",
    osVersion: "HyperOS 2",
    tagline: "Cool mist · Borderless white",
    swatch: "#15171C",
    accentColor: "#FF5533",
    primaryHsl: "223 14% 10%",
    primaryDarkHsl: "220 14% 96%",
    navBg: "#FFFFFF",
    navBorder: "transparent",
    navShadow: "0 10px 22px rgba(21,23,28,0.10)",
    headerFrom: "#15171C",
    headerTo: "#15171C",
    fontFamily: CN_FONT,
    cardRadius: "1.875rem",
    buttonRadius: "9999px",
    cardShadow: "none",
    navEffect: "floating",
    cssRadius: "1.875rem",
    brandLetter: "M",
    brandLetterSecond: "i",
  },
  {
    key: "funtouch",
    brandName: "Corner Nook",
    deviceBrand: "Default",
    osVersion: "Corner Nook",
    tagline: "Mist grey · White cards · Tomato accent",
    swatch: "#FF5533",
    accentColor: "#FF5533",
    primaryHsl: "223 14% 10%",
    primaryDarkHsl: "220 14% 96%",
    navBg: "#FFFFFF",
    navBorder: "transparent",
    navShadow: "0 10px 22px rgba(21,23,28,0.10)",
    headerFrom: "#15171C",
    headerTo: "#15171C",
    fontFamily: CN_FONT,
    cardRadius: "1.875rem",
    buttonRadius: "9999px",
    cardShadow: "none",
    navEffect: "floating",
    cssRadius: "1.875rem",
    brandLetter: "C",
  },
];

const STORAGE_KEY = "pephan_ui_os_theme";

type UIThemeCtx = {
  osThemeKey: OSThemeKey;
  preset: UIPreset;
  setOSThemeKey: (key: OSThemeKey) => void;
};

const UIThemeContext = createContext<UIThemeCtx | null>(null);

export function UIThemeProvider({ children }: { children: ReactNode }) {
  const [osThemeKey, setOSThemeKeyState] = useState<OSThemeKey>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && OS_THEMES.find(t => t.key === saved)) return saved as OSThemeKey;
    const legacy = localStorage.getItem("pephan_ui_accent");
    if (legacy === "emerald") return "coloros";
    return "funtouch";
  });

  const preset = OS_THEMES.find(t => t.key === osThemeKey) ?? OS_THEMES[OS_THEMES.length - 1];

  const setOSThemeKey = useCallback((key: OSThemeKey) => {
    setOSThemeKeyState(key);
    localStorage.setItem(STORAGE_KEY, key);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-os-theme", osThemeKey);
    document.body.style.fontFamily = preset.fontFamily;
  }, [osThemeKey, preset]);

  return (
    <UIThemeContext.Provider value={{ osThemeKey, preset, setOSThemeKey }}>
      {children}
    </UIThemeContext.Provider>
  );
}

export function useUITheme() {
  const ctx = useContext(UIThemeContext);
  if (!ctx) throw new Error("useUITheme must be used inside UIThemeProvider");
  return ctx;
}
