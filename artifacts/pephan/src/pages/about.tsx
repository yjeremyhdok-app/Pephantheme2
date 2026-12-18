import { useT } from "@/hooks/use-language";
import { BookOpen, Calendar, BarChart3, Wallet, Leaf, Moon } from "lucide-react";
import { motion } from "framer-motion";
import { CN } from "@/theme/cornerNook";
import { PastelAvatar } from "@/components/corner-nook/CornerNookPrimitives";
import { PephanLogoMark } from "@/components/corner-nook/PephanLogoMark";

export default function AboutPage() {
  const t = useT();

  const features = [
    {
      icon: <Calendar className="w-5 h-5" style={{ color: CN.ink }} strokeWidth={2} />,
      key: "about_feat_1" as const,
    },
    {
      icon: <BarChart3 className="w-5 h-5" style={{ color: CN.ink }} strokeWidth={2} />,
      key: "about_feat_2" as const,
    },
    {
      icon: <Wallet className="w-5 h-5" style={{ color: CN.ink }} strokeWidth={2} />,
      key: "about_feat_3" as const,
    },
    {
      icon: <Leaf className="w-5 h-5" style={{ color: CN.ink }} strokeWidth={2} />,
      key: "about_feat_4" as const,
    },
  ];

  return (
    <div className="flex flex-col min-h-full px-5 pb-28 pt-2 space-y-5" style={{ background: CN.canvas }}>
      {/* Display Title Block */}
      <div className="px-1">
        <p
          className="text-[13px] font-semibold"
          style={{ color: CN.secondary, fontFamily: CN.fontBody }}
        >
          {t("about_version")}
        </p>
        <h1
          className="text-[36px] font-extrabold leading-[1.02] tracking-[-0.03em]"
          style={{ color: CN.ink, fontFamily: CN.fontRounded }}
        >
          PEPHAN
        </h1>
      </div>

      {/* Hero Ink Card */}
      <div
        className="relative overflow-hidden flex flex-col items-start px-6 py-7 gap-3 rounded-[30px]"
        style={{ background: CN.cardInkBg, color: CN.cardInkFg }}
      >
        <span
          className="absolute top-5 right-5 w-11 h-11 rounded-full flex items-center justify-center"
          style={{ background: CN.accent }}
        >
          <span
            className="text-[15px] font-extrabold"
            style={{ color: "#FFFFFF", fontFamily: CN.fontRounded }}
          >
            ₫
          </span>
        </span>

        <PephanLogoMark size={64} variant="light" />

        <div className="pt-1">
          <h2
            className="text-[28px] font-extrabold leading-tight tracking-[-0.025em]"
            style={{ fontFamily: CN.fontRounded, color: CN.cardInkFg }}
          >
            PEPHAN
          </h2>
          <p
            className="text-[14px] font-medium mt-1 leading-snug max-w-[260px]"
            style={{ color: CN.cardInkMuted, fontFamily: CN.fontBody }}
          >
            {t("about_tagline")}
          </p>
        </div>

        <span
          className="text-[12px] font-bold px-3.5 py-1.5 rounded-full"
          style={{
            background: "rgba(255,255,255,0.14)",
            color: CN.cardInkFg,
            fontFamily: CN.fontRounded,
          }}
        >
          {t("about_version")}
        </span>
      </div>

      {/* User Guide card */}
      <motion.div
        whileTap={{ scale: 0.985 }}
        className="rounded-[26px] p-5 flex items-start gap-3.5"
        style={{ background: CN.surface }}
      >
        <div
          className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
          style={{ background: CN.well }}
        >
          <BookOpen className="w-5 h-5" style={{ color: CN.ink }} strokeWidth={2} />
        </div>
        <div className="flex-1 min-w-0">
          <p
            className="font-bold text-[16px]"
            style={{ color: CN.ink, fontFamily: CN.fontRounded }}
          >
            {t("about_intro_title")}
          </p>
          <p
            className="text-[13px] mt-1 leading-relaxed"
            style={{ color: CN.secondary, fontFamily: CN.fontBody }}
          >
            {t("about_intro_body")}
          </p>
        </div>
      </motion.div>

      {/* Features */}
      <div className="space-y-3">
        <h2
          className="text-[18px] font-extrabold px-1 tracking-[-0.015em]"
          style={{ color: CN.ink, fontFamily: CN.fontRounded }}
        >
          {t("about_features_title")}
        </h2>
        <div className="grid grid-cols-2 gap-3">
          {features.map((f, i) => (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              key={f.key}
              className="rounded-[26px] p-4 flex flex-col gap-3"
              style={{ background: CN.surface }}
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center"
                style={{ background: CN.well }}
              >
                {f.icon}
              </div>
              <p
                className="text-[13px] font-semibold leading-snug"
                style={{ color: CN.text, fontFamily: CN.fontBody }}
              >
                {t(f.key)}
              </p>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Dark mode feature */}
      <motion.div
        whileTap={{ scale: 0.985 }}
        className="rounded-[26px] p-4 flex items-center gap-3.5"
        style={{ background: CN.surface }}
      >
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
          style={{ background: CN.well }}
        >
          <Moon className="w-5 h-5" style={{ color: CN.ink }} strokeWidth={2} />
        </div>
        <p
          className="text-[14px] font-semibold flex-1"
          style={{ color: CN.text, fontFamily: CN.fontBody }}
        >
          {t("about_feat_5")}
        </p>
      </motion.div>

      {/* Author */}
      <div
        className="rounded-[26px] p-4 flex items-center gap-3.5"
        style={{ background: CN.surface }}
      >
        <PastelAvatar name="Y Jôrim Hđơ̆k" id={1} size={46} />
        <div className="min-w-0">
          <p
            className="font-bold text-[15px] truncate"
            style={{ color: CN.ink, fontFamily: CN.fontRounded }}
          >
            Y Jôrim Hđơ̆k
          </p>
          <p
            className="text-[12px] font-medium mt-0.5"
            style={{ color: CN.secondary, fontFamily: CN.fontBody }}
          >
            {t("about_author_role")}
          </p>
        </div>
      </div>

      <p
        className="text-center text-[12px] pb-2"
        style={{ color: CN.tertiary, fontFamily: CN.fontBody }}
      >
        PEPHAN kyua Y Jôrim Hđơ̆k
      </p>
    </div>
  );
}
