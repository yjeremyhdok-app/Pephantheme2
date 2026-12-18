import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { IcoGlobe } from "@/components/icons/AppIcons";
import { useT, useLanguage, type Language } from "@/hooks/use-language";
import { CN } from "@/theme/cornerNook";

const LANGS: Array<{ code: Language; logo: string; ready: boolean }> = [
  { code: "vi",  logo: "VI",  ready: true  },
  { code: "ede", logo: "RAD", ready: true  },
];

type Props = { onSelect: () => void };

export default function LanguageSelection({ onSelect }: Props) {
  const t = useT();
  const { language, setLanguage } = useLanguage();

  const handlePick = (code: Language) => {
    setLanguage(code);
    localStorage.setItem("pephan_language", code);
    onSelect();
  };

  const langMeta = {
    vi:  { label: t("vi_label"),  sub: t("vi_sub")  },
    ede: { label: t("ede_label"), sub: t("ede_sub") },
  };

  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center p-6 z-[9999] overflow-hidden"
      style={{ backgroundColor: CN.canvas, fontFamily: CN.fontBody }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        <div className="text-center mb-8">
          <div className="relative w-20 h-20 mx-auto mb-5">
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center"
              style={{ backgroundColor: CN.ink, color: CN.inkInverse }}
            >
              <IcoGlobe className="w-10 h-10" />
            </div>
            <span
              className="absolute top-0 right-0 w-5 h-5 rounded-full"
              style={{ backgroundColor: CN.accent, border: `3px solid ${CN.canvas}` }}
              aria-hidden="true"
            />
          </div>
          <h1
            className="text-[28px] font-extrabold leading-tight tracking-[-0.025em] mb-1.5"
            style={{ color: CN.ink, fontFamily: CN.fontRounded }}
          >
            {t("lang_sel_title")}
          </h1>
          <p className="text-[14px] font-medium" style={{ color: CN.secondary }}>
            {t("lang_sel_sub")}
          </p>
        </div>

        <div className="space-y-3">
          {LANGS.map((lang, i) => {
            const meta = langMeta[lang.code];
            const isSelected = language === lang.code;
            return (
              <motion.button
                key={lang.code}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => handlePick(lang.code)}
                className="w-full rounded-[28px] p-4 flex items-center gap-4 text-left cursor-pointer transition-transform"
                style={{ backgroundColor: CN.surface }}
              >
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: isSelected ? CN.ink : CN.well,
                    color: isSelected ? CN.inkInverse : CN.ink,
                    fontFamily: CN.fontRounded,
                  }}
                >
                  <span className="font-extrabold text-[15px] tracking-wide leading-none">
                    {lang.logo}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className="font-extrabold text-[19px] leading-tight mb-0.5 truncate"
                    style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    {meta.label}
                  </p>
                  <p className="text-[13px] font-medium truncate" style={{ color: CN.secondary }}>
                    {meta.sub}
                  </p>
                </div>
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: isSelected ? CN.ink : CN.canvas,
                    color: isSelected ? CN.inkInverse : CN.secondary,
                  }}
                >
                  <Check className="w-4.5 h-4.5" strokeWidth={2.75} />
                </div>
              </motion.button>
            );
          })}
        </div>

        <p
          className="text-center text-[12px] font-medium mt-6"
          style={{ color: CN.tertiary }}
        >
          {t("lang_can_change")}
        </p>
      </motion.div>
    </div>
  );
}
