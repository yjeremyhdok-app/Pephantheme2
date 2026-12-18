import React, { createContext, useContext, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useT } from "@/hooks/use-language";

type TourStepId = "step-search" | "step-worker" | "step-garden" | "step-totals";

interface TourContextType {
  startTour: () => void;
  nextStep: () => void;
  endTour: () => void;
  isActive: boolean;
}

const TourContext = createContext<TourContextType | null>(null);

const STEP_IDS: TourStepId[] = ["step-search", "step-worker", "step-garden", "step-totals"];

export function TourProvider({ children }: { children: React.ReactNode }) {
  const t = useT();
  const [isActive, setIsActive] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [rect, setRect] = useState<{ x: number, y: number, w: number, h: number } | null>(null);

  const tourSteps = [
    { id: "step-search", title: t("tour_step_search_title"), description: t("tour_step_search_desc") },
    { id: "step-worker", title: t("tour_step_worker_title"), description: t("tour_step_worker_desc") },
    { id: "step-garden", title: t("tour_step_garden_title"), description: t("tour_step_garden_desc") },
    { id: "step-totals", title: t("tour_step_totals_title"), description: t("tour_step_totals_desc") },
  ];

  useEffect(() => {
    if (!isActive) return;
    const step = tourSteps[currentStepIndex];
    if (!step) return;

    const updateRect = () => {
      const el = document.querySelector(`[data-tour-step="${step.id}"]`);
      if (el) {
        const r = el.getBoundingClientRect();
        setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
      } else {
        setRect(null);
      }
    };

    updateRect();
    const interval = setInterval(updateRect, 500);
    window.addEventListener("resize", updateRect);
    return () => {
      clearInterval(interval);
      window.removeEventListener("resize", updateRect);
    };
  }, [isActive, currentStepIndex]);

  const startTour = () => {
    setIsActive(true);
    setCurrentStepIndex(0);
  };

  const nextStep = () => {
    if (currentStepIndex < tourSteps.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    } else {
      endTour();
    }
  };

  const endTour = () => {
    setIsActive(false);
    localStorage.setItem("pephan_tour_done", "true");
    window.dispatchEvent(new Event("pephan:tour-done"));
  };

  const tooltipTop = rect
    ? (rect.y + rect.h + 12 > window.innerHeight - 90 ? rect.y - 12 - 90 : rect.y + rect.h + 12)
    : window.innerHeight / 2 - 50;

  const tooltipLeft = rect
    ? Math.max(12, Math.min(rect.x + rect.w / 2 - 100, window.innerWidth - 212))
    : window.innerWidth / 2 - 100;

  return (
    <TourContext.Provider value={{ startTour, nextStep, endTour, isActive }}>
      {children}
      <AnimatePresence>
        {isActive && (
          <div className="fixed inset-0 z-[100] pointer-events-none">
            {/* Backdrop with cutout — always clickable to advance */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 pointer-events-auto"
              style={{
                background: "rgba(0,0,0,0.6)",
                clipPath: rect
                  ? `polygon(0% 0%, 0% 100%, ${rect.x - 8}px 100%, ${rect.x - 8}px ${rect.y - 8}px, ${rect.x + rect.w + 8}px ${rect.y - 8}px, ${rect.x + rect.w + 8}px ${rect.y + rect.h + 8}px, ${rect.x - 8}px ${rect.y + rect.h + 8}px, ${rect.x - 8}px 100%, 100% 100%, 100% 0%)`
                  : undefined,
                transition: "clip-path 0.3s ease-out"
              }}
              onClick={(e) => {
                if (rect && e.clientX >= rect.x - 8 && e.clientX <= rect.x + rect.w + 8 && e.clientY >= rect.y - 8 && e.clientY <= rect.y + rect.h + 8) {
                  return;
                }
                nextStep();
              }}
            />

            {/* Tooltip — always visible so user can always skip/next */}
            <motion.div
              key={currentStepIndex}
              initial={{ opacity: 0, scale: 0.92, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 8 }}
              transition={{ type: "spring", stiffness: 400, damping: 28 }}
              className="absolute pointer-events-auto bg-white rounded-2xl shadow-xl w-[200px]"
              style={{
                top: tooltipTop,
                left: tooltipLeft,
                padding: "10px 12px 8px",
              }}
            >
              <p className="text-[11px] font-bold text-gray-800 leading-tight">{tourSteps[currentStepIndex].title}</p>
              <p className="text-[10.5px] text-gray-500 mt-0.5 leading-snug">{tourSteps[currentStepIndex].description}</p>
              <div className="flex items-center justify-between mt-2">
                <span className="text-[10px] text-gray-300 font-medium tabular-nums">{currentStepIndex + 1}/{tourSteps.length}</span>
                <div className="flex gap-1.5 items-center">
                  <button onClick={endTour} className="text-[10px] text-gray-400 font-medium px-1.5 py-0.5">{t("tour_skip")}</button>
                  <button onClick={nextStep} className="bg-blue-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg">
                    {currentStepIndex < tourSteps.length - 1 ? t("tour_next") : t("tour_done")}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </TourContext.Provider>
  );
}

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useTour must be used within TourProvider");
  return ctx;
}
