import { useContext, useState, useCallback, type ReactNode } from "react";
import { LanguageContext } from "@/hooks/language-context";
import { translations } from "@/i18n/translations";
import type { Language, TranslationKey } from "@/i18n/translations";

export type { Language };

const LANG_KEY = "pephan_language";
const EDE_OVERRIDES_KEY = "pephan_ede_overrides";

function loadLanguage(): Language {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored === "vi" || stored === "ede") return stored;
  } catch {}
  return "vi";
}

function loadEdeOverrides(): Partial<Record<TranslationKey, string>> {
  try {
    const raw = localStorage.getItem(EDE_OVERRIDES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(loadLanguage);
  const [edeOverrides, setEdeOverrides] = useState<Partial<Record<TranslationKey, string>>>(loadEdeOverrides);

  const setLanguage = useCallback((l: Language) => {
    setLanguageState(l);
    try { localStorage.setItem(LANG_KEY, l); } catch {}
  }, []);

  const t = useCallback((key: TranslationKey): string => {
    if (language === "ede") {
      if (edeOverrides[key] !== undefined) return edeOverrides[key]!;
      return (translations.ede as Record<string, string>)[key] ?? (translations.vi as Record<string, string>)[key] ?? key;
    }
    return (translations.vi as Record<string, string>)[key] ?? key;
  }, [language, edeOverrides]);

  const setEdeOverride = useCallback((key: TranslationKey, value: string) => {
    setEdeOverrides(prev => {
      const next = { ...prev, [key]: value };
      try { localStorage.setItem(EDE_OVERRIDES_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const clearEdeOverride = useCallback((key: TranslationKey) => {
    setEdeOverrides(prev => {
      const next = { ...prev };
      delete next[key];
      try { localStorage.setItem(EDE_OVERRIDES_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const resetAllEdeOverrides = useCallback(() => {
    setEdeOverrides({});
    try { localStorage.removeItem(EDE_OVERRIDES_KEY); } catch {}
  }, []);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, edeOverrides, setEdeOverride, clearEdeOverride, resetAllEdeOverrides }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside LanguageProvider");
  return ctx;
}

export function useT() {
  return useLanguage().t;
}
