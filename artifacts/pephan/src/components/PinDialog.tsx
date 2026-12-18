import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Delete, Lock } from "lucide-react";
import { useT } from "@/hooks/use-language";
import { verifyPin, savePin } from "@/lib/pin";
import { CN } from "@/theme/cornerNook";

type Flow = "verify" | "create" | "change";

interface PinDialogProps {
  flow: Flow;
  onSuccess: () => void;
  onCancel: () => void;
  onPinSaved?: () => void;
}

const DOT_COUNT = 4;

function PinPad({
  title,
  subtitle,
  digits,
  onKey,
  error,
  shake,
}: {
  title: string;
  subtitle?: string;
  digits: string;
  onKey: (k: string) => void;
  error: string | null;
  shake: boolean;
}) {
  const keys = ["1","2","3","4","5","6","7","8","9","","0","⌫"];
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-col items-center gap-1">
        <p
          className="font-black text-xl text-center tracking-tight"
          style={{ color: CN.ink, fontFamily: CN.fontRounded }}
        >
          {title}
        </p>
        {subtitle && (
          <p className="text-xs font-medium text-center" style={{ color: CN.secondary }}>
            {subtitle}
          </p>
        )}
      </div>

      {/* Dots */}
      <motion.div
        className="flex gap-3.5 my-1"
        animate={shake ? { x: [0, -8, 8, -8, 8, 0] } : { x: 0 }}
        transition={{ duration: 0.35 }}
      >
        {Array.from({ length: DOT_COUNT }).map((_, i) => {
          const filled = i < digits.length;
          return (
            <div
              key={i}
              className="w-4 h-4 rounded-full transition-all duration-150"
              style={{
                backgroundColor: error ? CN.accent : filled ? CN.ink : CN.well,
                transform: filled ? "scale(1.15)" : "scale(1)",
              }}
            />
          );
        })}
      </motion.div>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="text-xs font-bold -mt-2"
            style={{ color: CN.accent, fontFamily: CN.fontRounded }}
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Numpad */}
      <div className="grid grid-cols-3 gap-2.5 w-full">
        {keys.map((k, i) => {
          if (k === "") return <div key={i} />;
          return (
            <button
              key={i}
              onClick={() => onKey(k)}
              className="h-14 rounded-[20px] text-2xl font-black transition-transform active:scale-95 flex items-center justify-center tabular-nums"
              style={{
                background: CN.well,
                color: CN.ink,
                fontFamily: CN.fontRounded,
              }}
            >
              {k === "⌫" ? <Delete className="w-5 h-5" strokeWidth={2.2} /> : k}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function PinDialog({ flow, onSuccess, onCancel, onPinSaved }: PinDialogProps) {
  const t = useT();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [digits, setDigits] = useState("");
  const [newPinBuffer, setNewPinBuffer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

  function triggerShake(msg: string) {
    setError(msg);
    setShake(true);
    setTimeout(() => setShake(false), 400);
    setTimeout(() => setDigits(""), 350);
  }

  function handleKey(k: string) {
    if (k === "⌫") {
      setDigits(prev => prev.slice(0, -1));
      setError(null);
      return;
    }
    if (digits.length >= DOT_COUNT) return;
    const next = digits + k;
    setDigits(next);
    setError(null);

    if (next.length < DOT_COUNT) return;

    setTimeout(() => evaluate(next), 80);
  }

  function evaluate(pin: string) {
    if (flow === "verify") {
      if (verifyPin(pin)) {
        onSuccess();
      } else {
        triggerShake(t("pin_wrong"));
      }
      return;
    }

    if (flow === "create") {
      if (step === 1) {
        setNewPinBuffer(pin);
        setDigits("");
        setError(null);
        setStep(2);
      } else {
        if (pin === newPinBuffer) {
          savePin(pin);
          onPinSaved?.();
          onSuccess();
        } else {
          setNewPinBuffer("");
          setStep(1);
          triggerShake(t("pin_mismatch"));
        }
      }
      return;
    }

    if (flow === "change") {
      if (step === 1) {
        if (verifyPin(pin)) {
          setDigits("");
          setError(null);
          setStep(2);
        } else {
          triggerShake(t("pin_wrong"));
        }
      } else if (step === 2) {
        setNewPinBuffer(pin);
        setDigits("");
        setError(null);
        setStep(3);
      } else {
        if (pin === newPinBuffer) {
          savePin(pin);
          onPinSaved?.();
          onSuccess();
        } else {
          setNewPinBuffer("");
          setStep(2);
          triggerShake(t("pin_mismatch"));
        }
      }
    }
  }

  const titleMap: Record<string, string> = {
    "verify-1":  t("pin_verify_title"),
    "create-1":  t("pin_create_title"),
    "create-2":  t("pin_create_title"),
    "change-1":  t("pin_create_title"),
    "change-2":  t("pin_create_title"),
    "change-3":  t("pin_create_title"),
  };
  const subMap: Record<string, string> = {
    "verify-1":  t("pin_verify_sub"),
    "create-1":  t("pin_create_step1"),
    "create-2":  t("pin_create_step2"),
    "change-1":  t("pin_change_step1"),
    "change-2":  t("pin_create_step1"),
    "change-3":  t("pin_create_step2"),
  };

  const key = `${flow}-${step}`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ background: "rgba(21,23,28,0.48)", fontFamily: CN.fontBody }}
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.94, opacity: 0, y: 12 }}
        transition={{ type: "spring", damping: 28, stiffness: 300 }}
        className="w-full max-w-sm p-6 rounded-[30px] overflow-hidden"
        style={{ background: CN.surface, boxShadow: CN.dockShadow }}
      >
        <div className="flex flex-col items-center justify-center mb-5 relative">
          <div className="absolute right-0 top-0">
            <button
              onClick={onCancel}
              className="text-xs font-extrabold px-3 py-1.5 rounded-full transition-opacity active:opacity-70"
              style={{ background: CN.well, color: CN.secondary, fontFamily: CN.fontRounded }}
            >
              {t("cancel_btn")}
            </button>
          </div>
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center"
            style={{ background: CN.ink }}
          >
            <Lock className="w-6 h-6" color={CN.inkInverse} strokeWidth={2.2} />
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={key}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.16 }}
          >
            <PinPad
              title={titleMap[key] ?? ""}
              subtitle={subMap[key]}
              digits={digits}
              onKey={handleKey}
              error={error}
              shake={shake}
            />
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
