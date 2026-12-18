import { motion } from "framer-motion";
import { Plus, Search } from "lucide-react";
import { CN } from "@/theme/cornerNook";

interface EmptyStateProps {
  variant: "records" | "search" | "advances" | "workers" | "generic";
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function EmptyState({ variant, title, description, action }: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="flex flex-col items-center justify-center p-6 text-center rounded-[30px]"
      style={{ backgroundColor: CN.surface }}
    >
      <div
        className="w-16 h-16 rounded-[20px] flex items-center justify-center mb-4"
        style={{
          border: `2px dashed ${CN.tertiary}`,
          color: CN.secondary,
          backgroundColor: CN.canvas,
        }}
      >
        {variant === "search" ? (
          <Search className="w-6 h-6" strokeWidth={2.2} />
        ) : (
          <Plus className="w-6 h-6" strokeWidth={2.2} />
        )}
      </div>

      <h3
        className="text-[17px] font-bold mb-1"
        style={{ color: CN.ink, fontFamily: CN.fontRounded }}
      >
        {title}
      </h3>
      <p
        className="text-[13.5px] font-medium max-w-[260px] leading-snug"
        style={{ color: CN.secondary }}
      >
        {description}
      </p>

      {action && (
        <button
          onClick={action.onClick}
          className="mt-5 px-5 h-[42px] rounded-full text-[14px] font-bold text-white transition-transform active:scale-[0.97]"
          style={{ backgroundColor: CN.accent, fontFamily: CN.fontRounded }}
        >
          {action.label}
        </button>
      )}
    </motion.div>
  );
}
