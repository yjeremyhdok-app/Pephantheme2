import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useT } from "@/hooks/use-language";
import { CN } from "@/theme/cornerNook";
import { PephanLogoMark, PephanWordmark } from "@/components/corner-nook/PephanLogoMark";

type Props = { onDone: () => void };

export default function SplashScreen({ onDone }: Props) {
  const [phase, setPhase] = useState<"in" | "hold" | "out">("in");
  const t = useT();

  useEffect(() => {
    const t1 = setTimeout(() => setPhase("hold"), 400);
    const t2 = setTimeout(() => setPhase("out"),  1400);
    const t3 = setTimeout(() => onDone(),          1900);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [onDone]);

  return (
    <AnimatePresence>
      {phase !== "out" && (
        <motion.div
          key="splash"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: "easeInOut" }}
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-center px-6"
          style={{ background: CN.canvas, fontFamily: CN.fontBody }}
        >
          {/* Logo block */}
          <motion.div
            initial={{ opacity: 0, scale: 0.86, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-5"
          >
            {/* Corner Nook notched Ink squircle brand mark */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.08, type: "spring", stiffness: 260, damping: 22 }}
            >
              <PephanLogoMark size={104} variant="dark" />
            </motion.div>

            {/* App name */}
            <div className="text-center flex flex-col items-center">
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.14 }}
              >
                <PephanWordmark size="lg" variant="dark" />
              </motion.div>
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.24 }}
                className="text-sm font-semibold mt-2"
                style={{ color: CN.secondary }}
              >
                {t("app_tagline")}
              </motion.p>
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.34 }}
                className="text-[11px] font-extrabold tracking-[0.16em] uppercase mt-4"
                style={{ color: CN.tertiary, fontFamily: CN.fontRounded }}
              >
                {t("welcome")}
              </motion.p>
            </div>
          </motion.div>

          {/* Subtle loading dots */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.55, duration: 0.35 }}
            className="absolute bottom-14 landscape:bottom-4 flex gap-2 items-center"
          >
            {[0, 1, 2].map(i => (
              <motion.span
                key={i}
                animate={{ opacity: [0.25, 1, 0.25], y: [0, -4, 0] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.18, ease: "easeInOut" }}
                className="w-2 h-2 rounded-full inline-block"
                style={{ background: i === 1 ? CN.accent : CN.ink }}
              />
            ))}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
