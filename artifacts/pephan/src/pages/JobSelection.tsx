import { useState } from "react";
import { useAppState } from "@/hooks/use-app-state";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, X, Check, ChevronRight } from "lucide-react";
import { IcoLeaf, IcoCuoc, IcoCaPheLogo, IcoTieuLogo, IcoTinhKg, IcoTinhHo, IcoTinhHecta, IcoTinhBao, IcoXinChao, IcoCongViec, IcoScale } from "@/components/icons/AppIcons";
import { useT } from "@/hooks/use-language";
import { CN } from "@/theme/cornerNook";

const CUSTOM_JOBS_KEY = "pephan_custom_hai_khoans";
type CustomJob = { key: string; label: string; calcType?: string };

function loadCustomJobs(): CustomJob[] {
  try { return JSON.parse(localStorage.getItem(CUSTOM_JOBS_KEY) || "[]"); }
  catch { return []; }
}
function saveCustomJob(label: string): string {
  const key = `custom_${Date.now()}`;
  const existing = loadCustomJobs();
  const updated = [...existing, { key, label }];
  try { localStorage.setItem(CUSTOM_JOBS_KEY, JSON.stringify(updated)); } catch {}
  return key;
}
function updateCustomJobCalcType(key: string, calcType: string) {
  try {
    const jobs: CustomJob[] = JSON.parse(localStorage.getItem(CUSTOM_JOBS_KEY) || "[]");
    localStorage.setItem(CUSTOM_JOBS_KEY, JSON.stringify(jobs.map(j => j.key === key ? { ...j, calcType } : j)));
  } catch {}
}
function removeCustomJob(key: string) {
  try {
    const jobs: CustomJob[] = JSON.parse(localStorage.getItem(CUSTOM_JOBS_KEY) || "[]");
    localStorage.setItem(CUSTOM_JOBS_KEY, JSON.stringify(jobs.filter(j => j.key !== key)));
  } catch {}
}
function getNickname(): string | null {
  try { return localStorage.getItem("pephan_nickname") ?? null; } catch { return null; }
}
function saveNickname(name: string) {
  try {
    localStorage.setItem("pephan_nickname", name);
    window.dispatchEvent(new CustomEvent("pephan:nickname-changed", { detail: name }));
  } catch {}
}

type Step = "main" | "hai-khoan" | "lam-khoan" | "calc-type" | "nickname";

export default function JobSelection({ onBackToLang }: { onBackToLang?: () => void }) {
  const { setJobType } = useAppState();
  const [, navigate] = useLocation();
  const t = useT();

  const [step, setStep] = useState<Step>("main");
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [pendingCustomKey, setPendingCustomKey] = useState<string | null>(null);
  const [nicknameInput, setNicknameInput] = useState("");

  const savedCustomJobs = loadCustomJobs();

  const goToJob = (type: string) => {
    setJobType(type);
    navigate("/");
  };

  const selectJob = (type: string) => {
    const customJobs = loadCustomJobs();
    const customJob = customJobs.find(j => j.key === type);
    if (customJob && !customJob.calcType) {
      setPendingCustomKey(type);
      setStep("calc-type");
      return;
    }
    if (!getNickname()) {
      setPendingCustomKey(type);
      setStep("nickname");
      return;
    }
    goToJob(type);
  };

  const handleCustomSubmit = () => {
    const label = customName.trim();
    if (!label) return;
    const key = saveCustomJob(label);
    setPendingCustomKey(key);
    setStep("calc-type");
  };

  const handleCalcTypeSelect = (calcType: string) => {
    if (pendingCustomKey) {
      updateCustomJobCalcType(pendingCustomKey, calcType);
    }
    selectJob(pendingCustomKey!);
  };

  const handleNicknameSubmit = () => {
    const name = nicknameInput.trim();
    if (name) saveNickname(name);
    goToJob(pendingCustomKey!);
  };

  const CALC_OPTIONS = [
    { key: "kg",           icon: <IcoTinhKg className="w-7 h-7" />,    label: t("calc_type_kg"),    sub: t("calc_type_kg_desc") },
    { key: "bao",          icon: <IcoTinhBao className="w-7 h-7" />,   label: t("calc_type_bao"),   sub: t("calc_type_bao_desc") },
    { key: "san_luong_kg", icon: <IcoScale className="w-7 h-7" />,     label: t("calc_type_sl_kg"), sub: t("calc_type_sl_kg_desc") },
    { key: "ho",           icon: <IcoTinhHo className="w-7 h-7" />,    label: t("calc_type_ho"),    sub: t("calc_type_ho_desc") },
    { key: "sao_hecta",    icon: <IcoTinhHecta className="w-7 h-7" />, label: t("calc_type_sao"),   sub: t("calc_type_sao_desc") },
  ];

  const backBtn = (onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-bold mb-3 cursor-pointer active:scale-95 transition-transform"
      style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
    >
      <ChevronRight className="w-4 h-4 rotate-180" />
      <span>{t("go_back")}</span>
    </button>
  );

  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center p-6 z-[9999] overflow-y-auto landscape:justify-start landscape:py-6"
      style={{ backgroundColor: CN.canvas, fontFamily: CN.fontBody }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm relative z-10"
      >
        <AnimatePresence mode="wait">
          {/* ── MAIN ── */}
          {step === "main" && (
            <motion.div key="main" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} className="space-y-3">
              {onBackToLang && backBtn(onBackToLang)}

              <div className="text-center mb-7">
                <h1
                  className="text-[28px] font-extrabold tracking-[-0.025em] leading-tight mb-1"
                  style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                >
                  {t("job_sel_title")}
                </h1>
                <p className="text-[14px] font-medium" style={{ color: CN.secondary }}>
                  {t("job_sel_sub")}
                </p>
              </div>

              {[
                { icon: <IcoLeaf className="w-6 h-6" />, title: t("hai_khoan"), sub: t("hai_khoan_sub"), arrow: true, onClick: () => { setShowCustom(false); setStep("hai-khoan"); } },
                { icon: <IcoCuoc className="w-6 h-6" />, title: t("job_lam_cong"), sub: t("lam_cong_sub"), arrow: false, onClick: () => selectJob("lam_cong") },
                { icon: <IcoCongViec className="w-6 h-6" />, title: t("badge_lam_khoan"), sub: t("custom_job_section"), arrow: true, onClick: () => { setShowCustom(false); setStep("lam-khoan"); } },
              ].map((item, i) => (
                <motion.button
                  key={item.title}
                  type="button"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={item.onClick}
                  className="w-full rounded-[28px] p-4 flex items-center gap-3.5 text-left cursor-pointer"
                  style={{ backgroundColor: CN.surface }}
                >
                  <div
                    className="w-13 h-13 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: CN.well, color: CN.ink }}
                  >
                    {item.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className="font-extrabold text-[18px] leading-tight truncate mb-0.5"
                      style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                    >
                      {item.title}
                    </p>
                    <p className="text-[13px] font-medium truncate" style={{ color: CN.secondary }}>
                      {item.sub}
                    </p>
                  </div>
                  {item.arrow && (
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: CN.canvas, color: CN.secondary }}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  )}
                </motion.button>
              ))}

              <p className="text-center text-[12px] font-medium pt-3" style={{ color: CN.tertiary }}>
                {t("change_in_settings")}
              </p>
            </motion.div>
          )}

          {/* ── HÁI KHOÁN ── */}
          {step === "hai-khoan" && (
            <motion.div key="hai-khoan" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} className="space-y-3">
              {backBtn(() => setStep("main"))}

              <div className="text-center mb-6">
                <h1
                  className="text-[26px] font-extrabold tracking-[-0.025em] mb-1"
                  style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                >
                  {t("hai_khoan")}
                </h1>
                <p className="text-[14px] font-medium" style={{ color: CN.secondary }}>
                  {t("pick_hai_type")}
                </p>
              </div>

              {[
                { key: "hai_ca_phe", icon: <IcoCaPheLogo className="w-8 h-8" />, title: t("job_hai_ca_phe"), sub: t("ca_phe_price") },
                { key: "hai_tieu",   icon: <IcoTieuLogo className="w-8 h-8" />,  title: t("job_hai_tieu"),   sub: t("tieu_price") },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectJob(item.key)}
                  className="w-full rounded-[28px] p-4 flex items-center gap-3.5 text-left active:scale-[0.97] transition-transform cursor-pointer"
                  style={{ backgroundColor: CN.surface }}
                >
                  <div
                    className="w-13 h-13 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: CN.well }}
                  >
                    {item.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-extrabold text-[18px] leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                      {item.title}
                    </p>
                    <p className="text-[13px] font-medium mt-0.5" style={{ color: CN.secondary }}>
                      {item.sub}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: CN.tertiary }} />
                </button>
              ))}
            </motion.div>
          )}

          {/* ── LÀM KHOÁN ── */}
          {step === "lam-khoan" && (
            <motion.div key="lam-khoan" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} className="space-y-3">
              {backBtn(() => setStep("main"))}

              <div className="text-center mb-6">
                <h1
                  className="text-[26px] font-extrabold tracking-[-0.025em] mb-1"
                  style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                >
                  {t("badge_lam_khoan")}
                </h1>
                <p className="text-[14px] font-medium" style={{ color: CN.secondary }}>
                  {t("custom_job_section")}
                </p>
              </div>

              {savedCustomJobs.map(job => (
                <button
                  key={job.key}
                  type="button"
                  onClick={() => selectJob(job.key)}
                  className="w-full rounded-[26px] p-4 flex items-center gap-3.5 text-left active:scale-[0.97] transition-transform cursor-pointer"
                  style={{ backgroundColor: CN.surface }}
                >
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: CN.well, color: CN.ink }}
                  >
                    <IcoLeaf className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-extrabold text-[17px] truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                      {job.label}
                    </p>
                    <p className="text-[12.5px] font-medium" style={{ color: CN.secondary }}>
                      {t("badge_lam_khoan")}
                    </p>
                  </div>
                </button>
              ))}

              <AnimatePresence mode="wait">
                {!showCustom ? (
                  <motion.button
                    key="add-btn"
                    type="button"
                    exit={{ opacity: 0, scale: 0.96 }}
                    onClick={() => setShowCustom(true)}
                    className="w-full rounded-[26px] p-4 flex items-center justify-center gap-2 font-extrabold text-[14px] cursor-pointer active:scale-[0.97] transition-transform"
                    style={{
                      backgroundColor: CN.surface,
                      color: CN.ink,
                      border: `2px dashed ${CN.hairline}`,
                      fontFamily: CN.fontRounded,
                    }}
                  >
                    <Plus className="w-5 h-5" />
                    <span>{t("add_custom_job_btn")}</span>
                  </motion.button>
                ) : (
                  <motion.div
                    key="add-form"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="rounded-[26px] p-3 flex gap-2"
                    style={{ backgroundColor: CN.surface }}
                  >
                    <input
                      autoFocus
                      type="text"
                      value={customName}
                      onChange={e => setCustomName(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && handleCustomSubmit()}
                      placeholder={t("job_name_placeholder")}
                      className="flex-1 rounded-full px-4 py-2.5 outline-none text-[14px] font-medium"
                      style={{ backgroundColor: CN.well, color: CN.ink }}
                    />
                    <button
                      type="button"
                      onClick={handleCustomSubmit}
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                      style={{ backgroundColor: CN.ink, color: CN.inkInverse }}
                    >
                      <Check className="w-4 h-4" strokeWidth={3} />
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowCustom(false); setCustomName(""); }}
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                      style={{ backgroundColor: CN.well, color: CN.secondary }}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* ── CALC TYPE ── */}
          {step === "calc-type" && (
            <motion.div key="calc-type" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} className="space-y-2.5">
              {backBtn(() => {
                if (pendingCustomKey) {
                  removeCustomJob(pendingCustomKey);
                  setPendingCustomKey(null);
                }
                setStep("lam-khoan");
              })}

              <div className="text-center mb-5">
                <h1
                  className="text-[24px] font-extrabold tracking-[-0.025em] mb-1"
                  style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                >
                  {t("calc_type_dialog_title")}
                </h1>
                <p className="text-[13px] font-medium" style={{ color: CN.secondary }}>
                  {t("change_in_settings")}
                </p>
              </div>

              {CALC_OPTIONS.map(opt => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleCalcTypeSelect(opt.key)}
                  className="w-full rounded-[24px] p-4 flex items-center gap-3.5 text-left active:scale-[0.97] transition-transform cursor-pointer"
                  style={{ backgroundColor: CN.surface }}
                >
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: CN.well, color: CN.ink }}
                  >
                    {opt.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-extrabold text-[15.5px] leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                      {opt.label}
                    </p>
                    <p className="text-[12.5px] font-medium mt-0.5" style={{ color: CN.secondary }}>
                      {opt.sub}
                    </p>
                  </div>
                </button>
              ))}
            </motion.div>
          )}

          {/* ── NICKNAME ── */}
          {step === "nickname" && (
            <motion.div key="nickname" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} className="space-y-4">
              {backBtn(() => setStep("main"))}

              <div className="text-center mb-4">
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4"
                  style={{ backgroundColor: CN.ink, color: CN.inkInverse }}
                >
                  <IcoXinChao className="w-10 h-10" />
                </div>
                <h1
                  className="text-[24px] font-extrabold tracking-[-0.025em] mb-1"
                  style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                >
                  {t("nickname_title")}
                </h1>
                <p className="text-[13.5px] font-medium" style={{ color: CN.secondary }}>
                  {t("nickname_sub")}
                </p>
              </div>

              <div className="rounded-[28px] p-4 space-y-3" style={{ backgroundColor: CN.surface }}>
                <input
                  autoFocus
                  type="text"
                  value={nicknameInput}
                  onChange={e => setNicknameInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleNicknameSubmit()}
                  placeholder={t("nickname_placeholder")}
                  className="w-full rounded-full px-4 py-3.5 outline-none text-[15px] font-semibold"
                  style={{ backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                />
                <button
                  type="button"
                  onClick={handleNicknameSubmit}
                  className="w-full rounded-full py-3.5 font-extrabold text-[15px] active:scale-[0.97] transition-transform cursor-pointer"
                  style={{ backgroundColor: CN.ink, color: CN.inkInverse, fontFamily: CN.fontRounded }}
                >
                  {t("nickname_confirm")}
                </button>
              </div>

              <button
                type="button"
                onClick={() => goToJob(pendingCustomKey!)}
                className="w-full text-center text-[13.5px] font-bold py-2 cursor-pointer"
                style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
              >
                {t("nickname_skip")}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
