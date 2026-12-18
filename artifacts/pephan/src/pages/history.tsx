import { useAppState } from "@/hooks/use-app-state";
import { useGetRecords, useDeleteRecord, useUpdateRecord, useGetGardenOwners, useGetWorkers, getGetRecordsQueryKey } from "@/lib/local-api-hooks";
import { useLocalData } from "@/hooks/use-local-data";
import { format, parseISO, addMonths } from "date-fns";
import { getDayName } from "@/lib/day-utils";
import { Edit2, Trash2, CheckCircle, Check, X, Plus, Minus, ChevronLeft, ChevronRight, ChevronDown, ArrowUp, ArrowDown, FileText, Copy, Users, User, Layers } from "lucide-react";
import { IcoTrendingUp, IcoInbox, IcoCaPheLogo, IcoTieuLogo } from "@/components/icons/AppIcons";
import { IconLich, IconLichSu, IconNguoi, IconKhoan } from "@/components/icons";
import { JobTypeBadge } from "@/components/JobTypeBadge";
import { getSecondaryJob, setSecondaryJob, calcSecondaryTotal, getAllSecondaryJobs, type SecondaryJobData } from "@/lib/secondary-job";
import { SwitchFAB, GardenSwitchFAB } from "@/components/SwitchFAB";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { useMemo, useRef, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useLamCong, calcDayIncome, periodContainsDate, type DayRecord, type WorkPeriod } from "@/hooks/use-lam-cong";
import { PERIOD_RAINBOW } from "@/lib/period-colors";
import { calcSlotsTotalIncome } from "@/lib/slots-utils";
import { useT } from "@/hooks/use-language";
import { useUITheme } from "@/hooks/use-ui-theme";
import PinDialog from "@/components/PinDialog";
import { hasPin } from "@/lib/pin";
import { EmptyState } from "@/components/ui/EmptyState";
import { CN } from "@/theme/cornerNook";
import { PastelAvatar } from "@/components/corner-nook/CornerNookPrimitives";
import { getRecordTotalBags, normalizeColBags, computeTotalBags } from "@/lib/local-db";

// ─── Custom job label helper ─────────────────────────────────────────────────
const CUSTOM_JOBS_KEY = "pephan_custom_hai_khoans";
function getCustomJobList(): { key: string; label: string; calcType?: string }[] {
  try { return JSON.parse(localStorage.getItem(CUSTOM_JOBS_KEY) || "[]"); }
  catch { return []; }
}
function getCustomJobLabel(key: string): string {
  return getCustomJobList().find(j => j.key === key)?.label ?? key;
}
function getCalcTypeForJob(key: string): string | undefined {
  return getCustomJobList().find(j => j.key === key)?.calcType;
}

// ─── Combine mode helpers ─────────────────────────────────────────────────────
const COMBINE_KEY = "pephan_combine_mode";
function loadCombineMode(): { enabled: boolean; jobs: string[] } {
  try { return JSON.parse(localStorage.getItem(COMBINE_KEY) || '{"enabled":false,"jobs":[]}'); }
  catch { return { enabled: false, jobs: [] }; }
}
function getJobTypeBadgeStyle(jt: string): string {
  if (jt === "lam_cong") return "bg-[var(--cn-ink)] text-[var(--cn-surface)]";
  if (jt === "hai_ca_phe") return "bg-[var(--cn-well)] text-[var(--cn-ink)]";
  if (jt === "hai_tieu") return "bg-[var(--cn-well)] text-[var(--cn-ink)]";
  return "bg-[var(--cn-accent-soft)] text-[var(--cn-accent)]";
}
function getJobTypeHeaderStyle(_jt: string): string {
  return "bg-transparent";
}
function getJobShortLabel(jt: string, t: (k: any) => string): string {
  if (jt === "lam_cong") return t("badge_lam_ngay");
  if (jt === "hai_ca_phe") return t("job_hai_ca_phe");
  if (jt === "hai_tieu") return t("job_hai_tieu");
  return getCustomJobLabel(jt);
}

// Returns a unique localStorage prefix for each ho-like calcType.
// ho  → "pephan_ho"   (original keys, backward compat)
// bao → "pephan_bao"
// san_luong_kg → "pephan_slkg"
// null/undefined → "pephan_ho" (legacy fallback)
function hoLikePrefix(ct?: string | null): string {
  if (ct === "bao") return "pephan_bao";
  if (ct === "san_luong_kg") return "pephan_slkg";
  return "pephan_ho";
}
// ─── Ho session helper ────────────────────────────────────────────────────────
function loadHoSession(jt: string, date: string, ct?: string | null): { workerIds?: number[]; gardenId?: number } {
  const k = `${hoLikePrefix(ct)}_session_${jt}_${date}`;
  try { return JSON.parse(localStorage.getItem(k) || "{}"); }
  catch { return {}; }
}

// ─── Khoan extra helper ───────────────────────────────────────────────────────
type KhoanExtra = { holeCount?: number; pricePerHole?: number; areaValue?: number; pricePerArea?: number; workerCount?: number; lamChung?: boolean };
function loadKhoanExtra(jt: string, wid: number, gid: number, date: string, ct?: string | null): KhoanExtra {
  try {
    if (ct) {
      // Only read ct-specific key to avoid cross-contamination between calcTypes
      return JSON.parse(localStorage.getItem(`pephan_khoan_extra_${jt}_${ct}_${wid}_${gid}_${date}`) || "{}");
    }
    const old: KhoanExtra = JSON.parse(localStorage.getItem(`pephan_khoan_extra_${jt}_${wid}_${gid}_${date}`) || "{}");
    if (old.holeCount !== undefined || old.areaValue !== undefined) return old;
    const hoData: KhoanExtra = JSON.parse(localStorage.getItem(`pephan_ho_data_${jt}_${date}`) || "{}");
    if (hoData.holeCount !== undefined || hoData.pricePerHole !== undefined) return hoData;
    return old;
  } catch { return {}; }
}
function calcKhoanIncome(extra: KhoanExtra, calcType: string | undefined, fallbackPrice: number | null): number {
  if (calcType === "ho" || calcType === "bao" || calcType === "san_luong_kg") {
    const { holeCount = 0, pricePerHole = 0 } = extra;
    const gross = holeCount * pricePerHole * 1000;
    const wc = extra.workerCount || 1;
    return gross / wc;
  }
  if (calcType === "sao_hecta") {
    const { pricePerArea = 0, workerCount = 1 } = extra;
    const price = pricePerArea > 0 ? pricePerArea : (fallbackPrice ?? 0);
    return price > 0 ? Math.round((price * 1000) / workerCount) : 0;
  }
  return 0;
}

// ─── Monthly Summary Card ────────────────────────────────────────────────────

type LcEntry = { date: string; status: string; overtimeHours: number; workerCount?: number; customHours?: number; adminSalarySnapshot?: number; overtimeRateSnapshot?: number };
type MergedEntry = { type: "khoan" | "ngay" | "sec_only"; date: string; [key: string]: any };

function MonthlySummaryCard({
  mode,
  lcEntries,
  mergedEntries: harvestEntries,
  adminSalary,
  overtimeRate,
  selectedPrice,
  showKg,
  showOnlyKgAndIncome,
  jobType,
  workerId,
  gardenOwnerId,
  onTargetMonthChange,
}: {
  mode: "lam_cong" | "harvest";
  lcEntries?: LcEntry[];
  mergedEntries?: MergedEntry[];
  adminSalary: number;
  overtimeRate: number;
  selectedPrice?: number | null;
  showKg?: boolean;
  showOnlyKgAndIncome?: boolean;
  jobType?: string | null;
  workerId?: number | null;
  gardenOwnerId?: number | null;
  onTargetMonthChange?: (month: string) => void;
}) {
  const t = useT();
  const { preset } = useUITheme();
  const now = new Date();
  const [monthOffset, setMonthOffset] = useState(0);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const autoNavigated = useRef(false);

  const allEntries = mode === "lam_cong" ? lcEntries : harvestEntries;
  useEffect(() => {
    if (autoNavigated.current || !allEntries || allEntries.length === 0) return;
    autoNavigated.current = true;
    const currentMonth = format(new Date(now.getFullYear(), now.getMonth(), 1), "yyyy-MM");
    const hasCurrentMonth = allEntries.some(e => e.date.startsWith(currentMonth));
    if (!hasCurrentMonth) {
      const mostRecent = [...allEntries].sort((a, b) => b.date.localeCompare(a.date))[0]?.date;
      if (mostRecent) {
        const recYear = parseInt(mostRecent.substring(0, 4));
        const recMonthIdx = parseInt(mostRecent.substring(5, 7)) - 1;
        const diffMonths = (recYear - now.getFullYear()) * 12 + (recMonthIdx - now.getMonth());
        if (diffMonths < 0) setMonthOffset(diffMonths);
      }
    }
  }, [allEntries]);

  const baseDate = useMemo(() => addMonths(new Date(now.getFullYear(), now.getMonth(), 1), monthOffset), [monthOffset]);
  const targetMonth = format(baseDate, "yyyy-MM");
  const prevMonth = format(addMonths(baseDate, -1), "yyyy-MM");
  const displayLabel = `${t("month_word")} ${baseDate.getMonth() + 1}/${baseDate.getFullYear()}`;

  useEffect(() => {
    onTargetMonthChange?.(targetMonth);
  }, [onTargetMonthChange, targetMonth]);

  function calcKg(entries: MergedEntry[], month: string): number {
    return entries
      .filter(e => e.date.startsWith(month) && e.type === "khoan")
      .reduce((s, e) => s + (e.record?.totalKg ?? 0), 0);
  }

  const stats = useMemo(() => {
    if (mode === "lam_cong" && lcEntries) {
      const month = lcEntries.filter(e => e.date.startsWith(targetMonth));
      const worked = month.filter(e => e.status === "worked").length;
      const absent = month.filter(e => e.status === "absent").length;
      const income = month.reduce((sum, e) => {
        if (e.status !== "worked") return sum;
        const wc = e.workerCount ?? 1;
        const sal = e.adminSalarySnapshot ?? adminSalary;
        const ot = e.overtimeRateSnapshot ?? overtimeRate;
        const slots = calcSlotsTotalIncome(e.date, wc, sal, ot);
        return sum + (slots > 0 ? slots : calcDayIncome(sal, ot, e.overtimeHours, e.customHours) * wc);
      }, 0);
      return { worked, absent, income, totalKg: null, prevKg: null, totalBags: 0 };
    }

    if (mode === "harvest" && harvestEntries) {
      const ct = jobType ? getCalcTypeForJob(jobType) : undefined;
      const month = harvestEntries.filter(e => e.date.startsWith(targetMonth));
      let worked = 0, absent = 0, totalKg = 0, totalBags = 0, income = 0;
      for (const e of month) {
        if (e.type === "khoan") {
          worked++;
          const isHoLike = ct === "ho" || ct === "bao" || ct === "san_luong_kg";
          if (isHoLike && jobType && workerId != null && gardenOwnerId != null) {
            const ex = loadKhoanExtra(jobType, workerId!, gardenOwnerId!, e.date, ct);
            totalKg += ex.holeCount ?? e.record?.totalKg ?? 0;
          } else if (ct === "sao_hecta" && jobType && workerId != null && gardenOwnerId != null) {
            const ex = loadKhoanExtra(jobType, workerId!, gardenOwnerId!, e.date, ct);
            totalKg += ex.areaValue ?? e.record?.totalKg ?? 0;
          } else {
            totalKg += e.record?.totalKg ?? 0;
            totalBags += getRecordTotalBags(e.record);
          }
          if (isHoLike || ct === "sao_hecta") {
            const extra = (jobType && workerId != null && gardenOwnerId != null)
              ? loadKhoanExtra(jobType, workerId!, gardenOwnerId!, e.date, ct) : {};
            income += calcKhoanIncome(extra, ct, selectedPrice ?? null);
          } else if (selectedPrice && (e.record?.totalKg ?? 0) > 0) {
            income += (e.record?.totalKg ?? 0) * selectedPrice * 1000;
          }
          income += (e as any).secIncome ?? 0;
        } else if (e.type === "ngay") {
          const entry: DayRecord = e.entry;
          if (entry.status === "worked") {
            worked++;
            const wc = entry.workerCount ?? 1;
            const sal = entry.adminSalarySnapshot ?? adminSalary;
            const ot = entry.overtimeRateSnapshot ?? overtimeRate;
            const slots = calcSlotsTotalIncome(e.date, wc, sal, ot);
            income += slots > 0 ? slots : calcDayIncome(sal, ot, entry.overtimeHours, entry.customHours) * wc;
          } else {
            absent++;
          }
        } else if (e.type === "sec_only") {
          const sec: SecondaryJobData = (e as any).secJob;
          if (sec && sec.price !== null) {
            const kg = calcSecondaryTotal(sec.columns);
            if (kg > 0) income += kg * (sec.price ?? 0) * 1000;
          }
        }
      }
      const prevKg = showKg ? calcKg(harvestEntries, prevMonth) : null;
      return { worked, absent, income, totalKg: showKg && totalKg > 0 ? totalKg : null, prevKg, totalBags };
    }
    return { worked: 0, absent: 0, income: 0, totalKg: null, prevKg: null, totalBags: 0 };
  }, [mode, lcEntries, harvestEntries, targetMonth, prevMonth, adminSalary, overtimeRate, selectedPrice, showKg, jobType, workerId, gardenOwnerId]);

  const breakdownRows = useMemo(() => {
    if (!showBreakdown || mode !== "harvest" || !harvestEntries) return [];
    const ct = jobType ? getCalcTypeForJob(jobType) : undefined;
    return harvestEntries
      .filter(e => e.date.startsWith(targetMonth))
      .map(e => {
        if (e.type === "khoan") {
          const extra = (jobType && workerId != null && gardenOwnerId != null)
            ? loadKhoanExtra(jobType, workerId, gardenOwnerId, e.date, ct) : {};
          let income = 0;
          let valueStr = "";
          if (ct === "ho" || ct === "bao" || ct === "san_luong_kg") {
            const hc = (extra as KhoanExtra).holeCount ?? e.record?.totalKg ?? 0;
            income = calcKhoanIncome(extra, ct, selectedPrice ?? null);
            const hoUnit = ct === "bao" ? t("bao_unit") : ct === "san_luong_kg" ? "kg" : t("ho_unit");
            valueStr = `${hc} ${hoUnit}`;
          } else if (ct === "sao_hecta") {
            const wc = (extra as KhoanExtra).workerCount ?? 1;
            income = calcKhoanIncome(extra, ct, selectedPrice ?? null);
            valueStr = `${wc} ${t("worker_unit_person")}`;
          } else {
            income = selectedPrice ? (e.record?.totalKg ?? 0) * selectedPrice * 1000 : 0;
            const bags = getRecordTotalBags(e.record);
            valueStr = `${e.record?.totalKg ?? 0} kg${bags > 0 ? ` · ${bags} ${t("bao_unit")}` : ""}`;
          }
          income += (e as any).secIncome ?? 0;
          return { date: e.date, valueStr, income, type: "khoan" as const };
        }
        if (e.type === "ngay") {
          const entry: DayRecord = e.entry;
          if (entry.status !== "worked") return null;
          const wc = entry.workerCount ?? 1;
          const sal = entry.adminSalarySnapshot ?? adminSalary;
          const ot = entry.overtimeRateSnapshot ?? overtimeRate;
          const income = calcSlotsTotalIncome(e.date, wc, sal, ot) || calcDayIncome(sal, ot, entry.overtimeHours, entry.customHours) * wc;
          return { date: e.date, valueStr: wc > 1 ? `${wc} ${t("worker_unit_person")}` : "", income, type: "ngay" as const };
        }
        if (e.type === "sec_only") {
          const sec = (e as any).secJob;
          if (!sec || sec.price == null) return null;
          const kg = calcSecondaryTotal(sec.columns);
          return { date: e.date, valueStr: `${kg} kg`, income: kg * (sec.price ?? 0) * 1000, type: "sec_only" as const };
        }
        return null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [showBreakdown, mode, harvestEntries, targetMonth, jobType, workerId, gardenOwnerId, selectedPrice, adminSalary, overtimeRate]);

  const cols = showOnlyKgAndIncome ? 2 : (stats.totalKg !== null ? 4 : 3);

  return (
    <div
      className="rounded-[30px] overflow-hidden"
      style={{ backgroundColor: CN.ink, color: CN.surface }}
    >
      {/* Month nav */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <button
          onClick={() => setMonthOffset(o => o - 1)}
          className="w-9 h-9 rounded-full flex items-center justify-center active:scale-95 transition-transform"
          style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 14%, transparent)", color: CN.surface }}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2">
          <IcoTrendingUp className="w-4 h-4" style={{ color: CN.accent }} />
          <span
            className="font-extrabold text-[15px] tracking-tight tabular-nums"
            style={{ fontFamily: CN.fontRounded, color: CN.surface }}
          >
            {displayLabel}
          </span>
        </div>
        <button
          onClick={() => setMonthOffset(o => Math.min(0, o + 1))}
          disabled={monthOffset >= 0}
          className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-30 active:scale-95 transition-transform"
          style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 14%, transparent)", color: CN.surface }}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Stats grid */}
      <div
        className={cn(
          "grid gap-2 px-3 pb-3",
          cols === 2 ? "grid-cols-2" : cols === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"
        )}
      >
        {!showOnlyKgAndIncome && (
          <div
            className="rounded-[20px] p-3 flex flex-col items-center gap-0.5"
            style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 9%, transparent)" }}
          >
            <span
              className="text-2xl font-black tabular-nums leading-none"
              style={{ fontFamily: CN.fontRounded, color: CN.surface }}
            >
              {stats.worked}
            </span>
            <span className="text-[11px] font-semibold text-center leading-tight opacity-70">
              {t("month_summary_worked")}
            </span>
          </div>
        )}
        {!showOnlyKgAndIncome && (
          <div
            className="rounded-[20px] p-3 flex flex-col items-center gap-0.5"
            style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 9%, transparent)" }}
          >
            <span
              className="text-2xl font-black tabular-nums leading-none"
              style={{ fontFamily: CN.fontRounded, color: CN.accent }}
            >
              {stats.absent}
            </span>
            <span className="text-[11px] font-semibold text-center leading-tight opacity-70">
              {t("month_summary_absent")}
            </span>
          </div>
        )}
        {(showOnlyKgAndIncome || stats.totalKg !== null) && (() => {
          const kg = stats.totalKg ?? 0;
          const prev = stats.prevKg ?? 0;
          const pct = prev > 0 ? Math.round(((kg - prev) / prev) * 100) : null;
          const up = pct !== null && pct >= 0;
          return (
            <div
              className="rounded-[20px] p-3 flex flex-col items-center gap-0.5"
              style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 9%, transparent)" }}
            >
              <span
                className="text-xl font-black tabular-nums leading-tight"
                style={{ fontFamily: CN.fontRounded, color: CN.surface }}
              >
                {kg % 1 === 0 ? kg : kg.toFixed(1)}
              </span>
              <span className="text-[11px] font-semibold text-center leading-tight opacity-70">
                {(() => {
                  const ct = jobType ? getCalcTypeForJob(jobType) : undefined;
                  if (ct === "ho") return t("total_hole_label");
                  if (ct === "sao_hecta") return t("total_area_label");
                  if (ct === "bao") return t("total_bag_label_hist");
                  if (ct === "san_luong_kg") return t("total_sl_kg_label_hist");
                  return t("total_kg_label");
                })()}
              </span>
              {stats.totalBags > 0 && (
                <span
                  className="text-[10px] font-extrabold px-2 py-0.5 rounded-full leading-none mt-0.5 tabular-nums"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--cn-surface) 16%, transparent)",
                    color: CN.surface,
                  }}
                >
                  {stats.totalBags} {t("bao_unit")}
                </span>
              )}
              {pct !== null && (
                <span
                  className="flex items-center gap-0.5 text-[10px] font-extrabold px-2 py-0.5 rounded-full leading-none mt-0.5 tabular-nums"
                  style={{
                    backgroundColor: up ? CN.accent : "color-mix(in srgb, var(--cn-surface) 18%, transparent)",
                    color: CN.surface,
                  }}
                >
                  {up ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />}
                  {Math.abs(pct)}%
                </span>
              )}
            </div>
          );
        })()}
        <div
          className="rounded-[20px] p-3 flex flex-col items-center justify-center gap-0.5"
          style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 12%, transparent)" }}
        >
          <span
            className="text-[15px] font-black tabular-nums leading-tight text-center"
            style={{ fontFamily: CN.fontRounded, color: CN.surface }}
          >
            {stats.income > 0 ? `${Math.round(stats.income).toLocaleString("vi-VN")} đ` : "—"}
          </span>
          <span className="text-[11px] font-semibold text-center leading-tight opacity-70">
            {t("month_summary_income")}
          </span>
        </div>
      </div>

      {/* Breakdown toggle — harvest mode only */}
      {mode === "harvest" && stats.income > 0 && (
        <>
          <button
            onClick={() => setShowBreakdown(v => !v)}
            className="w-full py-2.5 text-xs font-bold transition-opacity hover:opacity-100 opacity-85 flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: "color-mix(in srgb, var(--cn-surface) 7%, transparent)",
              color: CN.surface,
              fontFamily: CN.fontRounded,
            }}
          >
            <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", showBreakdown && "rotate-180")} />
            {showBreakdown ? t("monthly_breakdown_hide") : t("monthly_breakdown_toggle")}
          </button>

          {showBreakdown && (
            <div style={{ backgroundColor: CN.surface, color: CN.text }}>
              <div
                className="px-4 py-2 flex items-center justify-between"
                style={{ backgroundColor: CN.well }}
              >
                <span className="text-[11px] font-bold" style={{ color: CN.secondary }}>{t("monthly_breakdown_date_col")}</span>
                <span className="text-[11px] font-bold" style={{ color: CN.secondary }}>{t("monthly_breakdown_income_col")}</span>
              </div>
              <div>
                {breakdownRows.length === 0 ? (
                  <p className="text-center text-xs py-4" style={{ color: CN.tertiary }}>{t("no_data")}</p>
                ) : (
                  breakdownRows.map((row, rIdx) => (
                    <div
                      key={`${row.type}-${row.date}`}
                      className="flex items-center justify-between px-4 py-2.5"
                      style={{ borderTop: rIdx > 0 ? `1px solid ${CN.hairline}` : undefined }}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                          {format(parseISO(row.date), "dd/MM")}
                        </span>
                        {row.valueStr && (
                          <span
                            className="text-[11px] px-2 py-0.5 rounded-full font-semibold tabular-nums"
                            style={{ backgroundColor: CN.well, color: CN.text }}
                          >
                            {row.valueStr}
                          </span>
                        )}
                        {row.type === "ngay" && (
                          <span
                            className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                            style={{ backgroundColor: CN.well, color: CN.secondary }}
                          >
                            {t("badge_lam_ngay")}
                          </span>
                        )}
                        {row.type === "sec_only" && (
                          <span
                            className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                            style={{ backgroundColor: CN.accentSoft, color: CN.accent }}
                          >
                            {t("secondary_job_label")}
                          </span>
                        )}
                      </div>
                      <span
                        className="text-sm font-extrabold tabular-nums"
                        style={{ color: row.income > 0 ? CN.ink : CN.tertiary, fontFamily: CN.fontRounded }}
                      >
                        {row.income > 0 ? `${Math.round(row.income).toLocaleString("vi-VN")} đ` : "—"}
                      </span>
                    </div>
                  ))
                )}
              </div>
              {breakdownRows.length > 0 && (
                <div
                  className="flex items-center justify-between px-4 py-3"
                  style={{ backgroundColor: CN.well }}
                >
                  <span className="text-xs font-extrabold" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("monthly_breakdown_total")}</span>
                  <span className="text-sm font-black tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                    {Math.round(stats.income).toLocaleString("vi-VN")} đ
                  </span>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

/** Collapsible section for a single closed work period in the history view. */
function PeriodHistorySection({
  period, periodIndex, entries, adminSalary, overtimeRate, workerName, employerName,
  rowRefs, t,
}: {
  period: WorkPeriod;
  periodIndex: number;
  entries: { date: string; status: string; overtimeHours: number; workerCount?: number; customHours?: number; adminSalarySnapshot?: number; overtimeRateSnapshot?: number }[];
  adminSalary: number;
  overtimeRate: number;
  workerName: string;
  employerName: string;
  rowRefs: React.MutableRefObject<Map<string, HTMLDivElement>>;
  t: (k: any) => string;
}) {
  const [open, setOpen] = useState(false);
  const color = PERIOD_RAINBOW[periodIndex % PERIOD_RAINBOW.length];
  const periodEntries = entries.filter(e => periodContainsDate(period, e.date));
  const workedCount = periodEntries.filter(e => e.status === "worked").length;
  const startFmt = format(parseISO(period.startDate), "dd/MM/yyyy");
  const endFmt   = format(parseISO(period.endDate),   "dd/MM/yyyy");

  return (
    <div
      className="rounded-[26px] overflow-hidden"
      style={{ backgroundColor: CN.surface }}
    >
      {/* Header — always visible */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3.5 text-sm transition-opacity active:opacity-80"
        style={{ backgroundColor: open ? CN.ink : CN.surface, color: open ? CN.surface : CN.ink }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: open ? CN.accent : color.border }}
          />
          <span className="font-extrabold truncate" style={{ fontFamily: CN.fontRounded }}>
            {t("period_label")} {periodIndex + 1}
          </span>
          <span className="text-xs opacity-65 tabular-nums shrink-0">{startFmt} – {endFmt}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0 ml-2">
          <span
            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums"
            style={{
              backgroundColor: open ? "color-mix(in srgb, var(--cn-surface) 16%, transparent)" : CN.well,
              color: open ? CN.surface : CN.text,
            }}
          >
            {workedCount} {t("period_days_count")}
          </span>
          <ChevronDown className={cn("w-4 h-4 transition-transform", open && "rotate-180")} />
        </div>
      </button>

      {/* Expanded entries */}
      {open && (
        <div className="px-2 pb-2 pt-1 space-y-1.5" style={{ backgroundColor: CN.surface }}>
          {periodEntries.length === 0 ? (
            <p className="px-4 py-4 text-xs text-center" style={{ color: CN.tertiary }}>{t("no_data")}</p>
          ) : periodEntries.map((entry) => {
            const dateObj = parseISO(entry.date);
            const isWorked = entry.status === "worked";
            return (
              <div
                key={entry.date}
                ref={el => { if (el) rowRefs.current.set(entry.date, el); }}
                className={cn("px-3.5 py-3 rounded-[20px] flex justify-between items-center", !isWorked && "opacity-75")}
                style={{ backgroundColor: CN.well }}
              >
                <div>
                  <p className="font-extrabold text-sm capitalize" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getDayName(dateObj, t)}</p>
                  <p className="text-xs tabular-nums" style={{ color: CN.secondary }}>{format(dateObj, "dd/MM/yyyy")}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {isWorked ? (
                    <>
                      <span
                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                        style={{ backgroundColor: CN.ink, color: CN.surface }}
                      >
                        ✓ {t("status_worked")}
                      </span>
                      {entry.customHours !== undefined ? (
                        <span
                          className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: CN.surface, color: CN.ink }}
                        >
                          {entry.customHours === 4 ? `½ ${t("days_unit")}` : `${entry.customHours}${t("ot_hour_unit")} ${t("ot_hour_unit_plural")}`}
                        </span>
                      ) : entry.overtimeHours > 0 ? (
                        <span
                          className="flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: CN.surface, color: CN.ink }}
                        >
                          <IconLichSu className="w-3 h-3" /> {entry.overtimeHours}{t("ot_hour_unit")} {t("overtime_btn")}
                        </span>
                      ) : null}
                      {(entry.workerCount ?? 1) > 1 && (
                        <span
                          className="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: CN.surface, color: CN.secondary }}
                        >
                          <IconNguoi className="w-3 h-3" />
                          {(entry.workerCount ?? 0) === 2
                            ? t("worker_count_pair")
                            : (entry.workerCount ?? 0) >= 6
                              ? t("worker_count_group")
                              : `${t("worker_count_family")} ${entry.workerCount ?? 0} ${t("worker_unit_person")}`}
                        </span>
                      )}
                      <p className="text-xs font-black tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                        {(() => {
                          const wc = entry.workerCount ?? 1;
                          const sal = (entry as any).adminSalarySnapshot ?? adminSalary;
                          const ot = (entry as any).overtimeRateSnapshot ?? overtimeRate;
                          const st = calcSlotsTotalIncome(entry.date, wc, sal, ot);
                          return (st > 0 ? st : calcDayIncome(sal, ot, entry.overtimeHours, entry.customHours) * wc).toLocaleString("vi-VN");
                        })()} đ
                      </p>
                    </>
                  ) : (
                    <span
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                      style={{ backgroundColor: CN.accentSoft, color: CN.accent }}
                    >
                      {t("status_absent")}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Compact record preview shown inside a closed khoán period accordion. */
function HarvestPeriodEntryPreview({
  item,
  isCustomJob,
  selectedPrice,
  gardenOwners,
  workers,
  t,
}: {
  item: MergedEntry;
  isCustomJob: boolean;
  selectedPrice: number | null;
  gardenOwners: any;
  workers: any;
  t: (k: any) => string;
}) {
  const dateObj = parseISO(item.date);

  if (item.type === "ngay") {
    const entry = item.entry as DayRecord;
    const worked = entry.status === "worked";
    const workerCount = entry.workerCount ?? 1;
    const salary = entry.adminSalarySnapshot ?? 0;
    const overtimeRate = entry.overtimeRateSnapshot ?? 0;
    const income = worked
      ? (calcSlotsTotalIncome(item.date, workerCount, salary, overtimeRate) ||
        calcDayIncome(salary, overtimeRate, entry.overtimeHours, entry.customHours) * workerCount)
      : 0;

    return (
      <div className="p-3.5 flex items-center justify-between gap-3 rounded-[20px]" style={{ backgroundColor: CN.well }}>
        <div className="min-w-0">
          <p className="font-extrabold text-sm capitalize" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getDayName(dateObj, t)}</p>
          <p className="text-xs tabular-nums" style={{ color: CN.secondary }}>{format(dateObj, "dd/MM/yyyy")}</p>
          {entry.workerName && (
            <p className="text-xs mt-1 truncate" style={{ color: CN.text }}>{entry.workerName}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span
            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
            style={worked ? { backgroundColor: CN.ink, color: CN.surface } : { backgroundColor: CN.accentSoft, color: CN.accent }}
          >
            {worked ? t("status_worked") : t("status_absent")}
          </span>
          {worked && income > 0 && (
            <span className="text-xs font-black tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
              {income.toLocaleString("vi-VN")} đ
            </span>
          )}
        </div>
      </div>
    );
  }

  if (item.type === "sec_only") {
    const secJob = item.secJob as SecondaryJobData;
    const total = calcSecondaryTotal(secJob.columns);
    const income = secJob.price !== null && total > 0 ? total * (secJob.price ?? 0) * 1000 : 0;
    return (
      <div className="p-3.5 flex items-center justify-between gap-3 rounded-[20px]" style={{ backgroundColor: CN.well }}>
        <div className="min-w-0">
          <p className="font-extrabold text-sm capitalize" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getDayName(dateObj, t)}</p>
          <p className="text-xs tabular-nums" style={{ color: CN.secondary }}>{format(dateObj, "dd/MM/yyyy")}</p>
          <span
            className="inline-flex items-center gap-1 mt-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
            style={{ backgroundColor: CN.surface, color: CN.ink }}
          >
            <Layers className="w-3 h-3" /> {secJob.name || t("secondary_job_label")}
          </span>
        </div>
        <div className="text-right shrink-0">
          <p className="text-lg font-black tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
            {total} <span className="text-xs font-semibold" style={{ color: CN.secondary }}>kg</span>
          </p>
          {income > 0 && <p className="text-xs font-bold tabular-nums" style={{ color: CN.secondary }}>{income.toLocaleString("vi-VN")} đ</p>}
        </div>
      </div>
    );
  }

  const record = item.record;
  const gardenName = (gardenOwners as any[])?.find((g: any) => g.id === record.gardenOwnerId)?.name || t("not_selected");
  const workerName = (workers as any[])?.find((w: any) => w.id === record.workerId)?.name;
  const calcType = isCustomJob && record.jobType
    ? getCalcTypeForJob(record.jobType) ?? (record as any).calcType
    : (record as any).calcType;
  const extra = record.jobType
    ? loadKhoanExtra(record.jobType, record.workerId, record.gardenOwnerId, record.date, calcType)
    : {};
  const displayValue = calcType === "sao_hecta"
    ? (extra.areaValue ?? record.totalKg ?? 0)
    : (calcType === "ho" || calcType === "bao" || calcType === "san_luong_kg")
      ? (extra.holeCount ?? record.totalKg ?? 0)
      : (record.totalKg ?? 0);
  const displayUnit = calcType === "sao_hecta"
    ? t("sao_unit")
    : calcType === "ho"
      ? t("ho_unit")
      : calcType === "bao"
        ? t("bao_unit")
        : calcType === "san_luong_kg" ? "kg" : "kg";
  const income = isCustomJob && calcType
    ? calcKhoanIncome(extra, calcType, selectedPrice)
    : selectedPrice && displayValue > 0 ? displayValue * selectedPrice * 1000 : 0;

  return (
    <div className="p-3.5 rounded-[20px]" style={{ backgroundColor: CN.well }}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-extrabold text-sm capitalize" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getDayName(dateObj, t)}</p>
          <p className="text-xs tabular-nums" style={{ color: CN.secondary }}>{format(dateObj, "dd/MM/yyyy")}</p>
          {workerName && (
            <p className="text-xs mt-1 truncate flex items-center gap-1.5" style={{ color: CN.secondary }}>
              <PastelAvatar name={workerName} size={18} />
              <strong style={{ color: CN.ink }}>{workerName}</strong>
            </p>
          )}
          <p className="text-xs mt-1 truncate flex items-center gap-1.5" style={{ color: CN.secondary }}>
            <PastelAvatar name={gardenName} size={18} />
            <strong style={{ color: CN.ink }}>{gardenName}</strong>
          </p>
        </div>
        <div className="text-right shrink-0">
          <span
            className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
            style={{ backgroundColor: CN.surface, color: CN.ink }}
          >
            <IconKhoan className="w-3 h-3" /> {isCustomJob ? t("badge_lam_khoan") : t("badge_hai_khoan")}
          </span>
          <p className="text-xl font-black tabular-nums mt-1" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
            {displayValue} <span className="text-xs font-semibold" style={{ color: CN.secondary }}>{displayUnit}</span>
          </p>
          {(!isCustomJob || calcType === "kg") && getRecordTotalBags(record) > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full tabular-nums mt-0.5"
              style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
            >
              {getRecordTotalBags(record)} {t("bao_unit")}
            </span>
          )}
          {income > 0 && <p className="text-xs font-bold tabular-nums" style={{ color: CN.secondary }}>{Math.round(income).toLocaleString("vi-VN")} đ</p>}
        </div>
      </div>

      {record.columns?.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {record.columns.map((col: number[], ci: number) => {
            const colBag = Math.max(0, Math.floor(Number((record as any).colBags?.[ci]) || 0));
            return (
              <div key={ci} className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
                <span className="text-[11px] font-bold w-4 shrink-0 text-center tabular-nums" style={{ color: CN.secondary }}>{ci + 1}</span>
                {col.map((value: number, ri: number) => (
                  <div
                    key={ri}
                    className="w-9 h-7 shrink-0 flex items-center justify-center rounded-[10px] text-xs font-bold tabular-nums"
                    style={{ backgroundColor: CN.surface, color: CN.ink }}
                  >
                    {value || "-"}
                  </div>
                ))}
                {(!isCustomJob || calcType === "kg") && colBag > 0 && (
                  <span
                    className="px-2 h-7 shrink-0 inline-flex items-center justify-center rounded-[10px] text-[10px] font-extrabold tabular-nums"
                    style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
                  >
                    {colBag} {t("bao_unit")}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function LamCongHistory() {
  const { attendance, adminSalary, overtimeRate, periods } = useLamCong();
  const { gardenOwnerId, workerId, historyHighlight, setHistoryHighlight } = useAppState();
  const { data: gardenOwners } = useGetGardenOwners();
  const { data: workers } = useGetWorkers();
  const t = useT();
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const employerName = (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId)?.name || t("not_selected");
  const workerName = (workers as any[])?.find((w: any) => w.id === workerId)?.name || t("not_selected");

  const entries = useMemo(() => {
    return Object.entries(attendance)
      .filter(([, rec]) => !rec.jobType || rec.jobType === "lam_cong")
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, rec]) => ({ date, ...rec }));
  }, [attendance]);

  // Current period: entries that don't fall in any closed period
  const maxClosedDate = periods.length > 0 ? periods[periods.length - 1].endDate : null;
  const currentEntries = maxClosedDate ? entries.filter(e => e.date > maxClosedDate) : entries;

  useEffect(() => {
    if (!historyHighlight) return;
    const el = rowRefs.current.get(historyHighlight);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("animate-glow-ring");
    const timer = setTimeout(() => {
      el.classList.remove("animate-glow-ring");
      setHistoryHighlight(null);
    }, 3700);
    return () => clearTimeout(timer);
  }, [historyHighlight, entries]);

  if (entries.length === 0 && periods.length === 0) {
    return (
      <EmptyState
        variant="records"
        title={t("no_data")}
        description={t("attendance_start_hint")}
      />
    );
  }

  return (
    <div className="space-y-3">
      <MonthlySummaryCard
        mode="lam_cong"
        lcEntries={currentEntries as any}
        adminSalary={adminSalary}
        overtimeRate={overtimeRate}
      />

      {/* Closed periods — newest first */}
      {periods.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-bold px-1" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>{t("period_history_section")}</p>
          {[...periods].reverse().map((period, index) => {
            const actualIdx = periods.length - 1 - index;
            return (
              <PeriodHistorySection
                key={period.id}
                period={period}
                periodIndex={actualIdx}
                entries={entries}
                adminSalary={adminSalary}
                overtimeRate={overtimeRate}
                workerName={workerName}
                employerName={employerName}
                rowRefs={rowRefs}
                t={t}
              />
            );
          })}
        </div>
      )}

      {/* Current period header */}
      {periods.length > 0 && currentEntries.length > 0 && (
        <p className="text-xs font-bold px-1 pt-1" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>{t("current_period_label")}</p>
      )}
      {currentEntries.map((entry, index) => {
        const dateObj = parseISO(entry.date);
        const isWorked = entry.status === "worked";

        return (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index * 0.03, 0.25) }}
            key={entry.date}
            ref={el => { if (el) rowRefs.current.set(entry.date, el); }}
            className="rounded-[26px] overflow-hidden"
            style={{ backgroundColor: CN.surface }}
          >
            <div className="p-4 flex justify-between items-center gap-3">
              <div>
                <h3 className="font-extrabold capitalize text-[17px] leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                  {getDayName(dateObj, t)}
                </h3>
                <p className="text-xs font-semibold tabular-nums mt-0.5" style={{ color: CN.secondary }}>{format(dateObj, "dd/MM/yyyy")}</p>
              </div>

              <div className="text-right flex flex-col items-end gap-1.5">
                {isWorked ? (
                  <>
                    <span
                      className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                      style={{ backgroundColor: CN.ink, color: CN.surface }}
                    >
                      <CheckCircle className="w-3 h-3" /> {t("status_worked")}
                    </span>
                    {entry.customHours !== undefined ? (
                      <span
                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                        style={{ backgroundColor: CN.well, color: CN.ink }}
                      >
                        {entry.customHours === 4 ? `½ ${t("days_unit")}` : `${entry.customHours}${t("ot_hour_unit")} ${t("ot_hour_unit_plural")}`}
                      </span>
                    ) : entry.overtimeHours > 0 ? (
                      <span
                        className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                        style={{ backgroundColor: CN.well, color: CN.ink }}
                      >
                        <IconLichSu className="w-3 h-3" /> {entry.overtimeHours}{t("ot_hour_unit")} {t("overtime_btn")}
                      </span>
                    ) : (
                      <span
                        className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                        style={{ backgroundColor: CN.well, color: CN.secondary }}
                      >
                        {t("no_overtime")}
                      </span>
                    )}
                    {(entry.workerCount ?? 1) > 1 && (
                      <span
                        className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                        style={{ backgroundColor: CN.well, color: CN.text }}
                      >
                        <IconNguoi className="w-3 h-3" />
                        {(entry.workerCount ?? 0) === 2
                          ? t("worker_count_pair")
                          : (entry.workerCount ?? 0) >= 6
                            ? t("worker_count_group")
                            : `${t("worker_count_family")} ${entry.workerCount ?? 0} ${t("worker_unit_person")}`}
                      </span>
                    )}
                  </>
                ) : (
                  <span
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: CN.accentSoft, color: CN.accent }}
                  >
                    {t("status_absent")}
                  </span>
                )}
              </div>
            </div>

            {isWorked && (
              <div
                className="mx-3 mb-3 px-3.5 py-3 rounded-[20px] flex items-center justify-between gap-2"
                style={{ backgroundColor: CN.well }}
              >
                <div className="flex flex-col gap-1.5 min-w-0">
                  <p className="text-xs flex items-center gap-2 truncate" style={{ color: CN.secondary }}>
                    <PastelAvatar name={workerName} size={20} />
                    <strong style={{ color: CN.ink }} className="truncate">{workerName}</strong>
                  </p>
                  <p className="text-xs flex items-center gap-2 truncate" style={{ color: CN.secondary }}>
                    <PastelAvatar name={employerName} size={20} />
                    <strong style={{ color: CN.ink }} className="truncate">{employerName}</strong>
                  </p>
                </div>
                <p className="text-[15px] font-black tabular-nums shrink-0" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                  {(() => {
                    const wc = entry.workerCount ?? 1;
                    const daySalary = (entry as any).adminSalarySnapshot ?? adminSalary;
                    const dayOtRate = (entry as any).overtimeRateSnapshot ?? overtimeRate;
                    const slotsTotal = calcSlotsTotalIncome(entry.date, wc, daySalary, dayOtRate);
                    return (slotsTotal > 0 ? slotsTotal : calcDayIncome(daySalary, dayOtRate, entry.overtimeHours, entry.customHours) * wc).toLocaleString("vi-VN");
                  })()} đ
                </p>
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

// ─── CombineHistory component ─────────────────────────────────────────────────
function CombineHistory() {
  const { workerId, gardenOwnerId, selectedPrice } = useAppState();
  const { attendance, adminSalary, overtimeRate } = useLamCong();
  const { allRecords } = useLocalData();
  const { data: gardenOwners } = useGetGardenOwners();
  const { data: workers } = useGetWorkers();
  const t = useT();

  const [combineMode, setCombineMode] = useState(loadCombineMode);
  useEffect(() => {
    const h = () => setCombineMode(loadCombineMode());
    window.addEventListener("pephan:combine-changed", h);
    return () => window.removeEventListener("pephan:combine-changed", h);
  }, []);

  const workerName = (workers as any[])?.find((w: any) => w.id === workerId)?.name ?? t("not_selected");
  const gardenName = (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId)?.name ?? t("not_selected");

  type CombineEntry = {
    date: string;
    jobType: string;
    income: number;
    isNgay?: boolean;
    // lam_cong / harvest ngay
    salary?: number;
    workerCount?: number;
    overtimeHours?: number;
    customHours?: number;
    // harvest kg
    totalKg?: number;
    totalBags?: number;
    pricePerKg?: number;
    // khoan ho
    holeCount?: number;
    pricePerHole?: number;
    // khoan sao/hecta
    areaValue?: number;
    pricePerArea?: number;
  };

  const entries = useMemo<CombineEntry[]>(() => {
    const result: CombineEntry[] = [];

    for (const jt of combineMode.jobs) {
      if (jt === "lam_cong") {
        const attEntries = Object.entries(attendance)
          .filter(([, v]) => v.status === "worked" && (!v.jobType || v.jobType === "lam_cong"));
        for (const [date, v] of attEntries) {
          const wc = (v as any).workerCount ?? 1;
          const sal = (v as any).adminSalarySnapshot ?? adminSalary;
          const ot = (v as any).overtimeRateSnapshot ?? overtimeRate;
          const inc = calcSlotsTotalIncome(date, wc, sal, ot) || calcDayIncome(sal, ot, (v as any).overtimeHours ?? 0, (v as any).customHours) * wc;
          result.push({
            date, jobType: jt, income: inc,
            salary: sal, workerCount: wc,
            overtimeHours: (v as any).overtimeHours ?? 0,
            customHours: (v as any).customHours,
          });
        }
      } else {
        const recs = allRecords.filter(r =>
          r.workerId === workerId &&
          r.gardenOwnerId === gardenOwnerId &&
          ((r.jobType ?? "hai_ca_phe") === jt)
        );
        const recDates = new Set<string>();
        for (const r of recs) {
          recDates.add(r.date);
          const ct = getCalcTypeForJob(jt);
          let inc = 0;
          const entry: CombineEntry = { date: r.date, jobType: jt, income: 0 };
          if (ct === "ho" || ct === "bao" || ct === "san_luong_kg") {
            const extra = loadKhoanExtra(jt, r.workerId, r.gardenOwnerId, r.date, ct);
            inc = calcKhoanIncome(extra, ct, selectedPrice ?? null);
            entry.holeCount = extra.holeCount;
            entry.pricePerHole = extra.pricePerHole;
          } else if (ct === "sao_hecta") {
            const extra = loadKhoanExtra(jt, r.workerId, r.gardenOwnerId, r.date, ct);
            inc = calcKhoanIncome(extra, ct, selectedPrice ?? null);
            entry.areaValue = extra.areaValue;
            entry.pricePerArea = extra.pricePerArea;
          } else {
            const kg = r.totalKg ?? 0;
            const bags = getRecordTotalBags(r);
            const price = selectedPrice ?? 0;
            inc = price ? kg * price * 1000 : 0;
            entry.totalKg = kg;
            if (bags > 0) entry.totalBags = bags;
            entry.pricePerKg = price;
          }
          entry.income = inc;
          result.push(entry);
        }

        // For harvest job types (hai_ca_phe, hai_tieu), also include
        // "hái ngày" attendance entries that don't have a kg record on that date
        const isHarvest = jt === "hai_ca_phe" || jt === "hai_tieu";
        if (isHarvest) {
          const ngayEntries = Object.entries(attendance).filter(([date, v]) =>
            !recDates.has(date) && (v as any).jobType === jt
          );
          for (const [date, v] of ngayEntries) {
            const wc = (v as any).workerCount ?? 1;
            const sal = (v as any).adminSalarySnapshot ?? adminSalary;
            const ot = (v as any).overtimeRateSnapshot ?? overtimeRate;
            const inc = calcSlotsTotalIncome(date, wc, sal, ot) ||
              calcDayIncome(sal, ot, (v as any).overtimeHours ?? 0, (v as any).customHours) * wc;
            result.push({
              date,
              jobType: jt,
              isNgay: true,
              income: inc,
              salary: sal,
              workerCount: wc,
              overtimeHours: (v as any).overtimeHours ?? 0,
              customHours: (v as any).customHours,
            });
          }
        }
      }
    }

    return result.sort((a, b) => b.date.localeCompare(a.date));
  }, [combineMode.jobs, attendance, allRecords, workerId, gardenOwnerId, selectedPrice, adminSalary, overtimeRate]);

  if (entries.length === 0) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold px-1" style={{ color: CN.secondary }}>
          <PastelAvatar name={workerName} size={22} />
          <span>{workerName} · {gardenName}</span>
        </div>
        <div className="rounded-[30px] p-8 text-center" style={{ backgroundColor: CN.surface }}>
          <div className="w-14 h-14 rounded-full mx-auto mb-3 flex items-center justify-center" style={{ backgroundColor: CN.well }}>
            <IconLich className="w-7 h-7" style={{ color: CN.secondary }} />
          </div>
          <p className="font-semibold text-sm" style={{ color: CN.secondary }}>{t("no_data")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold px-1" style={{ color: CN.secondary }}>
        <PastelAvatar name={workerName} size={22} />
        <span>{workerName} · {gardenName}</span>
      </div>
      {entries.map((entry, idx) => {
        const dateObj = parseISO(entry.date);
        const badgeStyle = getJobTypeBadgeStyle(entry.jobType);
        const headerStyle = getJobTypeHeaderStyle(entry.jobType);
        const jobLabel = getJobShortLabel(entry.jobType, t);

        const isHarvestEntry = entry.jobType === "hai_ca_phe" || entry.jobType === "hai_tieu";
        const detailChips: string[] = [];
        if (entry.jobType === "lam_cong" || (isHarvestEntry && entry.isNgay)) {
          if (entry.salary) detailChips.push(`${entry.salary.toLocaleString("vi-VN")} đ/ngày`);
          if (entry.workerCount && entry.workerCount > 1) detailChips.push(`${entry.workerCount} ${t("worker_unit_person")}`);
          if (entry.customHours) detailChips.push(`${entry.customHours}h`);
          else if (entry.overtimeHours) detailChips.push(`+${entry.overtimeHours}h OT`);
        } else if (entry.holeCount !== undefined) {
          const ct = entry.jobType ? getCalcTypeForJob(entry.jobType) : undefined;
          const hoUnit = ct === "bao" ? "bao" : ct === "san_luong_kg" ? "kg sl" : "hố";
          detailChips.push(`${entry.holeCount} ${hoUnit}`);
          if (entry.pricePerHole) detailChips.push(`${entry.pricePerHole.toLocaleString("vi-VN")} đ/${hoUnit}`);
        } else if (entry.areaValue !== undefined) {
          detailChips.push(`${entry.areaValue} sào`);
          if (entry.pricePerArea) detailChips.push(`${entry.pricePerArea.toLocaleString("vi-VN")} đ/sào`);
        } else if (entry.totalKg !== undefined) {
          detailChips.push(`${entry.totalKg} kg`);
          if (entry.totalBags && entry.totalBags > 0) detailChips.push(`${entry.totalBags} ${t("bao_unit")}`);
          if (entry.pricePerKg) detailChips.push(`${entry.pricePerKg.toLocaleString("vi-VN")} đ/kg`);
        }

        const subBadge = isHarvestEntry
          ? (entry.isNgay
              ? <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full" style={{ backgroundColor: CN.well, color: CN.ink }}>{t("badge_hai_ngay")}</span>
              : <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full" style={{ backgroundColor: CN.well, color: CN.secondary }}>{t("badge_hai_khoan")}</span>)
          : null;

        return (
          <motion.div
            key={`${entry.jobType}-${entry.isNgay ? "ngay" : "khoan"}-${entry.date}`}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(idx * 0.03, 0.25) }}
            className="rounded-[26px] overflow-hidden"
            style={{ backgroundColor: CN.surface }}
          >
            <div className={cn("px-4 pt-4 pb-3 flex justify-between items-start gap-2", headerStyle)}>
              <div>
                <h3 className="font-extrabold capitalize text-[17px] leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                  {getDayName(dateObj, t)}
                </h3>
                <p className="text-xs font-semibold tabular-nums mt-0.5" style={{ color: CN.secondary }}>{format(dateObj, "dd/MM/yyyy")}</p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className={cn("flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full", badgeStyle)}>
                  {entry.jobType === "hai_ca_phe" && <IcoCaPheLogo className="w-3.5 h-3.5 shrink-0" />}
                  {entry.jobType === "hai_tieu" && <IcoTieuLogo className="w-3.5 h-3.5 shrink-0" />}
                  {jobLabel}
                </span>
                {subBadge}
                {entry.income > 0 && (
                  <p className="text-[15px] font-black tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                    {Math.round(entry.income).toLocaleString("vi-VN")} đ
                  </p>
                )}
              </div>
            </div>
            {detailChips.length > 0 && (
              <div className="px-4 pb-3.5 flex flex-wrap gap-1.5">
                {detailChips.map((chip, ci) => (
                  <span
                    key={ci}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full tabular-nums"
                    style={{ backgroundColor: CN.well, color: CN.text }}
                  >
                    {chip}
                  </span>
                ))}
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

function loadAdvancesTotal(ownerId: number | null, workerId: number | null): number {
  try {
    const key = `pephan_advances_${ownerId ?? 0}_${workerId ?? 0}`;
    const saved = localStorage.getItem(key);
    const items: { price: number }[] = saved ? JSON.parse(saved) : [];
    return items.reduce((s, i) => s + i.price, 0);
  } catch { return 0; }
}

function getJobTypeLabel(jobType: string | null, t: (k: any) => string): string {
  if (jobType === "hai_tieu") return t("job_hai_tieu");
  if (jobType === "hai_ca_phe") return t("job_hai_ca_phe");
  return "";
}

export default function HistoryPage() {
  const [, setLocation] = useLocation();
  const { workerId, gardenOwnerId, setSelectedDate, jobType, historyHighlight, setHistoryHighlight, selectedPrice } = useAppState();
  const queryClient = useQueryClient();
  const t = useT();
  const { preset } = useUITheme();
  const isCustomJob = jobType !== null && jobType !== "hai_ca_phe" && jobType !== "hai_tieu" && jobType !== "lam_cong";
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const { data: records, isLoading } = useGetRecords(
    { workerId: workerId ?? undefined, gardenOwnerId: gardenOwnerId ?? undefined, jobType: jobType ?? undefined },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { query: { enabled: !!workerId && jobType !== "lam_cong" } as any }
  );
  const { data: gardenOwners } = useGetGardenOwners();
  const { data: workers } = useGetWorkers();
  const deleteMutation = useDeleteRecord();
  const updateMutation = useUpdateRecord();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [draftColumns, setDraftColumns] = useState<number[][]>([]);
  const [draftColBags, setDraftColBags] = useState<number[]>([]);
  const [editingSecId, setEditingSecId] = useState<number | null>(null);
  const [draftSecColumns, setDraftSecColumns] = useState<number[][]>([]);
  const [secVersion, setSecVersion] = useState(0);
  const [combineMode, setCombineMode] = useState(loadCombineMode);
  useEffect(() => {
    const h = () => setCombineMode(loadCombineMode());
    window.addEventListener("pephan:combine-changed", h);
    return () => window.removeEventListener("pephan:combine-changed", h);
  }, []);

  const sortedRecords = records ? [...records].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()) : [];

  const isHarvestJob = jobType === "hai_ca_phe" || jobType === "hai_tieu";

  const totalAllKg = useMemo(() =>
    sortedRecords.reduce((s, r) => s + (r.totalKg ?? 0), 0),
    [sortedRecords]
  );

  const advancesTotal = useMemo(() =>
    loadAdvancesTotal(gardenOwnerId ?? null, workerId ?? null),
    [gardenOwnerId, workerId]
  );
  const { attendance, adminSalary, overtimeRate, periods } = useLamCong();
  const activeGardenName = (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId)?.name ?? null;

  type KhoanEntry   = { type: "khoan";    date: string; record: typeof sortedRecords[0]; secIncome: number };
  type NgayEntry    = { type: "ngay";     date: string; entry: DayRecord };
  type SecOnlyEntry = { type: "sec_only"; date: string; secJob: SecondaryJobData };

  const mergedEntries = useMemo<(KhoanEntry | NgayEntry | SecOnlyEntry)[]>(() => {
    const khoanDates = new Set(sortedRecords.map(r => r.date));
    const khoanItems: KhoanEntry[] = sortedRecords.map(r => {
      const secJob = (workerId && gardenOwnerId && jobType)
        ? getSecondaryJob(workerId, gardenOwnerId, r.date, jobType)
        : null;
      const secKg = secJob ? calcSecondaryTotal(secJob.columns) : 0;
      const secIncome = secJob && secJob.price !== null && secKg > 0
        ? secKg * (secJob.price ?? 0) * 1000 : 0;
      return { type: "khoan", date: r.date, record: r, secIncome };
    });

    // Standalone secondary-job days (secondary data exists but no main khoan record)
    const secOnlyItems: SecOnlyEntry[] = (workerId && gardenOwnerId && jobType)
      ? getAllSecondaryJobs(workerId, gardenOwnerId, jobType)
          .filter(({ date }) => !khoanDates.has(date))
          .map(({ date, data }) => ({ type: "sec_only" as const, date, secJob: data }))
      : [];

    if (!isHarvestJob) {
      return ([...khoanItems, ...secOnlyItems] as (KhoanEntry | SecOnlyEntry)[]).sort((a, b) => b.date.localeCompare(a.date));
    }
    const ngayItems: NgayEntry[] = Object.entries(attendance)
      .filter(([d, v]) => {
        if (khoanDates.has(d)) return false;
        // Only include records explicitly tagged with this harvest jobType
        return v.jobType === jobType || !v.jobType;
      })
      .map(([date, entry]) => ({ type: "ngay" as const, date, entry }));
    return ([...khoanItems, ...ngayItems, ...secOnlyItems] as (KhoanEntry | NgayEntry | SecOnlyEntry)[]).sort((a, b) => b.date.localeCompare(a.date));
  }, [isHarvestJob, sortedRecords, attendance, activeGardenName, jobType, workerId, gardenOwnerId, secVersion]);

  const [selectedPeriodId, setSelectedPeriodId] = useState<string | "current">("current");
  useEffect(() => {
    setSelectedPeriodId("current");
  }, [workerId, gardenOwnerId, jobType]);
  // Hái khoán opens the newest closed period automatically, matching the
  // date-by-date history flow. Once the user closes it, keep it closed.
  useEffect(() => {
    if (periods.length === 0) return;
    setSelectedPeriodId(current => current === "current" ? periods[periods.length - 1].id : current);
  }, [periods]);
  // The summary and daily list must use the same view: a selected closed
  // period shows only that period, while "current" shows only dates after the
  // latest closed period. Do not leave attendance dates unfiltered here, or
  // old-period data leaks into the current monthly summary.
  const visibleMergedEntries = useMemo(() => {
    if (periods.length === 0) return mergedEntries;
    const selected = selectedPeriodId === "current"
      ? null
      : periods.find(p => p.id === selectedPeriodId);
    const lastEnd = periods[periods.length - 1]?.endDate;
    return mergedEntries.filter(item => {
      if (selected) return periodContainsDate(selected, item.date);
      return !lastEnd || item.date.slice(0, 10) > lastEnd.slice(0, 10);
    });
  }, [mergedEntries, periods, selectedPeriodId]);
  useEffect(() => {
    if (!historyHighlight || isLoading) return;
    const run = setTimeout(() => {
      const el = rowRefs.current.get(historyHighlight);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("animate-glow-ring");
      const glow = setTimeout(() => {
        el.classList.remove("animate-glow-ring");
        setHistoryHighlight(null);
      }, 3700);
      return () => clearTimeout(glow);
    }, 80);
    return () => clearTimeout(run);
  }, [historyHighlight, isLoading, mergedEntries.length]);

  if (combineMode.enabled && combineMode.jobs.length > 0) {
    return (
      <>
        <div className="p-4 space-y-4 pb-28 md:p-6 md:max-w-2xl md:mx-auto">
          <h2 className="text-[28px] font-black tracking-tight leading-tight px-1" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
            {t("combine_section")}
          </h2>
          <CombineHistory />
        </div>
        <SwitchFAB />
        <GardenSwitchFAB />
      </>
    );
  }

  if (jobType === "lam_cong") {
    return (
      <>
        <div className="p-4 space-y-4 pb-28 md:p-6 md:max-w-2xl md:mx-auto">
          <h2 className="text-[28px] font-black tracking-tight leading-tight px-1" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
            {t("history_title_lc")}
          </h2>
          <LamCongHistory />
        </div>
        <SwitchFAB />
        <GardenSwitchFAB />
      </>
    );
  }

  if (!workerId) {
    return (
      <>
        <div className="p-4 pt-10 flex items-center justify-center min-h-[60vh]">
          <div className="w-full max-w-sm rounded-[30px] p-8 text-center" style={{ backgroundColor: CN.surface }}>
            <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ backgroundColor: CN.well }}>
              <IcoInbox className="w-8 h-8" style={{ color: CN.secondary }} />
            </div>
            <h2 className="text-xl font-black mb-2" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
              {isCustomJob ? t("no_worker_title_khoan") : t("no_worker_title")}
            </h2>
            <p className="text-sm" style={{ color: CN.secondary }}>
              {isCustomJob ? t("no_worker_body_khoan") : t("no_worker_body")}
            </p>
          </div>
        </div>
        <SwitchFAB />
        <GardenSwitchFAB />
      </>
    );
  }

  const startEdit = (record: { id: number; columns: number[][]; colBags?: number[] }) => {
    setEditingId(record.id);
    setDraftColumns(record.columns.map(col => [...col]));
    setDraftColBags(normalizeColBags(record.columns.length, record.colBags));
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraftColumns([]);
    setDraftColBags([]);
  };

  const handleUpdate = async (record: { id: number; workerId: number; gardenOwnerId: number; date: string; jobType?: string | null }) => {
    await updateMutation.mutateAsync({
      id: record.id,
      data: {
        workerId: record.workerId,
        gardenOwnerId: record.gardenOwnerId,
        date: record.date,
        columns: draftColumns,
        colBags: normalizeColBags(draftColumns.length, draftColBags),
        jobType: record.jobType ?? null,
      },
    });
    queryClient.invalidateQueries({ queryKey: getGetRecordsQueryKey() });
    setEditingId(null);
    setDraftColumns([]);
    setDraftColBags([]);
  };

  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [showPinVerify, setShowPinVerify] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reportText, setReportText] = useState("");
  const [copied, setCopied] = useState(false);
  const [reportMonthKey, setReportMonthKey] = useState(() => format(new Date(), "yyyy-MM"));

  const workerName = (workers as any[])?.find((w: any) => w.id === workerId)?.name ?? "—";
  const ownerName  = (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId)?.name ?? "—";

  const handleExport = () => {
    const [reportYear, reportMonth] = reportMonthKey.split("-").map(Number);
    const monthKey = reportMonthKey;
    const monthLabel = `${reportMonth}/${reportYear}`;
    const jobLabel = isCustomJob && jobType ? getCustomJobLabel(jobType) : (jobType === "hai_tieu" ? "Hái tiêu" : "Hái cà phê");
    const calcType = isCustomJob && jobType ? getCalcTypeForJob(jobType) : undefined;

    const monthItems = visibleMergedEntries.filter(e => e.date.startsWith(monthKey));
    let totalValue = 0, totalBagsExport = 0, totalIncome = 0, workedDays = 0;

    const sorted = [...monthItems].sort((a, b) => a.date.localeCompare(b.date));

    let teamCount = 1;
    if (calcType === "sao_hecta" && isCustomJob && jobType) {
      const firstKhoan = sorted.find(i => i.type === "khoan");
      if (firstKhoan) {
        const fx = loadKhoanExtra(jobType, firstKhoan.record.workerId, firstKhoan.record.gardenOwnerId, firstKhoan.record.date, calcType) as KhoanExtra;
        teamCount = fx.workerCount ?? 1;
      }
    }

    const lines: string[] = [
      `📋 BÁO CÁO THÁNG ${monthLabel}`,
      `👷 Công nhân: ${calcType === "sao_hecta" ? `Đội ${teamCount} người` : workerName}`,
      `🌿 ${isCustomJob ? "Chủ làm" : "Chủ vườn"}: ${ownerName}`,
      `💼 Công việc: ${jobLabel}`,
      "─────────────────",
    ];

    for (const item of sorted) {
      const dateObj = parseISO(item.date);
      const dateStr = format(dateObj, "dd/MM");

      if (item.type === "khoan") {
        const rec = item.record;
        const extra = isCustomJob && jobType ? loadKhoanExtra(jobType, rec.workerId, rec.gardenOwnerId, rec.date, calcType) : {};
        let valueStr = "";
        let dayIncome = 0;
        let extraLine: string | null = null;

        if (isCustomJob && (calcType === "ho" || calcType === "bao" || calcType === "san_luong_kg")) {
          const { holeCount = rec.totalKg ?? 0 } = extra;
          const hoUnit = calcType === "bao" ? "bao" : calcType === "san_luong_kg" ? "kg" : "hố";
          dayIncome = calcKhoanIncome(extra, calcType, selectedPrice);
          valueStr = `${holeCount} ${hoUnit}`;
          totalValue += holeCount;
        } else if (isCustomJob && calcType === "sao_hecta") {
          const { areaValue = rec.totalKg ?? 0, pricePerArea = 0, workerCount = 1 } = extra as KhoanExtra;
          const perPerson = calcKhoanIncome(extra, calcType, selectedPrice);
          const gross = perPerson * workerCount;
          dayIncome = gross;
          valueStr = `${areaValue} sào · ${pricePerArea > 0 ? pricePerArea : "?"}k/sào · ${workerCount} người`;
          totalValue += areaValue;
          if (gross > 0) {
            const grossStr = Math.round(gross / 1000).toLocaleString("vi-VN");
            const perStr = Math.round(perPerson / 1000).toLocaleString("vi-VN");
            extraLine = `   Tổng: ${grossStr}k đ · Mỗi người: ${perStr}k đ`;
          }
        } else {
          dayIncome = selectedPrice ? rec.totalKg * selectedPrice * 1000 : 0;
          const recBags = getRecordTotalBags(rec);
          valueStr = `${rec.totalKg} kg${recBags > 0 ? ` (${recBags} ${t("bao_unit")})` : ""}`;
          totalValue += rec.totalKg;
          totalBagsExport += recBags;
        }
        workedDays++;
        totalIncome += dayIncome + ((item as any).secIncome ?? 0);
        const incomeStr = dayIncome > 0 && !extraLine ? ` · ${Math.round(dayIncome / 1000).toLocaleString("vi-VN")}k đ` : "";
        lines.push(`✅ ${dateStr}: ${valueStr}${incomeStr}`);
        if (extraLine) lines.push(extraLine);
      } else if (item.type === "ngay") {
        const entry = item.entry;
        if (entry.status === "worked") {
          const wc = entry.workerCount ?? 1;
          const sal = entry.adminSalarySnapshot ?? adminSalary;
          const ot = entry.overtimeRateSnapshot ?? overtimeRate;
          const inc = calcSlotsTotalIncome(item.date, wc, sal, ot) || calcDayIncome(sal, ot, entry.overtimeHours, entry.customHours) * wc;
          workedDays++;
          totalIncome += inc;
          lines.push(`✅ ${dateStr}: ${Math.round(inc / 1000).toLocaleString("vi-VN")}k đ`);
        } else {
          lines.push(`❌ ${dateStr}: Nghỉ`);
        }
      }
    }

    if (calcType !== "sao_hecta") {
      lines.push("─────────────────");
      lines.push(`📅 Ngày làm: ${workedDays} ngày`);
      if (totalValue > 0) {
        const unit = calcType === "bao" ? "bao" : calcType === "san_luong_kg" ? "kg" : calcType === "ho" ? "hố" : "kg";
        lines.push(`📦 Tổng: ${totalValue % 1 === 0 ? totalValue : totalValue.toFixed(1)} ${unit}${totalBagsExport > 0 ? ` · ${totalBagsExport} ${t("bao_unit")}` : ""}`);
      }
      if (totalIncome > 0) lines.push(`💰 Thu nhập: ${Math.round(totalIncome / 1000).toLocaleString("vi-VN")}k đ`);
    }

    setReportText(lines.join("\n"));
    setShowReport(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = reportText;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDelete = (id: number) => {
    setPendingDeleteId(id);
    if (hasPin()) {
      setShowPinVerify(true);
    } else {
      doDelete(id);
    }
  };

  const doDelete = async (id: number) => {
    await deleteMutation.mutateAsync({ id });
    queryClient.invalidateQueries({ queryKey: getGetRecordsQueryKey() });
    setPendingDeleteId(null);
  };

  const updateDraftCell = (cIdx: number, rIdx: number, val: string) => {
    setDraftColumns(prev => {
      const next = prev.map(col => [...col]);
      next[cIdx][rIdx] = parseInt(val) || 0;
      return next;
    });
  };
  const updateDraftColBags = (cIdx: number, delta: number) => {
    setDraftColBags(prev => {
      const next = normalizeColBags(draftColumns.length, prev);
      next[cIdx] = Math.max(0, (next[cIdx] ?? 0) + delta);
      return next;
    });
  };

  const startEditSec = (recordId: number, secCols: number[][]) => {
    setEditingSecId(recordId);
    setDraftSecColumns(secCols.map(col => [...col]));
  };
  const cancelEditSec = () => { setEditingSecId(null); setDraftSecColumns([]); };
  const updateDraftSecCell = (cIdx: number, rIdx: number, val: string) => {
    setDraftSecColumns(prev => {
      const next = prev.map(col => [...col]);
      next[cIdx][rIdx] = parseInt(val) || 0;
      return next;
    });
  };
  const addSecColumn = () => {
    setDraftSecColumns(prev => [...prev, [0, 0, 0, 0, 0]]);
  };
  const saveSec = (record: any, secJob: SecondaryJobData) => {
    if (!workerId || !record.jobType) return;
    setSecondaryJob(workerId, record.gardenOwnerId, record.date, record.jobType, { ...secJob, columns: draftSecColumns });
    setEditingSecId(null);
    setDraftSecColumns([]);
    setSecVersion(v => v + 1);
  };

  return (
    <>
    <div className="p-4 space-y-4 pb-28 md:p-6 md:max-w-2xl md:mx-auto">
      <div className="flex items-start justify-between px-1 gap-3">
        <div>
          <h2 className="text-[28px] font-black tracking-tight leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
            {isCustomJob ? t("history_title_lc") : t("history_title_hai")}
          </h2>
          {visibleMergedEntries.length > 0 && (
            <button
              onClick={handleExport}
              className="flex items-center gap-1.5 mt-2 px-3.5 py-2 rounded-full text-xs font-extrabold active:scale-95 transition-transform"
              style={{ backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }}
            >
              <FileText className="w-3.5 h-3.5" />
              {t("export_report_btn")}
            </button>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5 shrink-0 pt-1">
          {isCustomJob && jobType ? (
            <span
              className="flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full"
              style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
            >
              <IconKhoan className="w-3.5 h-3.5 shrink-0" />
              {getCustomJobLabel(jobType)}
            </span>
          ) : isHarvestJob ? (
            <JobTypeBadge jobType={jobType} />
          ) : null}
          {(isHarvestJob || isCustomJob) && advancesTotal > 0 && (
            <span
              className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full tabular-nums"
              style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
            >
              {t("adv_total_label") || "Ứng"}: {Math.round(advancesTotal / 1000).toLocaleString("vi-VN")}k
            </span>
          )}
        </div>
      </div>

      {!isLoading && !(isCustomJob && jobType && getCalcTypeForJob(jobType) === "sao_hecta") && (
        <MonthlySummaryCard
          mode="harvest"
          mergedEntries={visibleMergedEntries as MergedEntry[]}
          adminSalary={adminSalary}
          overtimeRate={overtimeRate}
          selectedPrice={selectedPrice}
          showKg={isHarvestJob || isCustomJob}
          showOnlyKgAndIncome={isCustomJob}
          jobType={jobType}
          workerId={workerId}
          gardenOwnerId={gardenOwnerId}
          onTargetMonthChange={setReportMonthKey}
        />
      )}

      {periods.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-bold px-1" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>
            {t("period_history_section")}
          </p>
          {[...periods].reverse().map(period => {
            const periodEntries = mergedEntries.filter(entry => periodContainsDate(period, entry.date));
            const isOpen = selectedPeriodId === period.id;
            return (
              <div
                key={period.id}
                className="rounded-[26px] overflow-hidden"
                style={{ backgroundColor: CN.surface }}
              >
                <button
                  onClick={() => setSelectedPeriodId(isOpen ? "current" : period.id)}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left transition-opacity active:opacity-80"
                  style={{ backgroundColor: isOpen ? CN.ink : CN.surface, color: isOpen ? CN.surface : CN.ink }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: isOpen ? CN.accent : CN.secondary }}
                    />
                    <span className="font-extrabold text-sm truncate tabular-nums" style={{ fontFamily: CN.fontRounded }}>
                      {format(parseISO(period.startDate), "dd/MM/yyyy")} – {format(parseISO(period.endDate), "dd/MM/yyyy")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <ChevronDown className={cn("w-4 h-4 transition-transform", isOpen && "rotate-180")} />
                  </div>
                </button>
                {isOpen && (
                  <div className="px-2 pb-2 pt-1 space-y-1.5" style={{ backgroundColor: CN.surface }}>
                    {periodEntries.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-center" style={{ color: CN.tertiary }}>{t("no_data")}</p>
                    ) : (
                      periodEntries.map(item => (
                        <HarvestPeriodEntryPreview
                          key={`${item.type}-${item.date}-${item.type === "khoan" ? item.record.id : ""}`}
                          item={item}
                          isCustomJob={isCustomJob}
                          selectedPrice={selectedPrice}
                          gardenOwners={gardenOwners}
                          workers={workers}
                          t={t}
                        />
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {periods.length > 0 && selectedPeriodId === "current" && (
        <p className="text-xs font-bold px-1 pt-1" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>
          {t("this_period_label")}
        </p>
      )}

      {(periods.length === 0 || selectedPeriodId === "current") && (isLoading ? (
        <div className="flex justify-center p-10">
          <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: CN.well, borderTopColor: CN.ink }}></div>
        </div>
      ) : visibleMergedEntries.length === 0 ? (
        <div className="rounded-[30px] p-8 text-center" style={{ backgroundColor: CN.surface }}>
          <div className="w-14 h-14 rounded-full mx-auto mb-3 flex items-center justify-center" style={{ backgroundColor: CN.well }}>
            <IconLich className="w-7 h-7" style={{ color: CN.secondary }} />
          </div>
          <p className="font-semibold text-sm" style={{ color: CN.secondary }}>{t("no_data")}</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleMergedEntries.map((item, index) => {
            if (item.type === "sec_only") {
              const { date, secJob } = item;
              const dateObj = parseISO(date);
              const secTotal = calcSecondaryTotal(secJob.columns);
              const secIncome = secJob.price !== null && secTotal > 0 ? secTotal * (secJob.price ?? 0) * 1000 : null;
              return (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.03, 0.25) }}
                  key={`sec-only-${date}`}
                  ref={el => { if (el) rowRefs.current.set(`sec-only-${date}`, el); }}
                  className="rounded-[26px] overflow-hidden"
                  style={{ backgroundColor: CN.surface }}
                >
                  <div className="p-4 flex justify-between items-start gap-2">
                    <div>
                      <h3 className="font-extrabold capitalize text-[17px] leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                        {getDayName(dateObj, t)}
                      </h3>
                      <p className="text-xs font-semibold tabular-nums mt-0.5" style={{ color: CN.secondary }}>{format(dateObj, "dd/MM/yyyy")}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                        style={{ backgroundColor: CN.accentSoft, color: CN.accent }}
                      >
                        <Layers className="w-3 h-3" /> {secJob.name ? secJob.name : t("secondary_job_label")}
                      </span>
                      <div className="text-2xl font-black tabular-nums leading-none mt-0.5" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                        {secTotal} <span className="text-xs font-semibold" style={{ color: CN.secondary }}>kg</span>
                      </div>
                      {secIncome && (
                        <p className="text-xs font-bold tabular-nums" style={{ color: CN.secondary }}>
                          {secIncome.toLocaleString("vi-VN")} đ
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mx-3 mb-3 p-3 rounded-[20px] space-y-1.5" style={{ backgroundColor: CN.well }}>
                    {secJob.columns.map((col, ci) => (
                      <div key={ci} className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
                        <span className="text-[11px] font-bold w-4 shrink-0 text-center tabular-nums" style={{ color: CN.secondary }}>{ci + 1}</span>
                        {col.map((val, ri) => (
                          <div
                            key={ri}
                            className="w-9 h-7 shrink-0 flex items-center justify-center rounded-[10px] text-xs font-bold tabular-nums"
                            style={{ backgroundColor: CN.surface, color: CN.ink }}
                          >
                            {val || "-"}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </motion.div>
              );
            }

            if (item.type === "ngay") {
              const entry = item.entry;
              const isWorked = entry.status === "worked";
              const dateObj = parseISO(item.date);
              const wc = entry.workerCount ?? 1;
              const daySalary = entry.adminSalarySnapshot ?? adminSalary;
              const dayOtRate = entry.overtimeRateSnapshot ?? overtimeRate;
              const income = isWorked
                ? (calcSlotsTotalIncome(item.date, wc, daySalary, dayOtRate) ||
                    calcDayIncome(daySalary, dayOtRate, entry.overtimeHours, entry.customHours) * wc)
                : 0;
              return (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.03, 0.25) }}
                  key={`ngay-${item.date}`}
                  ref={el => { if (el) rowRefs.current.set(`ngay-${item.date}`, el); }}
                  className="rounded-[26px] overflow-hidden"
                  style={{ backgroundColor: CN.surface }}
                >
                  <div className="p-4 flex justify-between items-start gap-2">
                    <div>
                      <h3 className="font-extrabold capitalize text-[17px] leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                        {getDayName(dateObj, t)}
                      </h3>
                      <p className="text-xs font-semibold tabular-nums mt-0.5" style={{ color: CN.secondary }}>{format(dateObj, "dd/MM/yyyy")}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <span
                        className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                        style={{ backgroundColor: CN.well, color: CN.ink }}
                      >
                        <IconLich className="w-3 h-3" /> {isCustomJob ? t("badge_lam_ngay") : t("badge_hai_ngay")}
                      </span>
                      {isWorked ? (
                        <span
                          className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                          style={{ backgroundColor: CN.ink, color: CN.surface }}
                        >
                          <CheckCircle className="w-3 h-3" /> {t("status_worked")}
                        </span>
                      ) : (
                        <span
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                          style={{ backgroundColor: CN.accentSoft, color: CN.accent }}
                        >
                          {t("status_absent")}
                        </span>
                      )}
                    </div>
                  </div>
                  {isWorked && (
                    <div
                      className="mx-3 mb-3 px-3.5 py-3 rounded-[20px] flex items-center justify-between gap-2"
                      style={{ backgroundColor: CN.well }}
                    >
                      <div className="flex flex-col gap-1.5 min-w-0">
                        {entry.workerName && (
                          <p className="text-xs flex items-center gap-2 truncate" style={{ color: CN.secondary }}>
                            <PastelAvatar name={entry.workerName} size={20} />
                            <strong style={{ color: CN.ink }} className="truncate">{entry.workerName}</strong>
                          </p>
                        )}
                        {entry.gardenOwnerName && (
                          <p className="text-xs flex items-center gap-2 truncate" style={{ color: CN.secondary }}>
                            <PastelAvatar name={entry.gardenOwnerName} size={20} />
                            <strong style={{ color: CN.ink }} className="truncate">{entry.gardenOwnerName}</strong>
                          </p>
                        )}
                        {entry.overtimeHours > 0 && (
                          <p className="text-xs font-semibold flex items-center gap-1" style={{ color: CN.secondary }}>
                            <IconLichSu className="w-3 h-3" /> {entry.overtimeHours}{t("ot_hour_unit")} {t("overtime_btn")}
                          </p>
                        )}
                      </div>
                      <p className="text-[15px] font-black tabular-nums shrink-0" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                        {income.toLocaleString("vi-VN")} đ
                      </p>
                    </div>
                  )}
                </motion.div>
              );
            }

            const record = item.record;
            const dateObj = parseISO(record.date);
            const gardenName = (gardenOwners as any[])?.find((g: any) => g.id === record.gardenOwnerId)?.name || t("not_selected");
            const isEditing = editingId === record.id;
            const activeCols = isEditing ? draftColumns : record.columns;
            const activeColBags = isEditing
              ? normalizeColBags(draftColumns.length, draftColBags)
              : normalizeColBags(record.columns.length, (record as any).colBags);
            const draftTotalKg = isEditing
              ? draftColumns.reduce((s, col) => s + col.reduce((cs, v) => cs + (v || 0), 0), 0)
              : record.totalKg;
            const draftTotalBags = isEditing
              ? computeTotalBags(activeColBags)
              : getRecordTotalBags(record);

            return (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.03, 0.25) }}
                key={record.id}
                ref={el => { if (el) rowRefs.current.set(record.date, el); }}
                className="rounded-[28px] overflow-hidden"
                style={{
                  backgroundColor: CN.surface,
                  boxShadow: isEditing ? `0 0 0 2px ${CN.ink}` : "none",
                }}
              >
                <div className="px-4 pt-4 pb-2 flex justify-between items-start gap-2">
                  <div>
                    <h3 className="font-extrabold capitalize text-[18px] leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                      {getDayName(dateObj, t)}
                    </h3>
                    <p className="text-xs font-semibold tabular-nums mt-0.5" style={{ color: CN.secondary }}>{format(dateObj, "dd/MM/yyyy")}</p>
                  </div>
                  <div className="text-right flex flex-col items-end gap-1">
                    <span
                      className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                      style={{ backgroundColor: CN.well, color: CN.ink }}
                    >
                      <IconKhoan className="w-3 h-3 shrink-0" />
                      {isCustomJob ? t("badge_lam_khoan") : t("badge_hai_khoan")}
                    </span>
                    {isCustomJob && record.jobType && (() => {
                      const ct = getCalcTypeForJob(record.jobType!);
                      if (!ct) return null;
                      const labelKey = ct === "ho" ? "calc_type_label_ho"
                        : ct === "sao_hecta" ? "calc_type_label_sao"
                        : ct === "bao" ? "calc_type_label_bao"
                        : ct === "san_luong_kg" ? "calc_type_label_sl_kg"
                        : "calc_type_label_kg";
                      return (
                        <span
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                          style={{ backgroundColor: CN.well, color: CN.secondary }}
                        >
                          {t(labelKey)}
                        </span>
                      );
                    })()}
                    {(() => {
                      let ct: string | undefined = isCustomJob && record.jobType
                        ? (getCalcTypeForJob(record.jobType) ?? (record as any).calcType ?? undefined)
                        : ((record as any).calcType ?? undefined);
                      if (!ct && record.jobType) {
                        for (const ctTry of ["san_luong_kg", "bao", "ho", "sao_hecta"]) {
                          if (localStorage.getItem(`pephan_khoan_extra_${record.jobType}_${ctTry}_${record.workerId}_${record.gardenOwnerId}_${record.date}`)) {
                            ct = ctTry; break;
                          }
                        }
                      }
                      const extra = (isCustomJob || ct) && record.jobType ? loadKhoanExtra(record.jobType, record.workerId, record.gardenOwnerId, record.date, ct) : {};
                      const income = isCustomJob && ct ? calcKhoanIncome(extra, ct, selectedPrice) : (selectedPrice ? draftTotalKg * selectedPrice * 1000 : 0);
                      let valueDisplay: React.ReactNode;
                      if (ct === "ho" || ct === "bao" || ct === "san_luong_kg") {
                        const hc = (extra as any).holeCount ?? draftTotalKg;
                        const hoUnit = ct === "bao" ? t("bao_unit") : ct === "san_luong_kg" ? "kg" : t("ho_unit");
                        valueDisplay = <><span className="text-[26px] font-black tabular-nums leading-none" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{hc}</span> <span className="text-xs font-semibold" style={{ color: CN.secondary }}>{hoUnit}</span></>;
                      } else if (ct === "sao_hecta") {
                        const av = (extra as any).areaValue ?? draftTotalKg;
                        valueDisplay = <><span className="text-[26px] font-black tabular-nums leading-none" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{av}</span> <span className="text-xs font-semibold" style={{ color: CN.secondary }}>{t("sao_unit")}</span></>;
                      } else {
                        valueDisplay = (
                          <div className="flex flex-col items-end gap-1">
                            <div>
                              <span className="text-[26px] font-black tabular-nums leading-none" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{draftTotalKg}</span>{" "}
                              <span className="text-xs font-semibold" style={{ color: CN.secondary }}>kg</span>
                            </div>
                            {draftTotalBags > 0 && (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full tabular-nums"
                                style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
                              >
                                {draftTotalBags} {t("bao_unit")}
                              </span>
                            )}
                          </div>
                        );
                      }
                      const pph = (ct === "ho" || ct === "bao" || ct === "san_luong_kg") ? (extra as KhoanExtra).pricePerHole : undefined;
                      const hoWorkers = (ct === "ho" || ct === "bao" || ct === "san_luong_kg") ? ((extra as any).workerIds?.length || (extra as KhoanExtra).workerCount || 1) : 1;
                      const saoPrice = ct === "sao_hecta" ? (extra as KhoanExtra).pricePerArea : undefined;
                      const saoWorkers = ct === "sao_hecta" ? ((extra as KhoanExtra).workerCount ?? 1) : 1;
                      const saoTotal = saoPrice && saoPrice > 0 ? saoPrice * 1000 : 0;
                      return (
                        <>
                          <div className="mt-0.5">{valueDisplay}</div>
                          {(ct === "ho" || ct === "bao" || ct === "san_luong_kg") && pph !== undefined && pph > 0 && (
                            <div className="flex items-center justify-end gap-1 flex-wrap mt-0.5">
                              <span
                                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums"
                                style={{ backgroundColor: CN.well, color: CN.text }}
                              >
                                1 {ct === "bao" ? t("bao_unit") : ct === "san_luong_kg" ? "kg" : t("ho_unit")} = {pph % 1 === 0 ? pph : pph.toFixed(1)}k
                              </span>
                              {hoWorkers > 1 && (
                                <span
                                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1"
                                  style={{ backgroundColor: CN.well, color: CN.ink }}
                                >
                                  <Users className="w-3 h-3" /> {t("lam_chung_badge")} · {hoWorkers} {t("worker_unit_person")}
                                </span>
                              )}
                            </div>
                          )}
                          {ct === "sao_hecta" && saoPrice !== undefined && saoPrice > 0 && (
                            <p className="text-xs font-semibold tabular-nums" style={{ color: CN.secondary }}>
                              {saoPrice}k/{t("sao_unit")} · {saoWorkers} {t("n_workers_unit")}
                            </p>
                          )}
                          {ct === "sao_hecta" && saoTotal > 0 && saoWorkers > 1 && (
                            <p className="text-xs tabular-nums" style={{ color: CN.tertiary }}>
                              {t("tong_label")}: {Math.round(income * saoWorkers).toLocaleString("vi-VN")} đ
                            </p>
                          )}
                          {(ct === "ho" || ct === "bao" || ct === "san_luong_kg") && hoWorkers > 1 && income > 0 && (
                            <p className="text-xs tabular-nums" style={{ color: CN.tertiary }}>
                              {t("tong_label")}: {Math.round(income * hoWorkers).toLocaleString("vi-VN")} đ
                            </p>
                          )}
                          {income > 0 && (
                            <p className="text-[15px] font-black tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                              {((ct === "sao_hecta" && saoWorkers > 1) || ((ct === "ho" || ct === "bao" || ct === "san_luong_kg") && hoWorkers > 1)) ? `${t("per_person_label")}: ` : ""}{Math.round(income).toLocaleString("vi-VN")} đ
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                <div className="p-4 pt-2">
                  {(() => {
                    const workerName = (workers as any[])?.find((w: any) => w.id === record.workerId)?.name;
                    let ct: string | undefined = isCustomJob && record.jobType
                      ? (getCalcTypeForJob(record.jobType) ?? (record as any).calcType ?? undefined)
                      : ((record as any).calcType ?? undefined);
                    if (!ct && record.jobType) {
                      for (const ctTry of ["san_luong_kg", "bao", "ho", "sao_hecta"]) {
                        if (localStorage.getItem(`pephan_khoan_extra_${record.jobType}_${ctTry}_${record.workerId}_${record.gardenOwnerId}_${record.date}`)) {
                          ct = ctTry; break;
                        }
                      }
                    }
                    const extra = (isCustomJob || ct) && record.jobType ? loadKhoanExtra(record.jobType, record.workerId, record.gardenOwnerId, record.date, ct) : {};
                    const lamChung = (extra as KhoanExtra).lamChung;
                    const coWorkerNames: string[] = (() => {
                      if (!lamChung || !record.jobType) return [];
                      const session = loadHoSession(record.jobType, record.date, ct);
                      const ids = session.workerIds ?? [];
                      return ids
                        .filter(id => id !== record.workerId)
                        .map(id => (workers as any[])?.find((w: any) => w.id === id)?.name)
                        .filter(Boolean) as string[];
                    })();
                    return workerName ? (
                      <div className="text-sm mb-2 flex items-center gap-2 flex-wrap" style={{ color: CN.secondary }}>
                        <PastelAvatar name={workerName} size={24} />
                        <span>{ct === "sao_hecta" ? t("doi_lam_label") : t("worker_label_lc")} <strong style={{ color: CN.ink }}>{workerName}</strong></span>
                        {lamChung && (
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: CN.well, color: CN.ink }}
                          >
                            <Users className="w-3 h-3 shrink-0" /> {t("lam_chung_badge")}
                          </span>
                        )}
                        {coWorkerNames.map(name => (
                          <span
                            key={name}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                            style={{ backgroundColor: CN.well, color: CN.text }}
                          >
                            <User className="w-3 h-3 shrink-0" /> {name}
                          </span>
                        ))}
                      </div>
                    ) : null;
                  })()}
                  <div className="text-sm mb-3 flex items-center gap-2" style={{ color: CN.secondary }}>
                    <PastelAvatar name={gardenName} size={24} />
                    <span>
                      {isCustomJob && record.jobType && getCalcTypeForJob(record.jobType) !== "kg" ? `${t("lc_owner_fallback")}:` : t("garden_owner_label")}{" "}
                      <strong style={{ color: CN.ink }}>{gardenName}</strong>
                    </span>
                  </div>

                  {!(isCustomJob && record.jobType && (getCalcTypeForJob(record.jobType) === "sao_hecta" || getCalcTypeForJob(record.jobType) === "ho" || getCalcTypeForJob(record.jobType) === "bao" || getCalcTypeForJob(record.jobType) === "san_luong_kg")) && (
                  <div className="space-y-2.5 mb-4">
                    {activeCols.map((col: number[], cIdx: number) => {
                      const colBag = activeColBags[cIdx] ?? 0;
                      return (
                        <div
                          key={cIdx}
                          className="rounded-[20px] p-3"
                          style={{ backgroundColor: CN.well }}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <p className="font-extrabold text-xs" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>
                              {t("col_label")} {cIdx + 1}
                            </p>
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1.5 rounded-full px-1.5 py-0.5" style={{ backgroundColor: CN.surface }}>
                                <button
                                  type="button"
                                  onClick={() => updateDraftColBags(cIdx, -1)}
                                  disabled={colBag === 0}
                                  className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-35 active:scale-90 transition-transform"
                                  style={{ backgroundColor: CN.well, color: CN.ink }}
                                  aria-label={`-1 ${t("bao_unit")}`}
                                >
                                  <Minus className="w-3.5 h-3.5" strokeWidth={2.6} />
                                </button>
                                <span
                                  className="text-[11px] font-black tabular-nums px-1"
                                  style={{ color: colBag > 0 ? CN.accent : CN.secondary, fontFamily: CN.fontRounded }}
                                >
                                  {colBag} {t("bao_unit")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateDraftColBags(cIdx, 1)}
                                  className="w-6 h-6 rounded-full flex items-center justify-center active:scale-90 transition-transform"
                                  style={{ backgroundColor: CN.ink, color: CN.surface }}
                                  aria-label={`+1 ${t("bao_unit")}`}
                                >
                                  <Plus className="w-3.5 h-3.5" strokeWidth={2.6} />
                                </button>
                              </div>
                            ) : colBag > 0 ? (
                              <span
                                className="text-[10px] font-extrabold px-2 py-0.5 rounded-full tabular-nums"
                                style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
                              >
                                {colBag} {t("bao_unit")}
                              </span>
                            ) : null}
                          </div>
                          <div className="grid grid-cols-5 gap-1.5">
                            {col.map((val, rIdx) => (
                              isEditing ? (
                                <input
                                  key={`${cIdx}-${rIdx}`}
                                  type="number"
                                  inputMode="numeric"
                                  value={val || ""}
                                  onChange={e => updateDraftCell(cIdx, rIdx, e.target.value)}
                                  placeholder="0"
                                  className="aspect-square w-full flex items-center justify-center rounded-[12px] text-xs font-black text-center focus:outline-none p-0 tabular-nums"
                                  style={{
                                    backgroundColor: CN.surface,
                                    color: CN.ink,
                                    boxShadow: `0 0 0 2px ${CN.ink}`,
                                    fontFamily: CN.fontRounded,
                                  }}
                                />
                              ) : (
                                <div
                                  key={`${cIdx}-${rIdx}`}
                                  className="aspect-square flex items-center justify-center rounded-[12px] text-xs font-bold tabular-nums"
                                  style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
                                >
                                  {val || "-"}
                                </div>
                              )
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  )}

                  {/* Edit / Delete buttons — between main job and secondary job */}
                  <div className="flex justify-end items-center pb-1 gap-2">
                    {isEditing ? (
                      <>
                        <button
                          onClick={cancelEdit}
                          className="flex items-center gap-1.5 px-4 py-2.5 rounded-full font-bold text-sm active:scale-95 transition-transform"
                          style={{ backgroundColor: CN.well, color: CN.text, fontFamily: CN.fontRounded }}
                        >
                          <X className="w-4 h-4" /> {t("cancel_btn")}
                        </button>
                        <button
                          onClick={() => handleUpdate({ id: record.id, workerId: record.workerId, gardenOwnerId: record.gardenOwnerId, date: record.date, jobType: record.jobType })}
                          className="flex items-center gap-1.5 px-5 py-2.5 rounded-full font-extrabold text-sm active:scale-95 transition-transform"
                          style={{ backgroundColor: CN.accent, color: CN.surface, fontFamily: CN.fontRounded }}
                        >
                          <Check className="w-4 h-4" /> {t("update_btn")}
                        </button>
                      </>
                    ) : (() => {
                      const ct2 = isCustomJob && record.jobType ? getCalcTypeForJob(record.jobType) : undefined;
                      if (ct2 === "ho" || ct2 === "sao_hecta" || ct2 === "bao" || ct2 === "san_luong_kg") return null;
                      return (
                        <>
                          <button
                            onClick={() => startEdit(record)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-full font-bold text-sm active:scale-95 transition-transform"
                            style={{ backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                          >
                            <Edit2 className="w-3.5 h-3.5" /> {t("edit_btn")}
                          </button>
                          <button
                            onClick={() => handleDelete(record.id)}
                            disabled={(deleteMutation as any).isPending}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-full font-bold text-sm active:scale-95 transition-transform disabled:opacity-50"
                            style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
                          >
                            <Trash2 className="w-3.5 h-3.5" /> {t("delete_btn")}
                          </button>
                        </>
                      );
                    })()}
                  </div>

                  {/* Secondary job (Việc phụ) display + edit */}
                  {(() => {
                    // secVersion is read here so re-render fires when secondary job is saved
                    void secVersion;
                    const secJob = workerId && record.jobType ? getSecondaryJob(workerId, record.gardenOwnerId, record.date, record.jobType) : null;
                    if (!secJob) return null;
                    const isEditingSec = editingSecId === record.id;
                    const activeSecCols = isEditingSec ? draftSecColumns : secJob.columns;
                    const secTotal = calcSecondaryTotal(activeSecCols);
                    const secIncome = secJob.price !== null && secTotal > 0 ? secTotal * (secJob.price ?? 0) * 1000 : null;
                    return (
                      <div className="mt-3 p-3.5 rounded-[22px]" style={{ backgroundColor: CN.well }}>
                        <div className="flex items-center justify-between mb-2 gap-2">
                          <span className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                            <Layers className="w-3.5 h-3.5" style={{ color: CN.accent }} />
                            {secJob.name ? secJob.name : t("secondary_job_label")}
                          </span>
                          <div className="flex items-center gap-2">
                            {secIncome && (
                              <span className="text-xs font-semibold tabular-nums" style={{ color: CN.secondary }}>
                                {secIncome.toLocaleString("vi-VN")} đ
                              </span>
                            )}
                            <span className="text-sm font-black tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{secTotal} kg</span>
                            {!isEditingSec && !isEditing && (
                              <button
                                onClick={() => startEditSec(record.id, secJob.columns)}
                                className="w-7 h-7 rounded-full flex items-center justify-center active:scale-95 transition-transform"
                                style={{ backgroundColor: CN.surface, color: CN.ink }}
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="space-y-1.5 mt-1">
                          {activeSecCols.map((col, ci) => (
                            <div key={ci} className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
                              <span className="text-[11px] font-bold w-4 shrink-0 text-center tabular-nums" style={{ color: CN.secondary }}>{ci + 1}</span>
                              {col.map((val, ri) => (
                                isEditingSec ? (
                                  <input
                                    key={ri}
                                    type="number"
                                    inputMode="numeric"
                                    value={val || ""}
                                    data-sec-col={ci}
                                    data-sec-row={ri}
                                    onChange={e => updateDraftSecCell(ci, ri, e.target.value)}
                                    onKeyDown={e => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        const isLastRow = ri === col.length - 1;
                                        const isLastCol = ci === draftSecColumns.length - 1;
                                        if (isLastRow && isLastCol) {
                                          addSecColumn();
                                          setTimeout(() => {
                                            document.querySelector<HTMLInputElement>(`input[data-sec-col="${ci + 1}"][data-sec-row="0"]`)?.focus();
                                          }, 50);
                                        } else {
                                          const nextRow = ri + 1;
                                          const nextCol = ci + 1;
                                          const next = nextRow < col.length
                                            ? document.querySelector<HTMLInputElement>(`input[data-sec-col="${ci}"][data-sec-row="${nextRow}"]`)
                                            : document.querySelector<HTMLInputElement>(`input[data-sec-col="${nextCol}"][data-sec-row="0"]`);
                                          next?.focus();
                                        }
                                      }
                                    }}
                                    placeholder="0"
                                    className="w-10 h-9 shrink-0 text-center text-sm font-black rounded-[12px] focus:outline-none p-0 tabular-nums"
                                    style={{ backgroundColor: CN.surface, color: CN.ink, boxShadow: `0 0 0 2px ${CN.ink}`, fontFamily: CN.fontRounded }}
                                  />
                                ) : (
                                  <div
                                    key={ri}
                                    className="w-9 h-7 shrink-0 flex items-center justify-center rounded-[10px] text-xs font-bold tabular-nums"
                                    style={{ backgroundColor: CN.surface, color: CN.ink }}
                                  >
                                    {val || "-"}
                                  </div>
                                )
                              ))}
                            </div>
                          ))}
                        </div>
                        {isEditingSec && (
                          <div className="flex justify-end gap-2 mt-2.5 pt-2" style={{ borderTop: `1px solid ${CN.hairline}` }}>
                            <button
                              onClick={cancelEditSec}
                              className="flex items-center gap-1 px-3.5 py-1.5 rounded-full font-bold text-xs active:scale-95 transition-transform"
                              style={{ backgroundColor: CN.surface, color: CN.text, fontFamily: CN.fontRounded }}
                            >
                              <X className="w-3 h-3" /> {t("cancel_btn")}
                            </button>
                            <button
                              onClick={() => saveSec(record, secJob)}
                              className="flex items-center gap-1 px-4 py-1.5 rounded-full font-extrabold text-xs active:scale-95 transition-transform"
                              style={{ backgroundColor: CN.accent, color: CN.surface, fontFamily: CN.fontRounded }}
                            >
                              <Check className="w-3 h-3" /> {t("update_btn")}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                </div>
              </motion.div>
            );
          })}
        </div>
      ))}
    </div>
    <SwitchFAB />
    <GardenSwitchFAB />
    {showPinVerify && (
      <PinDialog
        flow="verify"
        onSuccess={() => {
          setShowPinVerify(false);
          if (pendingDeleteId !== null) doDelete(pendingDeleteId);
        }}
        onCancel={() => {
          setShowPinVerify(false);
          setPendingDeleteId(null);
        }}
      />
    )}

    {/* ── Report modal ── */}
    <AnimatePresence>
      {showReport && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/50 flex items-end"
          onClick={() => setShowReport(false)}
        >
          <motion.div
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="w-full rounded-t-[30px] p-5 max-h-[82vh] flex flex-col"
            style={{ backgroundColor: CN.surface, boxShadow: CN.dockShadow }}
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full mx-auto mb-4" style={{ backgroundColor: CN.well }} />
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full flex items-center justify-center" style={{ backgroundColor: CN.well, color: CN.ink }}>
                  <FileText className="w-4 h-4" />
                </div>
                <h3 className="font-black text-lg" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("export_report_btn")}</h3>
              </div>
              <button
                onClick={() => setShowReport(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center active:scale-95 transition-transform"
                style={{ backgroundColor: CN.well, color: CN.text }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto mb-4">
              <pre
                className="text-sm whitespace-pre-wrap font-mono rounded-[22px] p-4 leading-relaxed"
                style={{ backgroundColor: CN.well, color: CN.ink }}
              >
                {reportText}
              </pre>
            </div>

            <button
              onClick={handleCopy}
              className="w-full h-12 rounded-full font-extrabold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              style={{
                backgroundColor: copied ? CN.accent : CN.ink,
                color: CN.surface,
                fontFamily: CN.fontRounded,
              }}
            >
              <Copy className="w-4 h-4" />
              {copied ? t("copy_success") : "Sao chép"}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}
