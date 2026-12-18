import React, { createContext, useContext, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { sound } from "@/lib/sound";
import { CN } from "@/theme/cornerNook";

type DynamicIslandState = {
  message: string;
  icon?: React.ReactNode;
  visible: boolean;
};

interface DynamicIslandContextType {
  show: (message: string, icon?: React.ReactNode, durationMs?: number) => void;
}

const DynamicIslandContext = createContext<DynamicIslandContextType | null>(null);

export function DynamicIslandProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<DynamicIslandState>({
    message: "",
    visible: false,
  });

  const show = (message: string, icon?: React.ReactNode, durationMs = 2500) => {
    setState({ message, icon, visible: true });
    sound.success();
    setTimeout(() => {
      setState((s) => ({ ...s, visible: false }));
    }, durationMs);
  };

  return (
    <DynamicIslandContext.Provider value={{ show }}>
      {children}
      <AnimatePresence>
        {state.visible && (
          <motion.div
            initial={{ opacity: 0, y: -18, scale: 0.92 }}
            animate={{ opacity: 1, y: 12, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.92 }}
            transition={{ type: "spring", damping: 24, stiffness: 320 }}
            className="fixed top-2 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-full flex items-center gap-2 whitespace-nowrap"
            style={{
              minWidth: 160,
              justifyContent: "center",
              backgroundColor: CN.cardInkBg,
              color: CN.cardInkFg,
              boxShadow: CN.dockShadow,
              fontFamily: CN.fontRounded,
            }}
          >
            {state.icon && <span className="shrink-0">{state.icon}</span>}
            <span className="text-[13.5px] font-bold whitespace-nowrap">{state.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </DynamicIslandContext.Provider>
  );
}

export function useDynamicIsland() {
  const ctx = useContext(DynamicIslandContext);
  if (!ctx) throw new Error("useDynamicIsland must be used within DynamicIslandProvider");
  return ctx;
}
