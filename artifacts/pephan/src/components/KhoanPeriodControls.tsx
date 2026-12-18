import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle, X } from "lucide-react";
import { IconLich } from "@/components/icons";
import PinDialog from "@/components/PinDialog";
import { hasPin } from "@/lib/pin";
import { useLamCong } from "@/hooks/use-lam-cong";
import { useT } from "@/hooks/use-language";
import { useAppState } from "@/hooks/use-app-state";
import { useLocalData } from "@/hooks/use-local-data";
import { CN } from "@/theme/cornerNook";

type Props = {
  recordDates: string[];
  showAction?: boolean;
  compact?: boolean;
};

/** Period controls shared by làm khoán and hái khoán. */
export function KhoanPeriodControls({ recordDates, showAction = true, compact = false }: Props) {
  const { periods, endPeriod, attendance } = useLamCong();
  const { jobType, workerId, gardenOwnerId } = useAppState();
  const { allRecords } = useLocalData();
  const t = useT();
  const [showConfirm, setShowConfirm] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const pending = useRef<(() => void) | null>(null);

  const closePeriod = () => {
    const action = () => {
      const attendanceDates = Object.entries(attendance)
        .filter(([, entry]) => entry.status === "worked" && (!entry.jobType || entry.jobType === jobType))
        .map(([date]) => date);
      const recordStoreDates = allRecords
        .filter(record =>
          record.workerId === workerId &&
          record.gardenOwnerId === gardenOwnerId &&
          (record.jobType || "hai_ca_phe") === (jobType || "hai_ca_phe"),
        )
        .map(record => record.date);
      const sourceDates = [...new Set([...recordDates, ...recordStoreDates, ...attendanceDates])].sort();
      const ok = endPeriod(new Date().toISOString().slice(0, 10), sourceDates);
      setShowConfirm(false);
      setMessage(ok ? null : t("end_period_no_data"));
      if (!ok) window.setTimeout(() => setMessage(null), 2600);
    };
    if (hasPin()) {
      pending.current = action;
      setShowPin(true);
    } else {
      action();
    }
  };

  return (
    <>
      {compact ? (
        showAction && (
          <button
            onClick={() => setShowConfirm(true)}
            className="w-full text-left px-4 py-3 text-[14px] font-bold transition-colors flex items-center gap-2.5 rounded-2xl"
            style={{ color: CN.ink, fontFamily: CN.fontRounded }}
          >
            <IconLich className="w-4 h-4 shrink-0" />
            {t("end_period_menu")}
          </button>
        )
      ) : (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
          {periods.length > 0 && (
            <span
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-bold tabular-nums"
              style={{ backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
            >
              <CheckCircle className="w-3.5 h-3.5" />
              {periods.length} {t("period_label")}
            </span>
          )}
          {showAction && (
            <button
              onClick={() => setShowConfirm(true)}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-bold transition-transform active:scale-[0.97]"
              style={{ backgroundColor: CN.ink, color: CN.inkInverse, fontFamily: CN.fontRounded }}
            >
              <IconLich className="w-3.5 h-3.5" />
              {t("end_period_menu")}
            </button>
          )}
        </div>
      )}

      {message && (
        <div
          className="rounded-2xl px-3.5 py-2.5 text-[12.5px] font-bold"
          style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
        >
          {message}
        </div>
      )}

      {createPortal(
        <AnimatePresence>
          {showConfirm && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowConfirm(false)}
                className="fixed inset-0 z-40"
                style={{ backgroundColor: "rgba(21, 23, 28, 0.42)", backdropFilter: "blur(4px)" }}
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 16 }}
                transition={{ duration: 0.18 }}
                className="fixed inset-0 z-50 flex items-center justify-center px-6"
              >
                <div
                  className="rounded-[30px] p-6 w-full max-w-sm"
                  style={{ backgroundColor: CN.surface }}
                >
                  <div className="flex justify-end -mt-2 -mr-2">
                    <button
                      onClick={() => setShowConfirm(false)}
                      className="w-9 h-9 rounded-full flex items-center justify-center"
                      style={{ backgroundColor: CN.well, color: CN.secondary }}
                      aria-label={t("cancel_btn")}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-col items-center text-center gap-3 mb-6">
                    <div
                      className="w-16 h-16 rounded-[20px] flex items-center justify-center"
                      style={{ backgroundColor: CN.canvas, color: CN.ink }}
                    >
                      <IconLich className="w-9 h-9" />
                    </div>
                    <div>
                      <h3
                        className="font-extrabold text-[19px]"
                        style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                      >
                        {t("end_period_confirm_title")}
                      </h3>
                      <p
                        className="text-[13.5px] mt-1.5 leading-snug"
                        style={{ color: CN.secondary }}
                      >
                        {t("end_period_confirm_body")}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2.5">
                    <button
                      onClick={() => setShowConfirm(false)}
                      className="flex-1 h-12 rounded-full font-bold text-[14px]"
                      style={{ backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                    >
                      {t("cancel_btn")}
                    </button>
                    <button
                      onClick={closePeriod}
                      className="flex-1 h-12 rounded-full font-bold text-[14px] text-white"
                      style={{ backgroundColor: CN.accent, fontFamily: CN.fontRounded }}
                    >
                      {t("end_period_btn")}
                    </button>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {showPin && createPortal(
        <PinDialog
          flow="verify"
          onSuccess={() => { setShowPin(false); pending.current?.(); pending.current = null; }}
          onCancel={() => { setShowPin(false); pending.current = null; }}
        />,
        document.body,
      )}
    </>
  );
}
