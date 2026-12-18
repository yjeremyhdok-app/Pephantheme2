import { useState, useEffect, useRef } from "react";
import { Check, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useT } from "@/hooks/use-language";
import { useAppState } from "@/hooks/use-app-state";
import { useGetWorkers, useGetGardenOwners } from "@/lib/local-api-hooks";
import { sound } from "@/lib/sound";
import { CN } from "@/theme/cornerNook";
import { PastelAvatar } from "@/components/corner-nook/CornerNookPrimitives";

function loadCombineMode(): { enabled: boolean; jobs: string[] } {
  try { return JSON.parse(localStorage.getItem("pephan_combine_mode") || '{"enabled":false,"jobs":[]}'); }
  catch { return { enabled: false, jobs: [] }; }
}
function getCustomJobLabelFAB(key: string): string {
  try {
    const list: { key: string; label: string }[] = JSON.parse(localStorage.getItem("pephan_custom_hai_khoans") || "[]");
    return list.find(j => j.key === key)?.label ?? key;
  } catch { return key; }
}

export function SwitchFAB() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  const { workerId, setWorkerId, jobType } = useAppState();
  const { data: workers } = useGetWorkers();
  const isLamCong = jobType === "lam_cong";
  const isHai = jobType === "hai_ca_phe" || jobType === "hai_tieu";
  const isKhoan = jobType !== null && !isLamCong && !isHai;

  const workerList = (workers as any[]) ?? [];
  const workerLabel = isLamCong ? t("worker_label_lc") : isKhoan ? t("worker_label_khoan") : t("worker_label");

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-[28] bg-black/25" onClick={() => setOpen(false)} />
      )}
      <div
        ref={ref}
        className="fixed right-4 z-30 flex flex-col items-end gap-2.5"
        style={{ bottom: "calc(6.5rem + env(safe-area-inset-bottom, 0px))" }}
      >
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              className="rounded-[26px] w-56 overflow-hidden p-3"
              style={{
                backgroundColor: CN.surface,
                boxShadow: CN.dockShadow,
              }}
            >
              <p
                className="text-[11px] font-bold uppercase tracking-wider px-2 pb-2"
                style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
              >
                {workerLabel}
              </p>
              <div className="space-y-1 max-h-60 overflow-y-auto">
                {workerList.map((w: any) => {
                  const active = workerId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => { setWorkerId(w.id); setOpen(false); sound.select(); }}
                      className="w-full flex items-center gap-2.5 px-2 py-2 rounded-[18px] text-[13.5px] font-bold transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? CN.well : "transparent",
                        color: CN.ink,
                        fontFamily: CN.fontRounded,
                      }}
                    >
                      <PastelAvatar name={w.name} seed={w.id ?? w.name} size={28} />
                      <span className="flex-1 text-left truncate">{w.name}</span>
                      {active && (
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: CN.ink, color: CN.inkInverse }}
                        >
                          <Check className="w-3 h-3" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          whileTap={{ scale: 0.93 }}
          onClick={() => { setOpen(p => !p); sound.tap(); }}
          className="w-12 h-12 rounded-full flex items-center justify-center cursor-pointer"
          style={{
            backgroundColor: CN.ink,
            color: CN.inkInverse,
            boxShadow: CN.dockShadow,
          }}
          aria-label={workerLabel}
        >
          {open ? (
            <X className="w-5 h-5" strokeWidth={2.5} />
          ) : (
            <svg width={22} height={22} viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="8" r="4.5" fill="currentColor" />
              <path d="M4.5 20.5C4.5 16.63 7.86 13.5 12 13.5C16.14 13.5 19.5 16.63 19.5 20.5" fill="currentColor" />
            </svg>
          )}
        </motion.button>
      </div>
    </>
  );
}

export function GardenSwitchFAB() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  const { gardenOwnerId, setGardenOwnerId, jobType } = useAppState();
  const { data: gardenOwners } = useGetGardenOwners();
  const isLamCong = jobType === "lam_cong";
  const isHai = jobType === "hai_ca_phe" || jobType === "hai_tieu";
  const isCustomJob = jobType !== null && !isLamCong && !isHai;
  const isKhoanSaoOrHo = (() => {
    if (!isCustomJob || !jobType) return false;
    try {
      const list: { key: string; calcType?: string }[] = JSON.parse(localStorage.getItem("pephan_custom_hai_khoans") || "[]");
      const ct = list.find(j => j.key === jobType)?.calcType;
      return ct === "sao_hecta" || ct === "ho" || ct === "bao" || ct === "san_luong_kg";
    } catch { return false; }
  })();

  const gardenList = (gardenOwners as any[]) ?? [];
  const gardenLabel = isKhoanSaoOrHo ? t("lc_owner_fallback") : isLamCong ? t("garden_label_lc") : t("garden_label");

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-[28] bg-black/25" onClick={() => setOpen(false)} />
      )}
      <div
        ref={ref}
        className="fixed right-[4.625rem] z-30 flex flex-col items-end gap-2.5"
        style={{ bottom: "calc(6.5rem + env(safe-area-inset-bottom, 0px))" }}
      >
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              className="rounded-[26px] w-56 overflow-hidden p-3"
              style={{
                backgroundColor: CN.surface,
                boxShadow: CN.dockShadow,
              }}
            >
              <p
                className="text-[11px] font-bold uppercase tracking-wider px-2 pb-2"
                style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
              >
                {gardenLabel}
              </p>
              <div className="space-y-1 max-h-60 overflow-y-auto">
                {gardenList.map((g: any) => {
                  const active = gardenOwnerId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => { setGardenOwnerId(g.id); setOpen(false); sound.select(); }}
                      className="w-full flex items-center gap-2.5 px-2 py-2 rounded-[18px] text-[13.5px] font-bold transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? CN.well : "transparent",
                        color: CN.ink,
                        fontFamily: CN.fontRounded,
                      }}
                    >
                      <PastelAvatar name={g.name} seed={`g-${g.id ?? g.name}`} size={28} />
                      <span className="flex-1 text-left truncate">{g.name}</span>
                      {active && (
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: CN.ink, color: CN.inkInverse }}
                        >
                          <Check className="w-3 h-3" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          whileTap={{ scale: 0.93 }}
          onClick={() => { setOpen(p => !p); sound.tap(); }}
          className="w-12 h-12 rounded-full flex items-center justify-center cursor-pointer"
          style={{
            backgroundColor: CN.surface,
            color: CN.ink,
            boxShadow: CN.dockShadow,
          }}
          aria-label={gardenLabel}
        >
          {open ? (
            <X className="w-5 h-5" strokeWidth={2.5} />
          ) : (
            <svg width={21} height={21} viewBox="0 0 24 24" fill="none">
              <circle cx="11" cy="9.5" r="4" fill="currentColor" />
              <path d="M4 20.5C4 17 7.13 14 11 14C14.87 14 18 17 18 20.5" fill="currentColor" />
              <path d="M15 7.5L16 5L17.8 6.8L19.6 4.5L21 7V10H15V7.5Z" fill={CN.accent} />
            </svg>
          )}
        </motion.button>
      </div>
    </>
  );
}

export function CombineModeFAB() {
  const [open, setOpen] = useState(false);
  const [combineMode, setCombineMode] = useState(loadCombineMode);
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  const { jobType, setJobType } = useAppState();

  useEffect(() => {
    const h = () => setCombineMode(loadCombineMode());
    window.addEventListener("pephan:combine-changed", h);
    return () => window.removeEventListener("pephan:combine-changed", h);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  if (!combineMode.enabled || combineMode.jobs.length === 0) return null;

  const getLabel = (jk: string) =>
    jk === "lam_cong" ? t("badge_lam_ngay")
    : jk === "hai_ca_phe" ? t("job_hai_ca_phe")
    : jk === "hai_tieu" ? t("job_hai_tieu")
    : getCustomJobLabelFAB(jk);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-[28] bg-black/25" onClick={() => setOpen(false)} />
      )}
      <div
        ref={ref}
        className="fixed left-4 z-30 flex flex-col items-start gap-2.5"
        style={{ bottom: "calc(6.5rem + env(safe-area-inset-bottom, 0px))" }}
      >
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              className="rounded-[26px] w-56 overflow-hidden p-3"
              style={{
                backgroundColor: CN.surface,
                boxShadow: CN.dockShadow,
              }}
            >
              <p
                className="text-[11px] font-bold uppercase tracking-wider px-2 pb-2"
                style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
              >
                {t("combine_today_title")}
              </p>
              <div className="space-y-1">
                {combineMode.jobs.map((jk) => {
                  const active = jobType === jk;
                  return (
                    <button
                      key={jk}
                      type="button"
                      onClick={() => { setJobType(jk); setOpen(false); sound.select(); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[18px] text-[13.5px] font-bold transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? CN.well : "transparent",
                        color: CN.ink,
                        fontFamily: CN.fontRounded,
                      }}
                    >
                      <span className="flex-1 text-left truncate">{getLabel(jk)}</span>
                      {active && (
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: CN.accent, color: "#FFFFFF" }}
                        >
                          <Check className="w-3 h-3" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          whileTap={{ scale: 0.93 }}
          onClick={() => { setOpen(p => !p); sound.tap(); }}
          className="w-12 h-12 rounded-full flex items-center justify-center cursor-pointer"
          style={{
            backgroundColor: CN.accent,
            color: "#FFFFFF",
            boxShadow: CN.dockShadow,
          }}
          aria-label={t("combine_today_title")}
        >
          {open ? (
            <X className="w-5 h-5" strokeWidth={2.5} />
          ) : (
            <svg width={21} height={21} viewBox="0 0 24 24" fill="none">
              <rect x="4" y="4" width="7" height="7" rx="2.5" fill="currentColor" />
              <rect x="13" y="4" width="7" height="7" rx="2.5" fill="currentColor" fillOpacity="0.65" />
              <rect x="4" y="13" width="7" height="7" rx="2.5" fill="currentColor" fillOpacity="0.65" />
              <rect x="13" y="13" width="7" height="7" rx="2.5" fill="currentColor" fillOpacity="0.65" />
            </svg>
          )}
        </motion.button>
      </div>
    </>
  );
}
