import { motion, AnimatePresence } from "framer-motion";
import { CN } from "@/theme/cornerNook";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  snapPoints?: number[];
}

export function BottomSheet({ open, onClose, title, children }: BottomSheetProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-40"
            style={{ backgroundColor: "rgba(21, 23, 28, 0.38)", backdropFilter: "blur(4px)" }}
          />
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={0.2}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) {
                onClose();
              }
            }}
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-50 flex flex-col max-h-[88vh] overflow-hidden"
            style={{
              backgroundColor: CN.surface,
              borderRadius: "30px 30px 0 0",
              boxShadow: "0 -10px 32px rgba(21, 23, 28, 0.12)",
            }}
          >
            <div className="w-full flex justify-center pt-3 pb-2 cursor-grab active:cursor-grabbing">
              <div className="w-10 h-1.5 rounded-full" style={{ backgroundColor: CN.well }} />
            </div>
            {title && (
              <div className="px-6 pb-3 text-center">
                <h3
                  className="text-[18px] font-extrabold tracking-[-0.02em]"
                  style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                >
                  {title}
                </h3>
              </div>
            )}
            <div className="flex-1 overflow-y-auto px-5 pb-8">{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
