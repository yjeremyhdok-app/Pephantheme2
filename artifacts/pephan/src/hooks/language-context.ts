import { createContext } from "react";
import type { Language, TranslationKey } from "@/i18n/translations";

export type { Language };

export type LangCtx = {
  language: Language;
  setLanguage: (l: Language) => void;
  t: (key: TranslationKey) => string;
  edeOverrides: Partial<Record<TranslationKey, string>>;
  setEdeOverride: (key: TranslationKey, value: string) => void;
  clearEdeOverride: (key: TranslationKey) => void;
  resetAllEdeOverrides: () => void;
};

export const LanguageContext = createContext<LangCtx | null>(null);
