import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Scale, PackageCheck, CalendarCheck } from "lucide-react";
import { markIntroSeen } from "@/lib/intro";
import { useT } from "@/hooks/use-language";
import { CN } from "@/theme/cornerNook";
import { PephanWordmark } from "@/components/corner-nook/PephanLogoMark";

type Props = { onDone: () => void };

const SLIDE_META = [
  { id: "hai_khoan", Icon: Scale },
  { id: "lam_khoan", Icon: PackageCheck },
  { id: "lam_cong",  Icon: CalendarCheck },
];

export default function IntroScreen({ onDone }: Props) {
  const t = useT();
  const [current, setCurrent] = useState(0);
  const [exiting, setExiting] = useState(false);

  const slides = [
    {
      ...SLIDE_META[0],
      title: t("intro_slide1_title"),
      subtitle: t("intro_slide1_sub"),
      bullets: [
        { icon: "🌿", text: t("intro_slide1_b1") },
        { icon: "📅", text: t("intro_slide1_b2") },
        { icon: "💰", text: t("intro_slide1_b3") },
      ],
    },
    {
      ...SLIDE_META[1],
      title: t("intro_slide2_title"),
      subtitle: t("intro_slide2_sub"),
      bullets: [
        { icon: "🕳️", text: t("intro_slide2_b1") },
        { icon: "📦", text: t("intro_slide2_b2") },
        { icon: "👥", text: t("intro_slide2_b3") },
      ],
    },
    {
      ...SLIDE_META[2],
      title: t("intro_slide3_title"),
      subtitle: t("intro_slide3_sub"),
      bullets: [
        { icon: "📋", text: t("intro_slide3_b1") },
        { icon: "⏰", text: t("intro_slide3_b2") },
        { icon: "📊", text: t("intro_slide3_b3") },
      ],
    },
  ];

  const handleDone = useCallback(() => {
    markIntroSeen();
    setExiting(true);
    setTimeout(onDone, 360);
  }, [onDone]);

  const handleNext = () => {
    if (current < slides.length - 1) {
      setCurrent(c => c + 1);
    } else {
      handleDone();
    }
  };

  const slide = slides[current];
  const SlideIcon = slide.Icon;
  const isLast = current === slides.length - 1;

  return (
    <AnimatePresence>
      {!exiting && (
        <motion.div
          key="intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.36 }}
          className="fixed inset-0 z-[9990] flex flex-col"
          style={{ background: CN.canvas, fontFamily: CN.fontBody }}
        >
          {/* Header: brand mark + skip */}
          <div className="flex items-center justify-between px-5 pt-10 pb-3 landscape:pt-3 landscape:pb-1">
            <PephanWordmark size="sm" variant="dark" showMark />

            <button
              onClick={handleDone}
              className="text-sm font-extrabold px-4 py-1.5 rounded-full transition-opacity active:opacity-70"
              style={{ background: CN.well, color: CN.secondary, fontFamily: CN.fontRounded }}
            >
              {t("intro_skip")}
            </button>
          </div>

          {/* Slide content */}
          <div className="flex-1 flex flex-col items-center justify-center px-5 pb-4 landscape:justify-start landscape:overflow-y-auto landscape:pb-2 landscape:pt-2">
            <AnimatePresence mode="wait">
              <motion.div
                key={slide.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="w-full max-w-sm rounded-[30px] p-7 landscape:p-5 flex flex-col items-center text-center"
                style={{ background: CN.surface }}
              >
                {/* Icon tile */}
                <motion.div
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.08, duration: 0.32, type: "spring", stiffness: 260, damping: 22 }}
                  className="w-16 h-16 rounded-[22px] flex items-center justify-center mb-5 landscape:hidden"
                  style={{ background: CN.well }}
                >
                  <SlideIcon size={30} color={CN.ink} strokeWidth={2.2} />
                </motion.div>

                {/* Label */}
                <span
                  className="text-[11px] font-extrabold tracking-[0.14em] uppercase px-3 py-1 rounded-full mb-3 landscape:mb-2"
                  style={{ background: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
                >
                  {t("intro_overview_label")}
                </span>

                {/* Title */}
                <h1
                  className="text-3xl font-black mb-2 tracking-tight landscape:text-2xl"
                  style={{ color: CN.ink, fontFamily: CN.fontRounded, letterSpacing: "-0.025em" }}
                >
                  {slide.title}
                </h1>
                <p
                  className="text-sm font-medium mb-6 landscape:mb-3 leading-relaxed"
                  style={{ color: CN.secondary }}
                >
                  {slide.subtitle}
                </p>

                {/* Bullets */}
                <div className="w-full space-y-2.5 landscape:space-y-1.5">
                  {slide.bullets.map((b, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.16 + i * 0.07, duration: 0.25 }}
                      className="flex items-center gap-3 rounded-[18px] px-4 py-3 landscape:py-2 text-left"
                      style={{ background: CN.well }}
                    >
                      <span className="text-lg shrink-0">{b.icon}</span>
                      <span className="font-semibold text-sm leading-snug" style={{ color: CN.ink }}>
                        {b.text}
                      </span>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom controls */}
          <div
            className="flex flex-col items-center gap-4 px-5 landscape:gap-2"
            style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom, 1.5rem))" }}
          >
            {/* Dots */}
            <div className="flex gap-2 items-center">
              {slides.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrent(i)}
                  className="p-1 transition-all"
                  aria-label={`Slide ${i + 1}`}
                >
                  <span
                    className="block rounded-full transition-all"
                    style={{
                      width: i === current ? 22 : 7,
                      height: 7,
                      background: i === current ? CN.accent : CN.tertiary,
                    }}
                  />
                </button>
              ))}
            </div>

            {/* Next / Start button */}
            <button
              onClick={handleNext}
              className="w-full max-w-sm py-4 rounded-full font-extrabold text-base transition-transform active:scale-[0.98]"
              style={{
                background: CN.ink,
                color: CN.inkInverse,
                fontFamily: CN.fontRounded,
              }}
            >
              {isLast ? t("intro_start") : t("intro_next")}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
