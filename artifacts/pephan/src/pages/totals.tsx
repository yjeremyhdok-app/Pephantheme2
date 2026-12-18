import { useAppState } from "@/hooks/use-app-state";
import { JobTypeBadge } from "@/components/JobTypeBadge";
import { useGetRecords, useGetGardenOwners, useGetWorkers } from "@/lib/local-api-hooks";
import { useLocalData } from "@/hooks/use-local-data";
import { Calculator, ChevronDown, X, CheckCircle, ChevronRight, CheckSquare, Square, Layers, Pencil } from "lucide-react";
import { IconTinhTong, IconNguoi, IconLich, IconLichSu, IconKhoan, IconThemChu } from "@/components/icons";
import { IcoDollar, IcoPrint, IcoCart, IcoTrophy, IcoScale, IcoAlertCircle, IcoCaPheLogo, IcoTieuLogo } from "@/components/icons/AppIcons";
import { GuestGate } from "@/components/GuestGate";
import { motion, AnimatePresence } from "framer-motion";
import { useState, useMemo, useEffect } from "react";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { getDayName } from "@/lib/day-utils";
import { useLamCong, calcDayIncome, type DayRecord, type WorkPeriod } from "@/hooks/use-lam-cong";
import { dayDeductKeys, workerKeys } from "@/lib/storage-keys";
import { calcSlotsTotalIncome, getSlotBreakdown } from "@/lib/slots-utils";
import { useT } from "@/hooks/use-language";
import { useUITheme } from "@/hooks/use-ui-theme";
import { getSecondaryJob, calcSecondaryTotal } from "@/lib/secondary-job";
import { AnimatedCounter } from "@/components/ui/AnimatedCounter";
import { CN } from "@/theme/cornerNook";
import { PastelAvatar } from "@/components/corner-nook/CornerNookPrimitives";
import { getRecordTotalBags } from "@/lib/local-db";


const _KHOAN_JOBS_KEY = "pephan_custom_hai_khoans";
function _getCalcTypeForJob(key: string): string | undefined {
  try { return (JSON.parse(localStorage.getItem(_KHOAN_JOBS_KEY) || "[]") as { key: string; calcType?: string }[]).find(j => j.key === key)?.calcType; }
  catch { return undefined; }
}
// Returns a unique localStorage prefix for each ho-like calcType.
// ho  → "pephan_ho"   (original keys, backward compat)
// bao → "pephan_bao"
// san_luong_kg → "pephan_slkg"
// null/undefined → "pephan_ho" (legacy fallback)
function _hoLikePrefix(ct?: string | null): string {
  if (ct === "bao") return "pephan_bao";
  if (ct === "san_luong_kg") return "pephan_slkg";
  return "pephan_ho";
}
type _KhoanExtra = { holeCount?: number; pricePerHole?: number; areaValue?: number; pricePerArea?: number; workerCount?: number };
function _loadHoSession(jt: string, date: string, ct?: string | null): { workerIds?: number[] } {
  const k = `${_hoLikePrefix(ct)}_session_${jt}_${date}`;
  try { return JSON.parse(localStorage.getItem(k) || "{}"); }
  catch { return {}; }
}
function _loadKhoanExtra(jt: string, wid: number, gid: number, date: string, ct?: string | null): _KhoanExtra {
  try {
    if (ct) {
      const specific: _KhoanExtra = JSON.parse(localStorage.getItem(`pephan_khoan_extra_${jt}_${ct}_${wid}_${gid}_${date}`) || "{}");
      if (specific.holeCount !== undefined || specific.areaValue !== undefined) return specific;
      // Fallback: try prefix-specific session/count keys
      const session: { workerIds?: number[] } = JSON.parse(localStorage.getItem(`${_hoLikePrefix(ct)}_session_${jt}_${date}`) || "{}");
      const workerIds = (session.workerIds && session.workerIds.length > 0) ? session.workerIds : (wid ? [wid] : []);
      if (workerIds.length > 0) {
        const wk = [...workerIds].sort((a, b) => a - b).join('-');
        const hoData: _KhoanExtra = JSON.parse(localStorage.getItem(`${_hoLikePrefix(ct)}_count_${jt}_${wk}_${date}`) || "{}");
        if (hoData.holeCount !== undefined || hoData.pricePerHole !== undefined) {
          return { ...hoData, workerCount: hoData.workerCount ?? workerIds.length };
        }
      }
      return specific;
    }
    const old: _KhoanExtra = JSON.parse(localStorage.getItem(`pephan_khoan_extra_${jt}_${wid}_${gid}_${date}`) || "{}");
    if (old.holeCount !== undefined || old.areaValue !== undefined) return old;
    // Fallback: scan all ct-specific keys when ct is unknown (not "kg" type)
    for (const ctTry of ["san_luong_kg", "bao", "ho", "sao_hecta"]) {
      const specific: _KhoanExtra = JSON.parse(localStorage.getItem(`pephan_khoan_extra_${jt}_${ctTry}_${wid}_${gid}_${date}`) || "{}");
      if (specific.holeCount !== undefined || specific.areaValue !== undefined) return specific;
    }
    const session: { workerIds?: number[] } = JSON.parse(localStorage.getItem(`pephan_ho_session_${jt}_${date}`) || "{}");
    const workerIds = (session.workerIds && session.workerIds.length > 0) ? session.workerIds : (wid ? [wid] : []);
    if (workerIds.length > 0) {
      const key = [...workerIds].sort((a, b) => a - b).join('-');
      const hoData: _KhoanExtra = JSON.parse(localStorage.getItem(`pephan_ho_count_${jt}_${key}_${date}`) || "{}");
      if (hoData.holeCount !== undefined || hoData.pricePerHole !== undefined) {
        return { ...hoData, workerCount: hoData.workerCount ?? workerIds.length };
      }
    }
    return old;
  } catch { return {}; }
}
function _isHoLike(ct: string | undefined): boolean {
  return ct === "ho" || ct === "bao" || ct === "san_luong_kg";
}
function _calcKhoanIncome(extra: _KhoanExtra, calcType: string | undefined, fallbackPrice: number): number {
  if (_isHoLike(calcType)) {
    const { holeCount = 0, pricePerHole = 0 } = extra;
    const gross = holeCount * pricePerHole * 1000;
    const wc = extra.workerCount || 1;
    return gross / wc;
  }
  if (calcType === "sao_hecta") {
    const { pricePerArea = 0, workerCount = 1 } = extra;
    const p = pricePerArea > 0 ? pricePerArea : fallbackPrice;
    return p > 0 ? Math.round((p * 1000) / workerCount) : 0;
  }
  return 0;
}
function _getRecordDayIncome(r: any, calcType: string | undefined, fallbackPrice: number): number {
  if (_isHoLike(calcType) || calcType === "sao_hecta") {
    const extra = _loadKhoanExtra(r.jobType, r.workerId, r.gardenOwnerId, r.date, calcType);
    return _calcKhoanIncome(extra, calcType, fallbackPrice);
  }
  return (r.totalKg ?? 0) * fallbackPrice * 1000;
}
function _getHoLikeUnit(ct: string | null | undefined, t: (k: any) => string): string {
  if (ct === "bao") return t("bao_unit");
  if (ct === "san_luong_kg") return "kg";
  return t("ho_unit");
}

/**
 * Attendance is stored in one legacy collection for a worker/garden pair.
 * A missing jobType is legacy làm công data; it must never be treated as
 * harvest-day data because that would make the "Hái ngày" totals include
 * ordinary làm công days.
 */
function _attendanceBelongsToJob(record: Pick<DayRecord, "jobType">, jobType: string): boolean {
  return jobType === "lam_cong"
    ? !record.jobType || record.jobType === "lam_cong"
    : record.jobType === jobType;
}

function _loadAttendanceForJob(uid: string, wid: number, gid: number, jobType: string): Record<string, any> {
  const legacyKey = workerKeys.lcAttendance(uid, String(wid), String(gid));
  let legacy: Record<string, any> = {};
  try { legacy = JSON.parse(localStorage.getItem(legacyKey) || "{}"); } catch {}

  if (jobType === "lam_cong") return legacy;

  let separate: Record<string, any> = {};
  try {
    separate = JSON.parse(
      localStorage.getItem(workerKeys.haiNgayAttendance(uid, String(wid), String(gid), jobType)) || "{}",
    );
  } catch {}

  // Keep old tagged hái ngày entries visible while never importing untagged
  // legacy làm công entries into a harvest total.
  return {
    ...Object.fromEntries(Object.entries(legacy).filter(([, record]) => record.jobType === jobType)),
    ...separate,
  };
}

function StatsDialog({ onClose, workers, gardenOwners, price, t, jobType, ngayTotalIncome = 0, ngayDays = 0, ngayOvertimeTotal = 0, initialWorkerId, initialGardenOwnerId }: {
  onClose: () => void;
  workers: any[];
  gardenOwners: any[];
  price: number;
  t: (k: any) => string;
  jobType: string | null;
  ngayTotalIncome?: number;
  ngayDays?: number;
  ngayOvertimeTotal?: number;
  initialWorkerId?: number | null;
  initialGardenOwnerId?: number | null;
}) {
  const isCustomJob = jobType !== null && jobType !== "hai_ca_phe" && jobType !== "hai_tieu" && jobType !== "lam_cong";
  const { allRecords } = useLocalData();
  const { preset } = useUITheme();

  const [statsTab, setStatsTab] = useState<"khoan" | "ngay">(jobType === "lam_cong" ? "ngay" : "khoan");
  const [selWorkers, setSelWorkers] = useState<Set<number>>(() => initialWorkerId ? new Set([initialWorkerId]) : new Set());
  const [selOwners, setSelOwners] = useState<Set<number>>(() => initialGardenOwnerId ? new Set([initialGardenOwnerId]) : new Set());
  const [showDeductDialog, setShowDeductDialog] = useState(false);
  const [selectedDeductIds, setSelectedDeductIds] = useState<Set<string>>(new Set());

  const toggleWorker = (id: number) => setSelWorkers(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const toggleOwner  = (id: number) => setSelOwners(prev  => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const toggleAllWorkers = () => setSelWorkers(selWorkers.size === workers.length ? new Set() : new Set(workers.map((w: any) => w.id)));
  const toggleAllOwners  = () => setSelOwners(selOwners.size  === gardenOwners.length ? new Set() : new Set(gardenOwners.map((g: any) => g.id)));

  const normalizeJt = (jt?: string | null) => jt || "hai_ca_phe";
  const currentJt = normalizeJt(jobType);

  // Compute ngay (lam cong) stats dynamically for the selected workers,
  // so the display updates when you tap a different worker in the dialog.
  const computedNgayStats = useMemo(() => {
    const uid = (() => { try { return localStorage.getItem("pephan_current_uid") || "guest"; } catch { return "guest"; } })();
    let totalDays = 0;
    let totalIncome = 0;
    let totalOvertime = 0;
    for (const wid of selWorkers) {
      for (const gid of selOwners) {
        const salaryKey = workerKeys.adminSalary(uid, String(wid));
        const otRateKey = workerKeys.overtimeRate(uid, String(wid));
        const salary = parseInt(localStorage.getItem(salaryKey) || "200", 10);
        const otRate = parseInt(localStorage.getItem(otRateKey) || "30", 10);
        const statsJobType = jobType === "lam_cong" ? "lam_cong" : currentJt;
        const att = _loadAttendanceForJob(uid, wid, gid, statsJobType);
        const workedEntries = Object.entries(att).filter(([, v]: [string, any]) =>
          v.status === "worked" && _attendanceBelongsToJob(v, statsJobType)
        );
        for (const [date, entry] of workedEntries as [string, any][]) {
          const wc = entry.workerCount ?? 1;
          const daySalary = entry.adminSalarySnapshot ?? salary;
          const dayOtRate = entry.overtimeRateSnapshot ?? otRate;
          const slotsTotal = calcSlotsTotalIncome(date, wc, daySalary, dayOtRate);
          const inc = slotsTotal || calcDayIncome(daySalary, dayOtRate, entry.overtimeHours, entry.customHours) * wc;
          totalDays++;
          totalIncome += inc;
          if (!slotsTotal) {
            totalOvertime += (entry.overtimeHours ?? 0) * dayOtRate * 1000 * wc;
          }
        }
      }
    }
    return { totalDays, totalIncome, totalOvertime };
  }, [selWorkers, selOwners, jobType, currentJt]);

  const calcType = isCustomJob && jobType ? _getCalcTypeForJob(jobType) : undefined;

  // Synthesize ho-mode records for co-workers that have no real saved record (same logic as HaiKhoanTotals)
  const synthRecords = useMemo(() => {
    if ((!_isHoLike(calcType)) || !jobType) return [];
    const prefix = `${_hoLikePrefix(calcType)}_session_${jobType}_`;
    const synth: any[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const date = key.slice(prefix.length);
      try {
        const session: { workerIds?: number[]; gardenId?: number } = JSON.parse(localStorage.getItem(key) || "{}");
        if (!Array.isArray(session.workerIds) || !session.gardenId) continue;
        if (!selOwners.has(session.gardenId)) continue;
        for (const wid of selWorkers) {
          if (!session.workerIds.includes(wid)) continue;
          const hasReal = allRecords.some(r => r.workerId === wid && r.gardenOwnerId === session.gardenId && r.date === date && normalizeJt(r.jobType) === currentJt && (!isCustomJob || (r.calcType ?? null) === (calcType ?? null)));
          if (hasReal) continue;
          const groupKey = [...session.workerIds].sort((a, b) => a - b).join('-');
          const countKey = `${_hoLikePrefix(calcType)}_count_${jobType}_${groupKey}_${date}`;
          const hoData: _KhoanExtra = JSON.parse(localStorage.getItem(countKey) || "{}");
          const hc2 = hoData.holeCount ?? 0;
          if (hc2 === 0) continue;
          synth.push({ id: `synth_${wid}_${date}`, workerId: wid, gardenOwnerId: session.gardenId, date, jobType, columns: [[hc2]], totalKg: hc2 });
        }
      } catch { /* ignore */ }
    }
    return synth;
  }, [allRecords, selWorkers, selOwners, calcType, jobType, currentJt]);

  const effectiveRecords = useMemo(() => [...allRecords, ...synthRecords], [allRecords, synthRecords]);

  const totalKg = useMemo(() => {
    if (selWorkers.size === 0 || selOwners.size === 0) return 0;
    return effectiveRecords
      .filter(r => selWorkers.has(r.workerId) && selOwners.has(r.gardenOwnerId) && normalizeJt(r.jobType) === currentJt && (!isCustomJob || (r.calcType ?? null) === (calcType ?? null)))
      .reduce((sum, r) => sum + (r.totalKg ?? 0), 0);
  }, [effectiveRecords, selWorkers, selOwners, currentJt, isCustomJob, calcType]);

  const totalBags = useMemo(() => {
    if (selWorkers.size === 0 || selOwners.size === 0 || _isHoLike(calcType) || calcType === "sao_hecta") return 0;
    return effectiveRecords
      .filter(r => selWorkers.has(r.workerId) && selOwners.has(r.gardenOwnerId) && normalizeJt(r.jobType) === currentJt && (!isCustomJob || (r.calcType ?? null) === (calcType ?? null)))
      .reduce((sum, r) => sum + getRecordTotalBags(r), 0);
  }, [effectiveRecords, selWorkers, selOwners, currentJt, isCustomJob, calcType]);

  const totalIncome = useMemo(() => {
    if (selWorkers.size === 0 || selOwners.size === 0) return 0;
    if (_isHoLike(calcType) || calcType === "sao_hecta") {
      return effectiveRecords
        .filter(r => selWorkers.has(r.workerId) && selOwners.has(r.gardenOwnerId) && normalizeJt(r.jobType) === currentJt && (!isCustomJob || (r.calcType ?? null) === (calcType ?? null)))
        .reduce((sum: number, r: any) => sum + _getRecordDayIncome(r, calcType, price), 0);
    }
    return totalKg * price * 1000;
  }, [effectiveRecords, selWorkers, selOwners, currentJt, totalKg, price, calcType, isCustomJob]);
  const hasSelection = selWorkers.size > 0 && selOwners.size > 0;

  // Deduct logic — only when exactly 1 worker + 1 owner selected
  const singleWorkerId = selWorkers.size === 1 ? Array.from(selWorkers)[0] : null;
  const singleOwnerId  = selOwners.size  === 1 ? Array.from(selOwners)[0]  : null;
  const advanceItems   = (singleWorkerId && singleOwnerId)
    ? loadAdvancesItemsForPair(singleOwnerId, singleWorkerId)
    : [];
  const getAdvanceShare = (item: AdvanceItem) =>
    item.sharedWorkerIds && item.sharedWorkerIds.length > 1
      ? Math.round(item.price / item.sharedWorkerIds.length)
      : item.price;
  const advancesTotal = advanceItems
    .filter(i => selectedDeductIds.has(i.id))
    .reduce((s, i) => s + getAdvanceShare(i), 0);
  const netIncome = advancesTotal > 0 ? Math.max(0, totalIncome - advancesTotal) : totalIncome;
  const toggleDeductItem = (id: string) => setSelectedDeductIds(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const toggleAllDeduct  = () => setSelectedDeductIds(selectedDeductIds.size === advanceItems.length ? new Set() : new Set(advanceItems.map(i => i.id)));

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose} className="fixed inset-0 bg-black/40 z-40" />
      <motion.div
        initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-10 max-h-[85vh] flex flex-col"
      >
        <div className="flex justify-between items-center mb-3 shrink-0">
          <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
            <IconTinhTong className="w-5 h-5 text-emerald-500" />
            {t("stats_btn")}
          </h3>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100"><X className="w-5 h-5" /></button>
        </div>

        {/* Tabs — hide for custom piece-rate jobs and for làm công (always shows income-only view) */}
        {!isCustomJob && jobType !== "lam_cong" && (
          <div className="flex gap-2 mb-4 shrink-0">
            <button onClick={() => setStatsTab("khoan")}
              className={cn("flex-1 py-2 rounded-xl text-sm font-bold transition-colors",
                statsTab === "khoan" ? "text-white shadow-md" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              )}
              style={statsTab === "khoan" ? { background: preset.accentColor } : undefined}
            >{t("badge_hai_khoan")}</button>
            <button onClick={() => setStatsTab("ngay")}
              className={cn("flex-1 py-2 rounded-xl text-sm font-bold transition-colors",
                statsTab === "ngay" ? "bg-[var(--cn-ink)] text-[var(--cn-surface)]" : "bg-gray-100 text-gray-600 hover:bg-sky-50"
              )}
            >{t("badge_hai_ngay")}</button>
          </div>
        )}

        <div className="overflow-y-auto flex-1 space-y-4">
          {statsTab === "ngay" ? (
            <div className="space-y-3">
              {/* Worker selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold tracking-wide text-gray-500">{t(jobType === "lam_cong" ? "worker_label_lc" : "worker_label")}</p>
                  <button onClick={toggleAllWorkers} className="text-xs text-sky-600 font-semibold">
                    {selWorkers.size === workers.length ? t("stats_deselect") : t("stats_select_all")}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {workers.map((w: any) => (
                    <button key={w.id} onClick={() => toggleWorker(w.id)}
                      className={cn("px-3 py-1.5 rounded-xl text-sm font-semibold border transition-all",
                        selWorkers.has(w.id) ? "bg-[var(--cn-ink)] text-[var(--cn-surface)] border-[var(--cn-ink)]" : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                      )}
                    >{w.name}</button>
                  ))}
                </div>
              </div>
              {/* Owner selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold tracking-wide text-gray-500">{t(jobType === "lam_cong" ? "garden_label_lc" : "garden_label")}</p>
                  <button onClick={toggleAllOwners} className="text-xs text-sky-600 font-semibold">
                    {selOwners.size === gardenOwners.length ? t("stats_deselect") : t("stats_select_all")}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {gardenOwners.map((g: any) => (
                    <button key={g.id} onClick={() => toggleOwner(g.id)}
                      className={cn("px-3 py-1.5 rounded-xl text-sm font-semibold border transition-all",
                        selOwners.has(g.id) ? "bg-[var(--cn-ink)] text-[var(--cn-surface)] border-[var(--cn-ink)]" : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                      )}
                    >{g.name}</button>
                  ))}
                </div>
              </div>
              {/* Results */}
              {!hasSelection ? (
                <div className="py-8 text-center text-gray-400">
                  <IconTinhTong className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{t("stats_no_data")}</p>
                </div>
              ) : computedNgayStats.totalDays === 0 ? (
                <div className="py-8 text-center text-gray-400">
                  <IconTinhTong className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{t("reconcile_no_data")}</p>
                </div>
              ) : (
                <div className="bg-[var(--cn-well)] rounded-[22px] p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-sky-700 font-semibold">{t(jobType === "lam_cong" ? "badge_lam_ngay" : "badge_hai_ngay")}</span>
                    <span className="text-sm font-bold text-sky-700">{computedNgayStats.totalDays} {t("days_unit")}</span>
                  </div>
                  <div className="h-px bg-sky-100" />
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-500">{t("stats_total_income")}</span>
                    <span className="text-xl font-bold text-sky-700">{computedNgayStats.totalIncome.toLocaleString("vi-VN")} đ</span>
                  </div>
                  {computedNgayStats.totalOvertime > 0 && (
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-amber-600">{t("overtime_total_label") || "Tổng tăng ca"}</span>
                      <span className="font-semibold text-amber-600">+{computedNgayStats.totalOvertime.toLocaleString("vi-VN")} đ</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-1 border-t border-sky-100">
                    <span className="text-sm font-bold text-sky-800">{t("total_income_label") || "Thu nhập hái ngày"}</span>
                    <span className="text-lg font-bold text-sky-700">{computedNgayStats.totalIncome.toLocaleString("vi-VN")} đ</span>
                  </div>
                </div>
              )}
            </div>
          ) : (
          <>
          {/* Worker selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold tracking-wide text-gray-500">{calcType === "sao_hecta" ? t("doi_lam_label") : t(isCustomJob ? "worker_label_khoan" : "worker_label")}</p>
              <button onClick={toggleAllWorkers} className="text-xs text-emerald-600 font-semibold">
                {selWorkers.size === workers.length ? t("stats_deselect") : t("stats_select_all")}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {workers.map((w: any) => (
                <button key={w.id} onClick={() => toggleWorker(w.id)}
                  className={cn("px-3 py-1.5 rounded-xl text-sm font-semibold border transition-all",
                    selWorkers.has(w.id) ? "text-white" : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                  )}
                  style={selWorkers.has(w.id) ? { background: preset.accentColor, borderColor: preset.accentColor } : undefined}
                >{w.name}</button>
              ))}
            </div>
          </div>

          {/* Owner selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold tracking-wide text-gray-500">{t("garden_label")}</p>
              <button onClick={toggleAllOwners} className="text-xs text-emerald-600 font-semibold">
                {selOwners.size === gardenOwners.length ? t("stats_deselect") : t("stats_select_all")}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {gardenOwners.map((g: any) => (
                <button key={g.id} onClick={() => toggleOwner(g.id)}
                  className={cn("px-3 py-1.5 rounded-xl text-sm font-semibold border transition-all",
                    selOwners.has(g.id) ? "bg-[var(--cn-ink)] text-[var(--cn-surface)] border-[var(--cn-ink)]" : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                  )}
                >{g.name}</button>
              ))}
            </div>
          </div>

          {/* Results */}
          <div className={cn("rounded-2xl p-4 transition-colors", hasSelection ? "bg-[var(--cn-well)]" : "bg-gray-50")}>
            {!hasSelection ? (
              <p className="text-sm text-gray-400 text-center">{t("stats_no_data")}</p>
            ) : (
              <>
                <div className="flex gap-4">
                  <div className="flex-1 text-center">
                    <p className="text-xs text-emerald-600 font-semibold mb-1">{t("stats_total_kg")}</p>
                    <p className="text-2xl font-bold text-emerald-700"><AnimatedCounter value={totalKg} suffix={` ${_isHoLike(calcType) ? _getHoLikeUnit(calcType, t) : calcType === "sao_hecta" ? t("sao_unit") : "kg"}`} /></p>
                    {totalBags > 0 && (
                      <p className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-full mt-1 tabular-nums" style={{ backgroundColor: CN.accentSoft, color: CN.accent }}>
                        {totalBags.toLocaleString("vi-VN")} {t("bao_unit")}
                      </p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">{selWorkers.size} {t("stat_worker_unit")} × {selOwners.size} {t("stat_garden_unit")}</p>
                  </div>
                  {(price > 0 || _isHoLike(calcType) || calcType === "sao_hecta") && (
                    <div className="flex-1 text-center border-l border-emerald-200">
                      <p className="text-xs text-amber-600 font-semibold mb-1">{t("stats_total_income")}</p>
                      <p className="text-2xl font-bold text-amber-600">
                        <AnimatedCounter value={advancesTotal > 0 ? netIncome : totalIncome} suffix=" đ" />
                      </p>
                      {advancesTotal > 0 && (
                        <p className="text-xs text-rose-500 font-semibold mt-0.5">-{(advancesTotal / 1000).toLocaleString("vi-VN")}k {t("deducted_label")}</p>
                      )}
                      {!_isHoLike(calcType) && calcType !== "sao_hecta" && (
                        <p className="text-xs text-gray-400 mt-1">{price} {t("price_unit")}</p>
                      )}
                    </div>
                  )}
                </div>
                {/* Deduct button — only for single worker+owner pair */}
                {singleWorkerId && singleOwnerId && price > 0 && (
                  <button
                    onClick={() => setShowDeductDialog(true)}
                    className="mt-3 w-full flex items-center justify-between px-4 py-2.5 bg-white border border-rose-200 rounded-2xl hover:bg-rose-50 transition-colors"
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-rose-600">
                      <IcoCart className="w-4 h-4" />
                      {t("deduct_btn")}
                    </span>
                    {advancesTotal > 0
                      ? <span className="text-xs text-rose-500 font-semibold">-{(advancesTotal / 1000).toLocaleString("vi-VN")}k</span>
                      : advanceItems.length > 0
                        ? <span className="text-xs font-bold text-rose-500 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">{advanceItems.length} {t("adv_count_found")}</span>
                        : <span className="text-xs text-gray-400 italic">{t("no_advances")}</span>
                    }
                  </button>
                )}
              </>
            )}
          </div>
          </>
          )}
        </div>
      </motion.div>

      {/* Deduct dialog */}
      <AnimatePresence>
        {showDeductDialog && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowDeductDialog(false)} className="fixed inset-0 bg-black/40 z-[60]" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-[70] p-5 pb-8"
            >
              <div className="flex justify-between items-center mb-1">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <CheckSquare className="w-5 h-5 text-rose-500" />
                  {t("pick_deduct_title")}
                </h3>
                <button onClick={() => setShowDeductDialog(false)} className="p-2 rounded-full hover:bg-gray-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-gray-400 mb-4">{t("pick_deduct_hint")}</p>
              {advanceItems.length === 0 ? (
                <div className="py-8 text-center text-gray-400">
                  <IcoCart className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{t("no_advance_items")}</p>
                </div>
              ) : (
                <>
                  <button onClick={toggleAllDeduct}
                    className="w-full flex items-center gap-2 px-3 py-2 mb-3 bg-gray-50 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    {selectedDeductIds.size === advanceItems.length
                      ? <CheckSquare className="w-4 h-4 text-rose-500" />
                      : <Square className="w-4 h-4 text-gray-400" />}
                    {selectedDeductIds.size === advanceItems.length ? t("deselect_all") : t("select_all")}
                  </button>
                  <div className="space-y-2 max-h-52 overflow-y-auto">
                    {advanceItems.map(item => {
                      const checked = selectedDeductIds.has(item.id);
                      const shareCount = item.sharedWorkerIds?.length ?? 1;
                      const shareAmt = shareCount > 1 ? Math.round(item.price / shareCount) : item.price;
                      return (
                        <button key={item.id} onClick={() => toggleDeductItem(item.id)}
                          className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-all text-left",
                            checked ? "bg-rose-50 border-rose-200" : "bg-white border-gray-100 hover:bg-gray-50"
                          )}
                        >
                          {checked ? <CheckSquare className="w-5 h-5 text-rose-500 shrink-0" /> : <Square className="w-5 h-5 text-gray-300 shrink-0" />}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-semibold text-gray-800 text-sm truncate">{item.name}{item.quantity > 1 ? ` ×${item.quantity}` : ""}</p>
                              {shareCount > 1 && <span className="text-[10px] bg-purple-100 text-purple-600 font-bold px-1.5 py-0.5 rounded-full shrink-0">÷{shareCount}</span>}
                            </div>
                            <p className="text-xs text-gray-400">{item.date}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className={cn("font-bold whitespace-nowrap text-sm", checked ? "text-rose-600" : "text-gray-700")}>
                              {(shareAmt / 1000).toLocaleString("vi-VN")}k
                            </p>
                            {shareCount > 1 && <p className="text-[10px] text-gray-400 line-through">{(item.price / 1000).toLocaleString("vi-VN")}k</p>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-4 bg-[var(--cn-accent-soft)] rounded-[22px] px-4 py-3 flex items-center justify-between">
                    <span className="font-semibold text-rose-700 text-sm">{t("total_deduct")} ({selectedDeductIds.size} {t("advances_count")})</span>
                    <span className="font-bold text-rose-600 text-lg">{advancesTotal.toLocaleString("vi-VN")} đ</span>
                  </div>
                </>
              )}
              <button onClick={() => setShowDeductDialog(false)}
                className="w-full mt-3 h-12 bg-[var(--cn-accent)] hover:opacity-90 text-[var(--cn-surface)] rounded-full font-bold transition-all"
              >{t("confirm_deduct")}</button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

type AdvanceItem = { id: string; name: string; quantity: number; price: number; date: string; sharedWorkerIds?: number[]; };

function loadAdvancesItemsForPair(ownerId: number | null, workerId: number | null): AdvanceItem[] {
  try {
    const key = `pephan_advances_${ownerId ?? 0}_${workerId ?? 0}`;
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : [];
  } catch { return []; }
}


function LamCongTotals() {
  const { attendance, adminSalary, overtimeRate, periods } = useLamCong();
  const [selectedPeriodId, setSelectedPeriodId] = useState<string | "current">("current");
  const { gardenOwnerId, workerId, setWorkerId, setGardenOwnerId, jobType } = useAppState();
  const { data: gardenOwners, isFetched: gardensFetched } = useGetGardenOwners();
  const { data: workers, isFetched: workersFetched } = useGetWorkers();
  const t = useT();
  const { preset } = useUITheme();
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [expandedSlotDate, setExpandedSlotDate] = useState<string | null>(null);
  const [showDeductDialog, setShowDeductDialog] = useState(false);
  const [selectedDeductIds, setSelectedDeductIds] = useState<Set<string>>(new Set());
  const [showPrintDialog, setShowPrintDialog] = useState(false);

  const [printWorkerId, setPrintWorkerId] = useState<number | null>(workerId);
  const [printOwnerId, setPrintOwnerId] = useState<number | null>(gardenOwnerId);
  const [showWorkerPicker, setShowWorkerPicker] = useState(false);
  const [showOwnerPicker, setShowOwnerPicker] = useState(false);
  const [showPageWorkerPicker, setShowPageWorkerPicker] = useState(false);
  const [showPageOwnerPicker, setShowPageOwnerPicker] = useState(false);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);

  // ── New feature states ───────────────────────────────────
  const [showStatsDialog_lc, setShowStatsDialog_lc] = useState(false);
  const [showRankingDialog_lc, setShowRankingDialog_lc] = useState(false);
  const [showDayDeductDialog_lc, setShowDayDeductDialog_lc] = useState(false);
  const [showHistoryDialog_lc, setShowHistoryDialog_lc] = useState(false);
  const [deductedDayKeys_lc, setDeductedDayKeys_lc] = useState<Set<string>>(new Set());
  const [customDayAmounts_lc, setCustomDayAmounts_lc] = useState<Record<string, string>>({});
  const [customAmountDialogKey_lc, setCustomAmountDialogKey_lc] = useState<string | null>(null);
  const [tempCustomAmount_lc, setTempCustomAmount_lc] = useState("");

  // Sync print pair with global state changes and reset deductions
  useEffect(() => { setPrintWorkerId(workerId); }, [workerId]);
  useEffect(() => { setPrintOwnerId(gardenOwnerId); setSelectedDeductIds(new Set()); }, [gardenOwnerId]);

  // ── Persist day-deduct state in localStorage per worker+owner pair ──
  // Reload whenever the selected worker/owner changes (tab switch restores saved values)
  useEffect(() => {
    const keysKey = `pephan_day_deduct_keys_w${workerId ?? 0}_g${gardenOwnerId ?? 0}`;
    const amtsKey = `pephan_day_deduct_amounts_w${workerId ?? 0}_g${gardenOwnerId ?? 0}`;
    try {
      setDeductedDayKeys_lc(new Set(JSON.parse(localStorage.getItem(keysKey) || "[]")));
      setCustomDayAmounts_lc(JSON.parse(localStorage.getItem(amtsKey) || "{}"));
    } catch {
      setDeductedDayKeys_lc(new Set());
      setCustomDayAmounts_lc({});
    }
  }, [workerId, gardenOwnerId]);

  // Save deducted day keys to localStorage whenever they change
  useEffect(() => {
    const keysKey = `pephan_day_deduct_keys_w${workerId ?? 0}_g${gardenOwnerId ?? 0}`;
    try { localStorage.setItem(keysKey, JSON.stringify([...deductedDayKeys_lc])); } catch {}
  }, [deductedDayKeys_lc, workerId, gardenOwnerId]);

  // Save custom deduct amounts to localStorage whenever they change
  useEffect(() => {
    const amtsKey = `pephan_day_deduct_amounts_w${workerId ?? 0}_g${gardenOwnerId ?? 0}`;
    try { localStorage.setItem(amtsKey, JSON.stringify(customDayAmounts_lc)); } catch {}
  }, [customDayAmounts_lc, workerId, gardenOwnerId]);

  const showValidation = (msg: string) => {
    setValidationMsg(msg);
    setTimeout(() => setValidationMsg(null), 2500);
  };

  const getWorkerName = (id: number | null) =>
    (workers as any[])?.find((w: any) => w.id === id)?.name || (id ? `${t("lc_worker_fallback")} #${id}` : t("not_selected"));
  const getOwnerName = (id: number | null) =>
    (gardenOwners as any[])?.find((g: any) => g.id === id)?.name || (id ? `${t("lc_owner_fallback")} #${id}` : t("not_selected"));

  const advanceItems = loadAdvancesItemsForPair(printOwnerId, printWorkerId);
  const getItemShare = (item: AdvanceItem) =>
    item.sharedWorkerIds && item.sharedWorkerIds.length > 1
      ? Math.round(item.price / item.sharedWorkerIds.length)
      : item.price;
  const advancesTotal = advanceItems
    .filter(i => selectedDeductIds.has(i.id))
    .reduce((s, i) => s + getItemShare(i), 0);

  const toggleDeductItem = (id: string) =>
    setSelectedDeductIds(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const toggleAllDeduct = () =>
    setSelectedDeductIds(selectedDeductIds.size === advanceItems.length ? new Set() : new Set(advanceItems.map(i => i.id)));

  const entries = useMemo(() => {
    return Object.entries(attendance)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, rec]) => ({ date, ...rec }));
  }, [attendance]);

  // The shared attendance store also contains explicitly tagged hái ngày
  // entries. Keep them out of the làm công page and its period totals.
  const lamCongEntries = useMemo(
    () => entries.filter(e => _attendanceBelongsToJob(e, "lam_cong")),
    [entries],
  );

  // Filter entries to the selected period (or all entries if "current")
  const activeEntries = useMemo(() => {
    if (!periods || periods.length === 0 || selectedPeriodId === "current") {
      // Current = entries after the last closed period (or all if no periods)
      const maxEnd = periods && periods.length > 0 ? periods[periods.length - 1].endDate : null;
      return maxEnd ? lamCongEntries.filter(e => e.date > maxEnd) : lamCongEntries;
    }
    const period = periods.find((p: WorkPeriod) => p.id === selectedPeriodId);
    if (!period) return lamCongEntries;
    return lamCongEntries.filter(e => e.date >= period.startDate && e.date <= period.endDate);
  }, [lamCongEntries, periods, selectedPeriodId]);

  const workedEntries = activeEntries.filter(e => e.status === "worked");
  const absentCount = activeEntries.filter(e => e.status === "absent").length;
  const totalOtHours = workedEntries.reduce((s, e) => s + e.overtimeHours, 0);
  const grossIncome = workedEntries.reduce((s, e) => {
    const wc = e.workerCount ?? 1;
    const daySalary = (e as any).adminSalarySnapshot ?? adminSalary;
    const dayOtRate = (e as any).overtimeRateSnapshot ?? overtimeRate;
    const slotsTotal = calcSlotsTotalIncome(e.date, wc, daySalary, dayOtRate);
    return s + (slotsTotal > 0 ? slotsTotal : calcDayIncome(daySalary, dayOtRate, e.overtimeHours, e.customHours) * wc);
  }, 0);
  // Day deduct total for LamCong
  const dayDeductTotal_lc = useMemo(() => {
    return workedEntries.reduce((sum, e) => {
      const key = e.date;
      if (!deductedDayKeys_lc.has(key)) return sum;
      const wc = e.workerCount ?? 1;
      const daySalary = (e as any).adminSalarySnapshot ?? adminSalary;
      const dayOtRate = (e as any).overtimeRateSnapshot ?? overtimeRate;
      const slotsTotal = calcSlotsTotalIncome(e.date, wc, daySalary, dayOtRate);
      const fullIncome = slotsTotal > 0 ? slotsTotal : calcDayIncome(daySalary, dayOtRate, e.overtimeHours, e.customHours) * wc;
      const customK = customDayAmounts_lc[key];
      const customVnd = customK && customK.trim() !== "" && !isNaN(parseFloat(customK)) && parseFloat(customK) > 0
        ? Math.min(parseFloat(customK) * 1000, fullIncome) : null;
      return sum + (customVnd !== null ? customVnd : fullIncome);
    }, 0);
  }, [deductedDayKeys_lc, workedEntries, adminSalary, overtimeRate, customDayAmounts_lc]);

  const deductedDayItems_lc = useMemo(() => {
    return workedEntries
      .filter(e => deductedDayKeys_lc.has(e.date))
      .map(e => {
        const key = e.date;
        const wc = e.workerCount ?? 1;
        const daySalary = (e as any).adminSalarySnapshot ?? adminSalary;
        const dayOtRate = (e as any).overtimeRateSnapshot ?? overtimeRate;
        const slotsTotal = calcSlotsTotalIncome(e.date, wc, daySalary, dayOtRate);
        const fullIncome = slotsTotal > 0 ? slotsTotal : calcDayIncome(daySalary, dayOtRate, e.overtimeHours, e.customHours) * wc;
        const customK = customDayAmounts_lc[key];
        const customVnd = customK && customK.trim() !== "" && !isNaN(parseFloat(customK)) && parseFloat(customK) > 0
          ? Math.min(parseFloat(customK) * 1000, fullIncome) : null;
        const income = customVnd !== null ? customVnd : fullIncome;
        return { key, label: format(parseISO(key), "dd/MM/yyyy"), income, originalIncome: fullIncome };
      });
  }, [deductedDayKeys_lc, workedEntries, adminSalary, overtimeRate, customDayAmounts_lc]);

  const netIncome = (() => {
    let net = grossIncome;
    if (advancesTotal > 0) net = Math.max(0, net - advancesTotal);
    if (dayDeductTotal_lc > 0) net = Math.max(0, net - dayDeductTotal_lc);
    return net;
  })();

  // Ranking data for LamCong
  const rankingData_lc = useMemo(() => {
    if (!showRankingDialog_lc) return [] as { workerId: number; workerName: string; days: number; income: number }[];
    const uid = (() => { try { return localStorage.getItem("pephan_current_uid") || "guest"; } catch { return "guest"; } })();
    const workerList = (workers as any[]) ?? [];
    const gardenOwnerList = (gardenOwners as any[]) ?? [];
    return workerList.map(w => {
      let totalDays = 0;
      let totalIncome = 0;
      const salary = parseInt(localStorage.getItem(`pephan_lc_admin_salary_${uid}_w${w.id}`) || adminSalary.toString(), 10);
      const otRate = parseInt(localStorage.getItem(`pephan_lc_overtime_rate_${uid}_w${w.id}`) || overtimeRate.toString(), 10);
      for (const g of gardenOwnerList) {
        let att: Record<string, any> = {};
        try { att = JSON.parse(localStorage.getItem(`pephan_lc_attendance_${uid}_w${w.id}_g${g.id}`) || "{}"); } catch {}
        const worked = Object.entries(att).filter(([, v]: [string, any]) =>
          v.status === "worked" && _attendanceBelongsToJob(v, "lam_cong")
        );
        totalDays += worked.length;
        totalIncome += worked.reduce((s, [date, v]: [string, any]) => {
          const wc = v.workerCount ?? 1;
          const ds = v.adminSalarySnapshot ?? salary;
          const dr = v.overtimeRateSnapshot ?? otRate;
          const st = calcSlotsTotalIncome(date, wc, ds, dr);
          return s + (st > 0 ? st : calcDayIncome(ds, dr, v.overtimeHours, v.customHours) * wc);
        }, 0);
      }
      return { workerId: w.id, workerName: w.name, days: totalDays, income: totalIncome };
    }).filter(r => r.days > 0).sort((a, b) => b.income - a.income);
  }, [showRankingDialog_lc, workers, gardenOwners, adminSalary, overtimeRate]);


  const handlePrint = () => {
    if (!workersFetched || !gardensFetched) { showValidation(t("val_loading")); return; }
    if (!printWorkerId || !(workers as any[])?.find((w: any) => w.id === printWorkerId)) { showValidation(t("val_need_worker_lc")); return; }
    if (!printOwnerId || !(gardenOwners as any[])?.find((g: any) => g.id === printOwnerId)) { showValidation(t("val_need_garden_lc")); return; }
    const wName = getWorkerName(printWorkerId);
    const oName = getOwnerName(printOwnerId);
    const printEntries = [...activeEntries].sort((a, b) => a.date.localeCompare(b.date));

    const rows = printEntries.map(entry => {
      const dateObj = parseISO(entry.date);
      const dateStr = format(dateObj, "dd/MM/yyyy");
      const dow = getDayName(dateObj, t);
      const isWorked = entry.status === "worked";
      const wc = entry.workerCount ?? 1;
      const dayIncome = isWorked ? calcDayIncome(adminSalary, overtimeRate, entry.overtimeHours, entry.customHours) * wc : 0;
      const workType = !isWorked
        ? "Nghỉ"
        : entry.customHours === 4
          ? "½ ngày (4h)"
          : entry.customHours !== undefined
            ? `${entry.customHours}h tùy chỉnh`
            : "Đủ ngày";
      return `<tr ${!isWorked ? 'class="absent"' : ''}>
        <td>${dateStr}</td>
        <td style="text-transform:capitalize">${dow}</td>
        <td>${workType}</td>
        <td>${wc > 1 ? wc + " " + t("worker_unit_person") : "-"}</td>
        <td>${isWorked && entry.overtimeHours > 0 ? entry.overtimeHours + "h" : "-"}</td>
        <td>${isWorked ? (adminSalary * 1000).toLocaleString("vi-VN") + " đ" : "-"}</td>
        <td>${isWorked && entry.overtimeHours > 0 ? (overtimeRate * entry.overtimeHours * 1000).toLocaleString("vi-VN") + " đ" : "-"}</td>
        <td>${isWorked ? dayIncome.toLocaleString("vi-VN") + " đ" : "-"}</td>
      </tr>`;
    }).join("");

    const deductRow = advancesTotal > 0
      ? `<tr class="deduct-row"><td colspan="7" style="text-align:right;font-style:italic">Trừ ứng tiền</td><td>-${advancesTotal.toLocaleString("vi-VN")} đ</td></tr>`
      : "";

    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>Phiếu làm công – ${wName}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 28px; font-size: 13px; color: #111; }
    h2 { text-align: center; font-size: 18px; margin-bottom: 4px; letter-spacing: 1px; }
    .subtitle { text-align: center; font-size: 12px; color: #555; margin-bottom: 18px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin-bottom: 18px; }
    .info-row { font-size: 12px; }
    .info-label { color: #666; }
    .info-val { font-weight: bold; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th { background: #f0fdf4; border: 1px solid #aaa; padding: 7px 8px; text-align: center; font-size: 12px; }
    td { border: 1px solid #aaa; padding: 6px 8px; text-align: center; font-size: 12px; }
    tr.absent td { color: #999; background: #fafafa; }
    tr:nth-child(even):not(.absent) td { background: #f9fafb; }
    .total-row td { background: #fef3c7; font-weight: bold; font-size: 13px; }
    .deduct-row td { color: #dc2626; }
    .net-row td { background: #065f46; color: white; font-weight: bold; font-size: 14px; }
    .footer { margin-top: 24px; display: flex; justify-content: space-between; font-size: 12px; color: #555; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <h2>PHIẾU THANH TOÁN LÀM CÔNG</h2>
  <p class="subtitle">Tổng kết công việc theo ngày</p>
  <div class="info-grid">
    <div class="info-row"><span class="info-label">Người làm: </span><span class="info-val">${wName}</span></div>
    <div class="info-row"><span class="info-label">Chủ làm việc: </span><span class="info-val">${oName}</span></div>
    <div class="info-row"><span class="info-label">Lương HC: </span><span class="info-val">${adminSalary} nghìn/ngày</span></div>
    <div class="info-row"><span class="info-label">Giá tăng ca: </span><span class="info-val">${overtimeRate} nghìn/giờ</span></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Ngày</th>
        <th>Thứ</th>
        <th>Trạng thái</th>
        <th>Số người</th>
        <th>Tăng ca</th>
        <th>Lương HC</th>
        <th>${t("ot_abbr")}</th>
        <th>Thành tiền</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
    <tfoot>
      <tr class="total-row">
        <td colspan="2"><strong>Tổng cộng</strong></td>
        <td>${workedEntries.length} ngày / ${absentCount} nghỉ</td>
        <td>-</td>
        <td>${totalOtHours}h</td>
        <td>${(workedEntries.length * adminSalary * 1000).toLocaleString("vi-VN")} đ</td>
        <td>${(totalOtHours * overtimeRate * 1000).toLocaleString("vi-VN")} đ</td>
        <td>${grossIncome.toLocaleString("vi-VN")} đ</td>
      </tr>
      ${deductRow}
      <tr class="net-row">
        <td colspan="7"><strong>Thực nhận</strong></td>
        <td><strong>${netIncome.toLocaleString("vi-VN")} đ</strong></td>
      </tr>
    </tfoot>
  </table>
  <div class="footer">
    <span>Ngày in: ${format(new Date(), "dd/MM/yyyy")}</span>
    <span>PEPHAN – Quản lý thu nhập</span>
  </div>
</body>
</html>`;

    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 400);
  };

  return (
    <div className="p-4 space-y-4 md:p-6 md:max-w-2xl md:mx-auto">
      <AnimatePresence>
        {validationMsg && (
          <motion.div
            key="val-toast-lc"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-32 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full text-sm font-bold flex items-center gap-2 whitespace-nowrap"
            style={{ backgroundColor: CN.ink, color: CN.surface, boxShadow: CN.dockShadow, fontFamily: CN.fontRounded }}
          >
            <IcoAlertCircle className="w-4 h-4 shrink-0" style={{ color: CN.accent }} />
            {validationMsg}
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex items-center justify-between px-1 gap-2">
        <h2 className="text-[28px] font-black tracking-tight leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("totals_title")}</h2>
        <JobTypeBadge jobType={jobType} />
      </div>

      {/* Period selector — only shown when there are closed periods */}
      {periods && periods.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 hide-scrollbar">
          <button
            onClick={() => setSelectedPeriodId("current")}
            className="shrink-0 px-3.5 py-2 rounded-full text-xs font-extrabold transition-all"
            style={selectedPeriodId === "current"
              ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }
              : { backgroundColor: CN.surface, color: CN.secondary, fontFamily: CN.fontRounded }}
          >
            {t("current_period_label")}
          </button>
          {[...periods].reverse().map((p: WorkPeriod, revIdx: number) => {
            const actualIdx = periods.length - 1 - revIdx;
            const startFmt = p.startDate.slice(5).replace("-", "/");
            const endFmt   = p.endDate.slice(5).replace("-", "/");
            const isActive = selectedPeriodId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setSelectedPeriodId(p.id)}
                className="shrink-0 px-3.5 py-2 rounded-full text-xs font-extrabold transition-all whitespace-nowrap tabular-nums"
                style={isActive
                  ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }
                  : { backgroundColor: CN.surface, color: CN.secondary, fontFamily: CN.fontRounded }}
              >
                {t("period_label")} {actualIdx + 1}: {startFmt}–{endFmt}
              </button>
            );
          })}
        </div>
      )}

      {/* Inline worker / owner selectors */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => setShowPageWorkerPicker(true)}
          className="flex items-center gap-2.5 rounded-[24px] px-3.5 py-3 text-left active:scale-[0.98] transition-transform"
          style={{ backgroundColor: CN.surface }}
        >
          <PastelAvatar name={getWorkerName(workerId)} size={36} />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold leading-none mb-1" style={{ color: CN.secondary }}>{t("worker_picker")}</p>
            <p className="text-sm font-extrabold truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getWorkerName(workerId)}</p>
          </div>
        </button>
        <button
          onClick={() => setShowPageOwnerPicker(true)}
          className="flex items-center gap-2.5 rounded-[24px] px-3.5 py-3 text-left active:scale-[0.98] transition-transform"
          style={{ backgroundColor: CN.surface }}
        >
          <PastelAvatar name={getOwnerName(gardenOwnerId)} size={36} />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold leading-none mb-1" style={{ color: CN.secondary }}>{t("owner_picker")}</p>
            <p className="text-sm font-extrabold truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getOwnerName(gardenOwnerId)}</p>
          </div>
        </button>
      </div>

      {/* Page-level worker picker */}
      <AnimatePresence>
        {showPageWorkerPicker && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowPageWorkerPicker(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md rounded-t-[30px] z-50 p-5 pb-8"
              style={{ backgroundColor: CN.surface, boxShadow: CN.dockShadow }}
            >
              <div className="w-10 h-1 rounded-full mx-auto mb-3" style={{ backgroundColor: CN.well }} />
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-black text-lg" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("pick_worker")}</h3>
                <button onClick={() => setShowPageWorkerPicker(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ backgroundColor: CN.well, color: CN.text }}><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {(workers as any[])?.map((w: any) => (
                  <button key={w.id} onClick={() => { setWorkerId(w.id); setShowPageWorkerPicker(false); }}
                    className="w-full flex items-center gap-3 text-left px-4 py-3 rounded-[20px] font-bold transition-colors"
                    style={workerId === w.id ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded } : { backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    <PastelAvatar name={w.name} size={28} />
                    <span className="truncate">{w.name}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Page-level owner picker */}
      <AnimatePresence>
        {showPageOwnerPicker && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowPageOwnerPicker(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md rounded-t-[30px] z-50 p-5 pb-8"
              style={{ backgroundColor: CN.surface, boxShadow: CN.dockShadow }}
            >
              <div className="w-10 h-1 rounded-full mx-auto mb-3" style={{ backgroundColor: CN.well }} />
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-black text-lg" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("pick_garden")}</h3>
                <button onClick={() => setShowPageOwnerPicker(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ backgroundColor: CN.well, color: CN.text }}><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {(gardenOwners as any[])?.map((g: any) => (
                  <button key={g.id} onClick={() => { setGardenOwnerId(g.id); setShowPageOwnerPicker(false); }}
                    className="w-full flex items-center gap-3 text-left px-4 py-3 rounded-[20px] font-bold transition-colors"
                    style={gardenOwnerId === g.id ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded } : { backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    <PastelAvatar name={g.name} size={28} />
                    <span className="truncate">{g.name}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Corner Nook Ink Hero Card — Worked Days */}
      <motion.div
        initial={{ scale: 0.97, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="rounded-[30px] p-6 relative overflow-hidden"
        style={{ backgroundColor: CN.ink, color: CN.surface }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold opacity-70 mb-1" style={{ fontFamily: CN.fontRounded }}>{t("worked_days_label")}</p>
            <div className="text-[48px] font-black tracking-tight leading-none tabular-nums" style={{ fontFamily: CN.fontRounded }}>
              {workedEntries.length} <span className="text-xl font-bold opacity-60">{t("days_unit")}</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: CN.accent, color: CN.surface }}>
            <IconLich className="w-6 h-6" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <span
            className="text-xs font-bold px-3 py-1.5 rounded-full tabular-nums"
            style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 14%, transparent)", color: CN.surface, fontFamily: CN.fontRounded }}
          >
            {absentCount} {t("absent_days")}
          </span>
          <span
            className="text-xs font-bold px-3 py-1.5 rounded-full tabular-nums"
            style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 14%, transparent)", color: CN.surface, fontFamily: CN.fontRounded }}
          >
            {totalOtHours}{t("ot_hours_short")}
          </span>
        </div>
      </motion.div>

      <GuestGate feature="Tính thu nhập">
        <motion.div
          initial={{ scale: 0.97, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.06 }}
          className="rounded-[30px] p-5 relative overflow-hidden"
          style={{ backgroundColor: CN.surface, color: CN.ink }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold mb-1" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>{t("total_income")}</p>
              <p className="text-[32px] font-black leading-tight tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                <AnimatedCounter value={netIncome} suffix=" đ" />
              </p>
              {advancesTotal > 0 && (
                <p className="text-xs font-semibold tabular-nums mt-0.5" style={{ color: CN.tertiary }}>({grossIncome.toLocaleString("vi-VN")} đ)</p>
              )}
            </div>
            <div className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: CN.well, color: CN.ink }}>
              <IcoDollar className="w-5 h-5" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-3.5">
            <span className="text-xs font-bold px-3 py-1 rounded-full tabular-nums" style={{ backgroundColor: CN.well, color: CN.text }}>
              {t("salary_label")} {workedEntries.length} {t("days_unit")} × {adminSalary}k
            </span>
            <span className="text-xs font-bold px-3 py-1 rounded-full tabular-nums" style={{ backgroundColor: CN.well, color: CN.text }}>
              {t("overtime_label")} {totalOtHours}h × {overtimeRate}k
            </span>
          </div>
          {advancesTotal > 0 && (
            <p className="text-xs font-bold mt-2.5 tabular-nums" style={{ color: CN.accent }}>
              {t("deducted_label")} -{advancesTotal.toLocaleString("vi-VN")} đ
            </p>
          )}
          {deductedDayItems_lc.length > 0 && (
            <div className="mt-2.5 space-y-1 pt-2.5" style={{ borderTop: `1px solid ${CN.hairline}` }}>
              <div className="flex items-center gap-1 mb-1">
                <span className="text-[11px] font-bold" style={{ color: CN.secondary }}>{t("deducted_days_header")}</span>
                <span className="text-[11px]" style={{ color: CN.tertiary }}>{t("deducted_and")}</span>
                <span className="text-[11px] font-bold" style={{ color: CN.secondary }}>{t("deducted_amount_header")}</span>
              </div>
              {deductedDayItems_lc.map(item => {
                const hasCustom = item.income < item.originalIncome;
                const remaining = item.originalIncome - item.income;
                return (
                  <p key={item.key} className="text-xs flex items-start gap-1.5 tabular-nums" style={{ color: CN.text }}>
                    <IconLich className="w-3 h-3 shrink-0 mt-0.5" style={{ color: CN.secondary }} />
                    <span>
                      {item.label} ({t("badge_lam_ngay")}): <strong>-{item.income.toLocaleString("vi-VN")} đ</strong>
                      {hasCustom && (
                        <span style={{ color: CN.secondary }}> · {t("deducted_remaining")} {remaining.toLocaleString("vi-VN")} đ <span className="opacity-70">({t("deducted_original")}: {item.originalIncome.toLocaleString("vi-VN")} đ)</span></span>
                      )}
                    </span>
                  </p>
                );
              })}
            </div>
          )}
        </motion.div>
      </GuestGate>

      <div className="flex gap-2">
        <div className="grid grid-cols-2 gap-2 shrink-0">
          <GuestGate feature="In phiếu" inline>
            <button
              onClick={() => setShowPrintDialog(true)}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full font-extrabold text-xs transition-transform active:scale-95"
              style={{ backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }}
            >
              <IcoPrint className="w-3.5 h-3.5" />
              {t("print_btn")}
            </button>
          </GuestGate>
          <button
            onClick={() => setShowStatsDialog_lc(true)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full font-extrabold text-xs transition-transform active:scale-95"
            style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
          >
            <IconTinhTong className="w-3.5 h-3.5" />
            {t("stats_btn")}
          </button>
          <button
            onClick={() => setShowRankingDialog_lc(true)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full font-extrabold text-xs transition-transform active:scale-95 col-span-2"
            style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
          >
            <IcoTrophy className="w-3.5 h-3.5" style={{ color: CN.accent }} />
            {t("ranking_btn")}
          </button>
        </div>
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <button
            onClick={() => setShowDayDeductDialog_lc(true)}
            className="flex items-center gap-2 w-full min-w-0 rounded-[20px] px-3.5 py-2.5 active:scale-[0.98] transition-transform overflow-hidden"
            style={{ backgroundColor: CN.surface }}
          >
            <IconLich className="w-4 h-4 shrink-0" style={{ color: CN.ink }} />
            <span className="text-xs font-bold truncate min-w-0" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("deduct_day_btn")}</span>
            <span className="ml-auto shrink-0 flex items-center gap-1">
              {deductedDayKeys_lc.size > 0
                ? <span className="text-xs font-extrabold whitespace-nowrap tabular-nums" style={{ color: CN.accent }}>-{dayDeductTotal_lc.toLocaleString("vi-VN")} đ</span>
                : <span className="text-xs font-semibold tabular-nums" style={{ color: CN.tertiary }}>{workedEntries.length > 0 ? workedEntries.length : ""}</span>
              }
              <ChevronRight className="w-4 h-4" style={{ color: CN.tertiary }} />
            </span>
          </button>
          <button
            onClick={() => setShowDeductDialog(true)}
            className="flex items-center gap-2 w-full min-w-0 rounded-[20px] px-3.5 py-2.5 active:scale-[0.98] transition-transform overflow-hidden"
            style={{ backgroundColor: CN.surface }}
          >
            <IcoCart className="w-4 h-4 shrink-0" style={{ color: CN.accent }} />
            <span className="text-xs font-bold truncate min-w-0" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("deduct_btn")}</span>
            <span className="ml-auto shrink-0 flex items-center gap-1">
              {selectedDeductIds.size > 0
                ? <span className="text-xs font-extrabold tabular-nums" style={{ color: CN.accent }}>-{advancesTotal.toLocaleString("vi-VN")} đ</span>
                : advanceItems.length > 0
                  ? <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ backgroundColor: CN.accentSoft, color: CN.accent }}>{advanceItems.length} {t("adv_count_found")}</span>
                  : <span className="text-xs" style={{ color: CN.tertiary }}>{t("no_advances")}</span>
              }
              <ChevronRight className="w-4 h-4" style={{ color: CN.tertiary }} />
            </span>
          </button>
        </div>
      </div>

      {/* Deduct Dialog (LamCong) */}
      <AnimatePresence>
        {showDeductDialog && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowDeductDialog(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-8"
            >
              <div className="flex justify-between items-center mb-1">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <CheckSquare className="w-5 h-5 text-rose-500" />
                  {t("pick_deduct_title")}
                </h3>
                <button onClick={() => setShowDeductDialog(false)} className="p-2 rounded-full hover:bg-gray-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-gray-400 mb-4">{t("pick_deduct_hint")}</p>
              {advanceItems.length === 0 ? (
                <div className="py-8 text-center text-gray-400">
                  <IcoCart className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{t("no_advance_items")}</p>
                </div>
              ) : (
                <>
                  <button onClick={toggleAllDeduct}
                    className="w-full flex items-center gap-2 px-3 py-2 mb-3 bg-gray-50 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    {selectedDeductIds.size === advanceItems.length
                      ? <CheckSquare className="w-4 h-4 text-rose-500" />
                      : <Square className="w-4 h-4 text-gray-400" />}
                    {selectedDeductIds.size === advanceItems.length ? t("deselect_all") : t("select_all")}
                  </button>
                  <div className="space-y-2 max-h-52 overflow-y-auto">
                    {advanceItems.map(item => {
                      const checked = selectedDeductIds.has(item.id);
                      const shareCount = item.sharedWorkerIds?.length ?? 1;
                      const shareAmt = shareCount > 1 ? Math.round(item.price / shareCount) : item.price;
                      return (
                        <button key={item.id} onClick={() => toggleDeductItem(item.id)}
                          className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-all text-left",
                            checked ? "bg-rose-50 border-rose-200" : "bg-white border-gray-100 hover:bg-gray-50"
                          )}
                        >
                          {checked ? <CheckSquare className="w-5 h-5 text-rose-500 shrink-0" /> : <Square className="w-5 h-5 text-gray-300 shrink-0" />}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-semibold text-gray-800 text-sm truncate">{item.name}{item.quantity > 1 ? ` ×${item.quantity}` : ""}</p>
                              {shareCount > 1 && <span className="text-[10px] bg-purple-100 text-purple-600 font-bold px-1.5 py-0.5 rounded-full shrink-0">÷{shareCount}</span>}
                            </div>
                            <p className="text-xs text-gray-400">{item.date}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className={cn("font-bold whitespace-nowrap text-sm", checked ? "text-rose-600" : "text-gray-700")}>
                              {(shareAmt / 1000).toLocaleString("vi-VN")}k
                            </p>
                            {shareCount > 1 && <p className="text-[10px] text-gray-400 line-through">{(item.price / 1000).toLocaleString("vi-VN")}k</p>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-4 bg-[var(--cn-accent-soft)] rounded-[22px] px-4 py-3 flex items-center justify-between">
                    <span className="font-semibold text-rose-700 text-sm">{t("total_deduct")} ({selectedDeductIds.size} {t("advances_count")})</span>
                    <span className="font-bold text-rose-600 text-lg">{advancesTotal.toLocaleString("vi-VN")} đ</span>
                  </div>
                </>
              )}
              <button onClick={() => setShowDeductDialog(false)}
                className="w-full mt-3 h-12 bg-[var(--cn-accent)] hover:opacity-90 text-[var(--cn-surface)] rounded-full font-bold transition-all"
              >{t("confirm_deduct")}</button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Stats Dialog (LamCong) */}
      <AnimatePresence>
        {showStatsDialog_lc && (
          <StatsDialog
            onClose={() => setShowStatsDialog_lc(false)}
            workers={(workers as any[]) ?? []}
            gardenOwners={(gardenOwners as any[]) ?? []}
            price={0}
            t={t}
            jobType="lam_cong"
            ngayTotalIncome={grossIncome}
            ngayDays={workedEntries.length}
            ngayOvertimeTotal={workedEntries.reduce((s, e) => s + (e.overtimeHours ?? 0) * ((e as any).overtimeRateSnapshot ?? overtimeRate) * 1000, 0)}
            initialWorkerId={workerId}
            initialGardenOwnerId={gardenOwnerId}
          />
        )}
      </AnimatePresence>

      {/* Ranking Dialog (LamCong) */}
      <AnimatePresence>
        {showRankingDialog_lc && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowRankingDialog_lc(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-10 max-h-[85vh] flex flex-col"
            >
              <div className="flex justify-between items-center mb-4 shrink-0">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <IcoTrophy className="w-5 h-5 text-amber-500" />
                  {t("ranking_title")}
                </h3>
                <button onClick={() => setShowRankingDialog_lc(false)} className="p-2 rounded-full hover:bg-gray-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-2">
                {rankingData_lc.length === 0 ? (
                  <div className="py-10 text-center text-gray-400">
                    <IcoTrophy className="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">{t("ranking_no_data")}</p>
                  </div>
                ) : (
                  rankingData_lc.map((item, idx) => (
                    <div key={item.workerId} className={cn(
                      "flex items-center gap-3 px-4 py-3 rounded-2xl border",
                      idx === 0 ? "bg-amber-50 border-amber-200"
                        : idx === 1 ? "bg-gray-50 border-gray-200"
                        : idx === 2 ? "bg-orange-50 border-orange-200"
                        : "bg-white border-gray-100"
                    )}>
                      <span className="text-base w-7 text-center shrink-0">
                        {idx === 0 ? "Hạng 1" : idx === 1 ? "Hạng 2" : idx === 2 ? "Hạng 3" : <span className="text-xs font-bold text-gray-400">{idx + 1}</span>}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-800 text-sm truncate">{item.workerName}</p>
                        <p className="text-xs text-gray-400">{item.days} {t("ranking_days_unit")}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-emerald-600 text-sm">{item.income.toLocaleString("vi-VN")} đ</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>


      {/* Day Deduct Dialog (LamCong) */}
      <AnimatePresence>
        {showDayDeductDialog_lc && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowDayDeductDialog_lc(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-8"
            >
              <div className="flex justify-between items-center mb-1">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <IconLich className="w-5 h-5 text-sky-500" />
                  {t("pick_day_deduct_title")}
                </h3>
                <button onClick={() => setShowDayDeductDialog_lc(false)} className="p-2 rounded-full hover:bg-gray-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-gray-400 mb-4">{t("pick_day_deduct_hint")}</p>
              {workedEntries.length === 0 ? (
                <div className="py-8 text-center text-gray-400">
                  <IconLich className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{t("no_day_deduct_items")}</p>
                </div>
              ) : (
                <>
                  <button
                    onClick={() => {
                      if (deductedDayKeys_lc.size === workedEntries.length) { setDeductedDayKeys_lc(new Set()); setCustomDayAmounts_lc({}); }
                      else { setDeductedDayKeys_lc(new Set(workedEntries.map(e => e.date))); }
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 mb-3 bg-gray-50 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    {deductedDayKeys_lc.size === workedEntries.length
                      ? <CheckSquare className="w-4 h-4 text-sky-500" />
                      : <Square className="w-4 h-4 text-gray-400" />}
                    {deductedDayKeys_lc.size === workedEntries.length ? t("deselect_all") : t("select_all")}
                  </button>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {[...workedEntries].sort((a, b) => b.date.localeCompare(a.date)).map(e => {
                      const key = e.date;
                      const checked = deductedDayKeys_lc.has(key);
                      const wc = e.workerCount ?? 1;
                      const daySalary = (e as any).adminSalarySnapshot ?? adminSalary;
                      const dayOtRate = (e as any).overtimeRateSnapshot ?? overtimeRate;
                      const slotsTotal = calcSlotsTotalIncome(e.date, wc, daySalary, dayOtRate);
                      const fullIncome = slotsTotal > 0 ? slotsTotal : calcDayIncome(daySalary, dayOtRate, e.overtimeHours, e.customHours) * wc;
                      const customK = customDayAmounts_lc[key] ?? "";
                      const customAmtVnd = customK.trim() !== "" && !isNaN(parseFloat(customK)) ? parseFloat(customK) * 1000 : null;
                      const effectiveDeduct = customAmtVnd !== null ? Math.min(customAmtVnd, fullIncome) : fullIncome;
                      const remainingVnd = fullIncome - effectiveDeduct;
                      return (
                        <div key={key} className={cn("rounded-2xl border transition-all overflow-hidden", checked ? "bg-sky-50 border-sky-200" : "bg-white border-gray-100")}>
                          <button onClick={() => setDeductedDayKeys_lc(prev => { const s = new Set(prev); s.has(key) ? s.delete(key) : s.add(key); return s; })}
                            className="w-full flex items-center gap-3 px-4 py-3 text-left"
                          >
                            {checked ? <CheckSquare className="w-5 h-5 text-sky-500 shrink-0" /> : <Square className="w-5 h-5 text-gray-300 shrink-0" />}
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-gray-800 text-sm">{format(parseISO(key), "dd/MM/yyyy")}</p>
                              <p className="text-xs text-gray-400 capitalize">{getDayName(parseISO(key), t)}</p>
                            </div>
                            <p className={cn("font-bold whitespace-nowrap text-sm shrink-0", checked ? "text-sky-600" : "text-gray-700")}>
                              {fullIncome.toLocaleString("vi-VN")} đ
                            </p>
                          </button>
                          {checked && (
                            <div className="px-4 pb-3">
                              <button
                                onClick={() => { setCustomAmountDialogKey_lc(key); setTempCustomAmount_lc(customK); }}
                                className={cn("w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs border transition-all",
                                  customAmtVnd !== null ? "bg-sky-100 border-sky-300 text-sky-700" : "bg-white border-gray-200 text-gray-500 hover:bg-gray-50"
                                )}
                              >
                                <span className="flex items-center gap-1.5">
                                  <Pencil className="w-3 h-3 shrink-0" />
                                  {customAmtVnd !== null ? `${t("custom_amount_taken_label")}: ${customK}k` : t("custom_amount_placeholder")}
                                </span>
                                {customAmtVnd !== null && (
                                  <span className="font-semibold text-emerald-600 whitespace-nowrap">{t("custom_amount_remaining")} {remainingVnd.toLocaleString("vi-VN")} đ</span>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-4 bg-[var(--cn-well)] rounded-[22px] px-4 py-3 flex items-center justify-between">
                    <span className="font-semibold text-sky-700 text-sm">{t("total_deduct")} ({deductedDayKeys_lc.size} {t("days_unit")})</span>
                    <span className="font-bold text-sky-600 text-lg">{dayDeductTotal_lc.toLocaleString("vi-VN")} đ</span>
                  </div>
                </>
              )}
              <button onClick={() => setShowDayDeductDialog_lc(false)}
                className="w-full mt-3 h-12 bg-[var(--cn-ink)] hover:opacity-90 text-[var(--cn-surface)] rounded-full font-bold transition-all"
              >{t("confirm_deduct")}</button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Custom amount dialog for day deduct (LamCong) */}
      <AnimatePresence>
        {customAmountDialogKey_lc !== null && (() => {
          const e = workedEntries.find(e => e.date === customAmountDialogKey_lc);
          if (!e) return null;
          const wc = e.workerCount ?? 1;
          const daySalary = (e as any).adminSalarySnapshot ?? adminSalary;
          const dayOtRate = (e as any).overtimeRateSnapshot ?? overtimeRate;
          const st = calcSlotsTotalIncome(e.date, wc, daySalary, dayOtRate);
          const maxInc = st > 0 ? st : calcDayIncome(daySalary, dayOtRate, e.overtimeHours, e.customHours) * wc;
          const tempVnd = tempCustomAmount_lc.trim() !== "" && !isNaN(parseFloat(tempCustomAmount_lc)) ? parseFloat(tempCustomAmount_lc) * 1000 : null;
          const tempEff = tempVnd !== null ? Math.min(tempVnd, maxInc) : maxInc;
          const tempRem = maxInc - tempEff;
          return (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => setCustomAmountDialogKey_lc(null)} className="fixed inset-0 bg-black/50 z-[60]" />
              <motion.div
                initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }}
                transition={{ type: "spring", damping: 22, stiffness: 280 }}
                className="fixed inset-x-4 top-1/2 -translate-y-1/2 max-w-sm mx-auto bg-white rounded-3xl z-[70] p-6 shadow-2xl"
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h4 className="font-bold text-gray-800 text-base">{t("custom_amount_dialog_title")}</h4>
                    <p className="text-xs text-gray-400 mt-0.5">{format(parseISO(customAmountDialogKey_lc), "dd/MM/yyyy")}</p>
                  </div>
                  <button onClick={() => setCustomAmountDialogKey_lc(null)} className="p-1.5 rounded-full hover:bg-gray-100">
                    <X className="w-4 h-4 text-gray-400" />
                  </button>
                </div>
                <div className="bg-[var(--cn-well)] rounded-[22px] p-3 mb-4 flex justify-between items-center">
                  <span className="text-xs text-sky-600 font-medium">{t("full_day_income")}</span>
                  <span className="font-bold text-sky-700">{maxInc.toLocaleString("vi-VN")} đ</span>
                </div>
                <input
                  autoFocus
                  type="number"
                  inputMode="decimal"
                  value={tempCustomAmount_lc}
                  onChange={e => setTempCustomAmount_lc(e.target.value)}
                  placeholder="0"
                  className="w-full h-14 px-4 rounded-2xl border-2 border-sky-300 text-xl font-bold text-center focus:outline-none focus:ring-2 focus:ring-sky-400 bg-white mb-2"
                />
                <p className="text-xs text-center text-gray-400 mb-3">{t("custom_amount_unit_hint")}</p>
                {tempVnd !== null && (
                  <div className="bg-emerald-50 rounded-xl px-4 py-2 mb-3 flex justify-between items-center text-xs">
                    <span className="text-emerald-600 font-medium">{t("custom_amount_remaining")}</span>
                    <span className="font-bold text-emerald-700">{tempRem.toLocaleString("vi-VN")} đ</span>
                  </div>
                )}
                <div className="flex gap-2">
                  <button onClick={() => { setCustomDayAmounts_lc(p => { const n = { ...p }; delete n[customAmountDialogKey_lc!]; return n; }); setCustomAmountDialogKey_lc(null); }}
                    className="flex-1 h-12 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-2xl font-bold text-sm transition-all"
                  >{t("custom_amount_clear")}</button>
                  <button onClick={() => { setCustomDayAmounts_lc(p => ({ ...p, [customAmountDialogKey_lc!]: tempCustomAmount_lc })); setCustomAmountDialogKey_lc(null); }}
                    className="flex-1 h-12 bg-[var(--cn-ink)] hover:opacity-90 text-[var(--cn-surface)] rounded-full font-bold text-sm transition-all"
                  >{t("action_save")}</button>
                </div>
              </motion.div>
            </>
          );
        })()}
      </AnimatePresence>

      {/* History Dialog — xem ngày đã lấy tiền (LamCong) */}
      <AnimatePresence>
        {showHistoryDialog_lc && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowHistoryDialog_lc(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-10"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <IconLich className="w-5 h-5 text-sky-500" />
                  {t("deducted_days_header")}
                </h3>
                <button onClick={() => setShowHistoryDialog_lc(false)} className="p-2 rounded-full hover:bg-gray-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {deductedDayItems_lc.length === 0 ? (
                <div className="py-10 text-center text-gray-400">
                  <IconLich className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{t("no_day_deduct_items")}</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[55vh] overflow-y-auto">
                  {deductedDayItems_lc.map(item => {
                    const hasCustom = item.income < item.originalIncome;
                    return (
                      <div key={item.key} className="flex items-center justify-between gap-2 bg-[var(--cn-well)] rounded-[22px] px-4 py-3 border border-sky-100">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-800">{item.label}</p>
                            <p className="text-[11px] text-gray-400">{t("badge_lam_ngay")}</p>
                            {hasCustom && <p className="text-[11px] text-gray-400">{t("deducted_original")}: {item.originalIncome.toLocaleString("vi-VN")} đ</p>}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-sky-600">-{item.income.toLocaleString("vi-VN")} đ</p>
                          {hasCustom && <p className="text-[11px] text-emerald-500">{t("deducted_remaining")}: {(item.originalIncome - item.income).toLocaleString("vi-VN")} đ</p>}
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex justify-between items-center px-4 py-3 bg-[var(--cn-well)] rounded-[22px] mt-2">
                    <span className="text-sm font-bold text-sky-700">{t("total_deduct")} ({deductedDayItems_lc.length} {t("days_unit")})</span>
                    <span className="text-sm font-bold text-sky-700">-{dayDeductTotal_lc.toLocaleString("vi-VN")} đ</span>
                  </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {activeEntries.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-gray-500 ml-2">{t("day_detail")}</p>
          {activeEntries.map(entry => {
            const dateObj = parseISO(entry.date);
            const isWorked = entry.status === "worked";
            const isExpanded = expandedDate === entry.date;
            const wc = entry.workerCount ?? 1;
            const daySalary = (entry as any).adminSalarySnapshot ?? adminSalary;
            const dayOtRate = (entry as any).overtimeRateSnapshot ?? overtimeRate;
            const slotsTotal = isWorked ? calcSlotsTotalIncome(entry.date, wc, daySalary, dayOtRate) : 0;
            const dayIncome = isWorked
              ? (slotsTotal > 0 ? slotsTotal : calcDayIncome(daySalary, dayOtRate, entry.overtimeHours, entry.customHours) * wc)
              : 0;

            return (
              <motion.div key={entry.date} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className="bg-[var(--cn-surface)] rounded-[26px] overflow-hidden"
              >
                <button onClick={() => setExpandedDate(isExpanded ? null : entry.date)}
                  className="w-full p-4 flex justify-between items-center hover:bg-gray-50 transition-colors"
                >
                  <div className="text-left">
                    <p className="font-bold text-gray-800">{format(dateObj, "dd/MM/yyyy")}</p>
                    <p className="text-xs text-gray-400 capitalize">{getDayName(dateObj, t)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isWorked ? (
                      <span className="text-xs bg-[var(--cn-ink)] text-[var(--cn-surface)] font-bold px-2.5 py-0.5 rounded-full">{t("status_worked_short")}</span>
                    ) : (
                      <span className="text-xs bg-red-100 text-red-500 font-semibold px-2 py-0.5 rounded-full">{t("status_absent_short")}</span>
                    )}
                    {isWorked && entry.customHours !== undefined && (
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${entry.customHours === 4 ? "bg-sky-100 text-sky-700" : "bg-gray-900 text-white"}`}>
                        {entry.customHours === 4 ? "½" : `${entry.customHours}h`}
                      </span>
                    )}
                    {isWorked && entry.overtimeHours > 0 && !slotsTotal && entry.customHours === undefined && (
                      <span className="text-xs bg-purple-100 text-purple-600 font-semibold px-2 py-0.5 rounded-full">
                        {t("ot_abbr")} {entry.overtimeHours}h
                      </span>
                    )}
                    {isWorked && wc > 1 && (
                      <span className="flex items-center gap-0.5 text-xs bg-pink-50 text-pink-600 font-bold px-2 py-0.5 rounded-full border border-pink-200">
                        <IconNguoi className="w-3 h-3" />{wc}
                      </span>
                    )}
                    {isWorked && (
                      <p className="font-bold text-amber-600 text-sm">{dayIncome.toLocaleString("vi-VN")} đ</p>
                    )}
                    <ChevronDown className={cn("w-4 h-4 text-gray-400 transition-transform", isExpanded && "rotate-180")} />
                  </div>
                </button>

                <AnimatePresence>
                  {isExpanded && isWorked && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      className="border-t border-gray-100 bg-gray-50 px-4 py-3 space-y-2"
                    >
                      {wc > 1 && (
                        <div className="flex items-center gap-1 text-xs text-pink-600 font-semibold mb-1">
                          <IconNguoi className="w-3.5 h-3.5" />
                          {wc} {t("n_workers_unit")}
                        </div>
                      )}
                      {slotsTotal > 0 ? (
                        <>
                          <div className="flex justify-between items-center text-sm gap-2">
                            <div className="flex items-center gap-1 flex-wrap min-w-0">
                              <span className="text-gray-600 shrink-0">{t("admin_salary_row")} <span className="font-bold text-emerald-600">{daySalary}k</span> × {wc}</span>
                              <button
                                type="button"
                                onClick={() => setExpandedSlotDate(expandedSlotDate === entry.date ? null : entry.date)}
                                className="text-[10px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded-full shrink-0 transition-all"
                              >
                                {expandedSlotDate === entry.date ? "▲" : "···"}
                              </button>
                            </div>
                            <span className="font-semibold text-gray-800 shrink-0">{slotsTotal.toLocaleString("vi-VN")} đ</span>
                          </div>
                          <AnimatePresence>
                            {expandedSlotDate === entry.date && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.18 }}
                                className="overflow-hidden"
                              >
                                <div className="space-y-1 pl-2 border-l-2 border-amber-200 mt-1">
                                  {(() => {
                                    const groups = getSlotBreakdown(entry.date, wc, daySalary, dayOtRate);
                                    const isStandard = (g: typeof groups[0]) => g.hours === 8 && g.overtimeHours === 0;
                                    return groups.map((g, gi) => {
                                      const standard = isStandard(g);
                                      const namedSingle = g.count === 1 && g.names[0];
                                      const workerLabel = namedSingle
                                        ? g.names[0]
                                        : standard
                                          ? `${g.count} ${t("n_workers_other")}`
                                          : `${g.count} ${t("n_workers_unit")}`;
                                      return (
                                        <div key={gi} className="flex justify-between items-center text-xs gap-1">
                                          <span className="text-gray-600 flex items-center gap-1 flex-wrap">
                                            <span className={`font-semibold ${namedSingle ? "text-emerald-700" : standard ? "text-gray-500" : "text-pink-600"}`}>{workerLabel}</span>
                                            {g.hours !== 8
                                              ? <>× {g.hours}h × <span className="font-bold text-emerald-600">{parseFloat((daySalary / 8).toFixed(4))}k</span></>
                                              : <>× <span className="font-bold text-emerald-600">{daySalary}k</span></>
                                            }
                                            {g.overtimeHours > 0 && (
                                              <span className="text-purple-600 font-semibold">+ {g.overtimeHours}h {t("overtime_btn")} × {dayOtRate}k</span>
                                            )}
                                          </span>
                                          <span className="font-semibold text-gray-700 shrink-0">{g.total.toLocaleString("vi-VN")} đ</span>
                                        </div>
                                      );
                                    });
                                  })()}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </>
                      ) : entry.customHours !== undefined ? (
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600 flex items-center gap-1">
                            <IconLichSu className="w-3.5 h-3.5" />
                            {entry.customHours === 4
                              ? `½ ${t("days_unit")} (4h)`
                              : `${entry.customHours}h`
                            } × {parseFloat((daySalary / 8).toFixed(4))}k{wc > 1 ? ` × ${wc}` : ""}
                          </span>
                          <span className="font-semibold text-gray-800">{dayIncome.toLocaleString("vi-VN")} đ</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-600">{t("admin_salary_row")} <span className="font-bold text-emerald-600">{daySalary}k</span>{wc > 1 ? ` × ${wc}` : ""}</span>
                            <span className="font-semibold text-gray-800">{(daySalary * 1000 * wc).toLocaleString("vi-VN")} đ</span>
                          </div>
                          {entry.overtimeHours > 0 ? (
                            <div className="flex justify-between text-sm">
                              <span className="text-purple-600 flex items-center gap-1">
                                <IconLichSu className="w-3.5 h-3.5" />
                                {t("overtime_btn")} {entry.overtimeHours}h × <span className="font-bold">{dayOtRate}k</span>{wc > 1 ? ` × ${wc}` : ""}
                              </span>
                              <span className="font-semibold text-purple-600">{(dayOtRate * entry.overtimeHours * 1000 * wc).toLocaleString("vi-VN")} đ</span>
                            </div>
                          ) : (
                            <div className="text-sm text-gray-400 italic">{t("no_ot_row")}</div>
                          )}
                        </>
                      )}
                      <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                        <span className="font-bold text-gray-800">{t("day_total")}</span>
                        <span className="font-bold text-amber-600">{dayIncome.toLocaleString("vi-VN")} đ</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Print Dialog */}
      <AnimatePresence>
        {showPrintDialog && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { setShowPrintDialog(false); setShowWorkerPicker(false); setShowOwnerPicker(false); }}
              className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-6 pb-8 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <IcoPrint className="w-5 h-5 text-blue-500" />
                  {t("summary_title")}
                </h3>
                <button onClick={() => { setShowPrintDialog(false); setShowWorkerPicker(false); setShowOwnerPicker(false); }}
                  className="p-2 rounded-full hover:bg-gray-100"><X className="w-5 h-5" /></button>
              </div>

              <div className="space-y-2 mb-4">
                <button
                  onClick={() => { setShowWorkerPicker(p => !p); setShowOwnerPicker(false); }}
                  className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors",
                    showWorkerPicker ? "bg-emerald-50 border-emerald-300" : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                  )}
                >
                  <IconNguoi className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1 text-left">
                    <p className="text-xs text-gray-500 font-medium">{t("worker_picker")}</p>
                    <p className="font-bold text-gray-800 text-sm">{getWorkerName(printWorkerId)}</p>
                  </div>
                  <ChevronRight className={cn("w-4 h-4 text-gray-400 transition-transform", showWorkerPicker && "rotate-90")} />
                </button>

                <AnimatePresence>
                  {showWorkerPicker && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="space-y-1 pl-2 max-h-40 overflow-y-auto">
                        <button onClick={() => { setPrintWorkerId(null); setShowWorkerPicker(false); }}
                          className={cn("w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                            printWorkerId === null ? "bg-emerald-100 text-emerald-700" : "hover:bg-gray-100 text-gray-600"
                          )}>{t("not_selected")}</button>
                        {(workers as any[] | undefined)?.map((w: any) => (
                          <button key={w.id} onClick={() => { setPrintWorkerId(w.id); setShowWorkerPicker(false); }}
                            className={cn("w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                              printWorkerId === w.id ? "bg-emerald-100 text-emerald-700" : "hover:bg-gray-100 text-gray-700"
                            )}>{w.name}</button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  onClick={() => { setShowOwnerPicker(p => !p); setShowWorkerPicker(false); }}
                  className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors",
                    showOwnerPicker ? "bg-amber-50 border-amber-300" : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                  )}
                >
                  <IconThemChu size={20} />
                  <div className="flex-1 text-left">
                    <p className="text-xs text-gray-500 font-medium">{t("owner_picker")}</p>
                    <p className="font-bold text-gray-800 text-sm">{getOwnerName(printOwnerId)}</p>
                  </div>
                  <ChevronRight className={cn("w-4 h-4 text-gray-400 transition-transform", showOwnerPicker && "rotate-90")} />
                </button>

                <AnimatePresence>
                  {showOwnerPicker && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="space-y-1 pl-2 max-h-40 overflow-y-auto">
                        <button onClick={() => { setPrintOwnerId(null); setShowOwnerPicker(false); }}
                          className={cn("w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                            printOwnerId === null ? "bg-amber-100 text-amber-700" : "hover:bg-gray-100 text-gray-600"
                          )}>{t("not_selected")}</button>
                        {(gardenOwners as any[] | undefined)?.map((g: any) => (
                          <button key={g.id} onClick={() => { setPrintOwnerId(g.id); setShowOwnerPicker(false); }}
                            className={cn("w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                              printOwnerId === g.id ? "bg-amber-100 text-amber-700" : "hover:bg-gray-100 text-gray-700"
                            )}>{g.name}</button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="bg-[var(--cn-well)] rounded-[22px] p-4 space-y-3 mb-4">
                <div className="flex justify-between">
                  <span className="text-gray-500 text-sm">{t("print_days_label")}</span>
                  <span className="font-bold text-emerald-600">{workedEntries.length} {t("days_unit")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 text-sm">{t("print_ot_label")}</span>
                  <span className="font-bold text-purple-600">{totalOtHours}h</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 text-sm">{t("print_salary_label")} ({adminSalary}k/{t("days_unit")})</span>
                  <span className="font-semibold text-gray-800">{(workedEntries.length * adminSalary * 1000).toLocaleString("vi-VN")} đ</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 text-sm">{t("print_ot_pay_label")} ({overtimeRate}k/h)</span>
                  <span className="font-semibold text-gray-800">{(totalOtHours * overtimeRate * 1000).toLocaleString("vi-VN")} đ</span>
                </div>
                {advancesTotal > 0 && (
                  <div className="flex justify-between text-rose-500">
                    <span className="text-sm">{t("deduct_row_label")}</span>
                    <span className="font-semibold">-{advancesTotal.toLocaleString("vi-VN")} đ</span>
                  </div>
                )}
                <div className="h-px bg-gray-200" />
                <div className="flex justify-between text-lg">
                  <span className="font-bold text-gray-800">{t("print_total_label")}</span>
                  <span className="font-bold text-amber-600">{netIncome.toLocaleString("vi-VN")} đ</span>
                </div>
              </div>

              <button onClick={handlePrint}
                className="w-full h-12 bg-[var(--cn-ink)] hover:opacity-90 text-[var(--cn-surface)] rounded-full font-bold flex items-center justify-center gap-2 transition-all"
              >
                <IcoPrint className="w-5 h-5" />
                {t("print_slip_btn")}
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function getCustomJobListForTotals(): { key: string; label: string }[] {
  try { return JSON.parse(localStorage.getItem("pephan_custom_hai_khoans") || "[]"); }
  catch { return []; }
}
function getJobDisplayLabel(jobType: string | null): string {
  if (jobType === "hai_ca_phe") return "Hái cà phê";
  if (jobType === "hai_tieu")   return "Hái tiêu";
  if (jobType === "lam_cong")   return "Làm công";
  if (!jobType) return "Hái khoán";
  return getCustomJobListForTotals().find(j => j.key === jobType)?.label ?? "Công việc làm khoán";
}

// ─── Combine mode helpers ─────────────────────────────────────────────────────
const COMBINE_KEY_T = "pephan_combine_mode";
function loadCombineModeT(): { enabled: boolean; jobs: string[] } {
  try { return JSON.parse(localStorage.getItem(COMBINE_KEY_T) || '{"enabled":false,"jobs":[]}'); }
  catch { return { enabled: false, jobs: [] }; }
}
function getJobBadgeStyleT(jt: string): string {
  if (jt === "lam_cong") return "bg-[var(--cn-ink)] text-[var(--cn-surface)]";
  if (jt === "hai_ca_phe") return "bg-[var(--cn-well)] text-[var(--cn-ink)]";
  if (jt === "hai_tieu") return "bg-[var(--cn-well)] text-[var(--cn-ink)]";
  return "bg-[var(--cn-accent-soft)] text-[var(--cn-accent)]";
}

function CombineTotals() {
  const { workerId, gardenOwnerId, setWorkerId, setGardenOwnerId, selectedPrice } = useAppState();
  const { allRecords } = useLocalData();
  const { attendance, adminSalary, overtimeRate, periods } = useLamCong();
  const { data: gardenOwners } = useGetGardenOwners();
  const { data: workers } = useGetWorkers();
  const t = useT();
  const { preset } = useUITheme();

  const [combineMode, setCombineMode] = useState(loadCombineModeT);
  useEffect(() => {
    const h = () => setCombineMode(loadCombineModeT());
    window.addEventListener("pephan:combine-changed", h);
    return () => window.removeEventListener("pephan:combine-changed", h);
  }, []);

  const [showPageWorkerPicker, setShowPageWorkerPicker] = useState(false);
  const [showPageOwnerPicker, setShowPageOwnerPicker] = useState(false);

  const getWorkerName = (id: number | null) =>
    (workers as any[])?.find((w: any) => w.id === id)?.name || (id ? `#${id}` : t("not_selected"));
  const getOwnerName = (id: number | null) =>
    (gardenOwners as any[])?.find((g: any) => g.id === id)?.name || (id ? `#${id}` : t("not_selected"));

  type BreakdownItem = { jobType: string; label: string; income: number; days: number; detail: string };

  const breakdown = useMemo<BreakdownItem[]>(() => {
    const result: BreakdownItem[] = [];
    for (const jt of combineMode.jobs) {
      if (jt === "lam_cong") {
        const attEntries = Object.entries(attendance)
          .filter(([, v]) => v.status === "worked" && _attendanceBelongsToJob(v, "lam_cong"));
        const income = attEntries.reduce((sum, [date, v]) => {
          const wc = (v as any).workerCount ?? 1;
          const sal = (v as any).adminSalarySnapshot ?? adminSalary;
          const ot = (v as any).overtimeRateSnapshot ?? overtimeRate;
          const st = calcSlotsTotalIncome(date, wc, sal, ot);
          return sum + (st > 0 ? st : calcDayIncome(sal, ot, (v as any).overtimeHours ?? 0, (v as any).customHours) * wc);
        }, 0);
        const avgSal = adminSalary > 0 ? `${adminSalary.toLocaleString("vi-VN")} đ/ngày` : "";
        result.push({ jobType: jt, label: t("badge_lam_ngay"), income, days: attEntries.length, detail: avgSal });
      } else {
        const recs = allRecords.filter(r =>
          r.workerId === workerId &&
          r.gardenOwnerId === gardenOwnerId &&
          ((r.jobType ?? "hai_ca_phe") === jt)
        );
        const ct = _getCalcTypeForJob(jt);
        const income = recs.reduce((sum, r) => sum + _getRecordDayIncome(r, ct, selectedPrice ?? 0), 0);
        let detail = "";
        if (ct === "ho") {
          const totalHoles = recs.reduce((s, r) => {
            try {
              const ex = JSON.parse(localStorage.getItem(`pephan_khoan_extra_${jt}_${r.workerId}_${r.gardenOwnerId}_${r.date}`) || "{}");
              return s + (ex.holeCount ?? r.totalKg ?? 0);
            } catch { return s + (r.totalKg ?? 0); }
          }, 0);
          detail = `${totalHoles} hố`;
        } else if (ct === "sao_hecta") {
          const totalArea = recs.reduce((s, r) => {
            try {
              const ex = JSON.parse(localStorage.getItem(`pephan_khoan_extra_${jt}_${r.workerId}_${r.gardenOwnerId}_${r.date}`) || "{}");
              return s + (ex.areaValue ?? r.totalKg ?? 0);
            } catch { return s + (r.totalKg ?? 0); }
          }, 0);
          detail = `${totalArea} sào`;
        } else {
          const totalKg = recs.reduce((s, r) => s + (r.totalKg ?? 0), 0);
          const totalBags = recs.reduce((s, r) => s + getRecordTotalBags(r), 0);
          const price = selectedPrice ?? 0;
          detail = totalKg > 0 || totalBags > 0
            ? `${totalKg} kg${totalBags > 0 ? ` · ${totalBags} ${t("bao_unit")}` : ""}${price > 0 ? ` · ${price.toLocaleString("vi-VN")} đ/kg` : ""}`
            : "";
        }
        result.push({ jobType: jt, label: getJobDisplayLabel(jt), income, days: recs.length, detail });
      }
    }
    return result;
  }, [combineMode.jobs, attendance, allRecords, workerId, gardenOwnerId, selectedPrice, adminSalary, overtimeRate]);

  const totalIncome = breakdown.reduce((s, b) => s + b.income, 0);
  const totalDays = breakdown.reduce((s, b) => s + b.days, 0);

  return (
    <div className="p-4 space-y-4 pb-28 md:p-6 md:max-w-2xl md:mx-auto">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[28px] font-black tracking-tight leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("combine_section")}</h2>
      </div>

      {/* Worker / Garden selectors */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => setShowPageWorkerPicker(true)}
          className="flex items-center gap-2.5 rounded-[24px] px-3.5 py-3 text-left active:scale-[0.98] transition-transform"
          style={{ backgroundColor: CN.surface }}
        >
          <PastelAvatar name={getWorkerName(workerId)} size={36} />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold leading-none mb-1" style={{ color: CN.secondary }}>{t("worker_picker")}</p>
            <p className="text-sm font-extrabold truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getWorkerName(workerId)}</p>
          </div>
        </button>
        <button
          onClick={() => setShowPageOwnerPicker(true)}
          className="flex items-center gap-2.5 rounded-[24px] px-3.5 py-3 text-left active:scale-[0.98] transition-transform"
          style={{ backgroundColor: CN.surface }}
        >
          <PastelAvatar name={getOwnerName(gardenOwnerId)} size={36} />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold leading-none mb-1" style={{ color: CN.secondary }}>{t("owner_picker")}</p>
            <p className="text-sm font-extrabold truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getOwnerName(gardenOwnerId)}</p>
          </div>
        </button>
      </div>

      {/* Worker picker sheet */}
      <AnimatePresence>
        {showPageWorkerPicker && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowPageWorkerPicker(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md rounded-t-[30px] z-50 p-5 pb-8"
              style={{ backgroundColor: CN.surface, boxShadow: CN.dockShadow }}
            >
              <div className="w-10 h-1 rounded-full mx-auto mb-3" style={{ backgroundColor: CN.well }} />
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-black text-lg" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("pick_worker")}</h3>
                <button onClick={() => setShowPageWorkerPicker(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ backgroundColor: CN.well, color: CN.text }}><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {(workers as any[])?.map((w: any) => (
                  <button key={w.id} onClick={() => { setWorkerId(w.id); setShowPageWorkerPicker(false); }}
                    className="w-full flex items-center gap-3 text-left px-4 py-3 rounded-[20px] font-bold transition-colors"
                    style={workerId === w.id ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded } : { backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    <PastelAvatar name={w.name} size={28} />
                    <span className="truncate">{w.name}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Garden picker sheet */}
      <AnimatePresence>
        {showPageOwnerPicker && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowPageOwnerPicker(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md rounded-t-[30px] z-50 p-5 pb-8"
              style={{ backgroundColor: CN.surface, boxShadow: CN.dockShadow }}
            >
              <div className="w-10 h-1 rounded-full mx-auto mb-3" style={{ backgroundColor: CN.well }} />
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-black text-lg" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("pick_garden")}</h3>
                <button onClick={() => setShowPageOwnerPicker(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ backgroundColor: CN.well, color: CN.text }}><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {(gardenOwners as any[])?.map((g: any) => (
                  <button key={g.id} onClick={() => { setGardenOwnerId(g.id); setShowPageOwnerPicker(false); }}
                    className="w-full flex items-center gap-3 text-left px-4 py-3 rounded-[20px] font-bold transition-colors"
                    style={gardenOwnerId === g.id ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded } : { backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    <PastelAvatar name={g.name} size={28} />
                    <span className="truncate">{g.name}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Total income hero — Corner Nook Ink card */}
      <motion.div
        initial={{ scale: 0.97, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="rounded-[30px] p-6 relative overflow-hidden"
        style={{ backgroundColor: CN.ink, color: CN.surface }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold opacity-70 mb-1" style={{ fontFamily: CN.fontRounded }}>{t("combine_section")}</p>
            <div className="text-[48px] font-black tracking-tight leading-none tabular-nums" style={{ fontFamily: CN.fontRounded }}>
              {totalDays} <span className="text-xl font-bold opacity-60">{t("days_unit")}</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: CN.accent, color: CN.surface }}>
            <IcoDollar className="w-6 h-6" />
          </div>
        </div>
        <div className="mt-4 pt-4" style={{ borderTop: "1px solid color-mix(in srgb, var(--cn-surface) 14%, transparent)" }}>
          <p className="text-xs font-semibold opacity-65 mb-0.5">{t("total_income")}</p>
          <p className="text-[30px] font-black leading-tight tabular-nums" style={{ fontFamily: CN.fontRounded }}>
            {Math.round(totalIncome).toLocaleString("vi-VN")} đ
          </p>
        </div>
      </motion.div>

      {/* Breakdown by job type */}
      <div className="space-y-2.5">
        <p className="text-xs font-bold px-1" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>{t("day_detail")}</p>
        {breakdown.length === 0 ? (
          <div className="rounded-[28px] p-8 text-center" style={{ backgroundColor: CN.surface }}>
            <p className="text-sm font-semibold" style={{ color: CN.secondary }}>{t("no_data")}</p>
          </div>
        ) : (
          breakdown.map((b, idx) => (
            <motion.div
              key={b.jobType}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="rounded-[26px] px-5 py-4"
              style={{ backgroundColor: CN.surface }}
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className={cn("flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full", getJobBadgeStyleT(b.jobType))}>
                      {b.jobType === "hai_ca_phe" && <IcoCaPheLogo className="w-3.5 h-3.5 shrink-0" />}
                      {b.jobType === "hai_tieu" && <IcoTieuLogo className="w-3.5 h-3.5 shrink-0" />}
                      {b.label}
                    </span>
                  </div>
                  <p className="text-xs font-bold tabular-nums" style={{ color: CN.secondary }}>{b.days} {t("days_unit")}</p>
                  {b.detail && (
                    <p className="text-xs mt-1 font-medium" style={{ color: CN.tertiary }}>{b.detail}</p>
                  )}
                </div>
                <p
                  className="text-lg font-black tabular-nums shrink-0"
                  style={{ color: b.income > 0 ? CN.ink : CN.tertiary, fontFamily: CN.fontRounded }}
                >
                  {b.income > 0 ? `${Math.round(b.income).toLocaleString("vi-VN")} đ` : "—"}
                </p>
              </div>
            </motion.div>
          ))
        )}

        {breakdown.length > 0 && (
          <div className="rounded-[26px] px-5 py-4 flex justify-between items-center" style={{ backgroundColor: CN.well }}>
            <span className="font-extrabold text-sm" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("tong_label")}</span>
            <span className="text-xl font-black tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
              {Math.round(totalIncome).toLocaleString("vi-VN")} đ
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function HaiKhoanTotals() {
  const { workerId, gardenOwnerId, setWorkerId, setGardenOwnerId, selectedPrice, jobType } = useAppState();
  const { data: gardenOwners, isFetched: gardensFetched } = useGetGardenOwners();
  const { data: workers, isFetched: workersFetched } = useGetWorkers();
  const { attendance, adminSalary, overtimeRate, periods } = useLamCong();
  const t = useT();
  const { preset } = useUITheme();
  const isCustomJob = jobType !== null && jobType !== "hai_ca_phe" && jobType !== "hai_tieu" && jobType !== "lam_cong";
  const isHarvestJob = jobType === "hai_ca_phe" || jobType === "hai_tieu";
  const calcType = isCustomJob && jobType ? _getCalcTypeForJob(jobType) : undefined;
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showTotalIncome, setShowTotalIncome] = useState(false);
  const [divideBy, setDivideBy] = useState<number | null>(null);
  const [showCustomDivide, setShowCustomDivide] = useState(false);
  const [customDivideInput, setCustomDivideInput] = useState("");
  const [showDeductDialog, setShowDeductDialog] = useState(false);
  const [selectedDeductIds, setSelectedDeductIds] = useState<Set<string>>(new Set());
  const [showDayDeductDialog, setShowDayDeductDialog] = useState(false);
  const [deductedDayKeys, setDeductedDayKeys] = useState<Set<string>>(new Set());
  const [deductedSecondaryKeys, setDeductedSecondaryKeys] = useState<Set<string>>(new Set());
  const [deductedOvertimeKeys, setDeductedOvertimeKeys] = useState<Set<string>>(new Set());
  const [customDayAmounts, setCustomDayAmounts] = useState<Record<string, string>>({});
  const [customAmountDialogKey, setCustomAmountDialogKey] = useState<string | null>(null);
  const [tempCustomAmount, setTempCustomAmount] = useState<string>("");
  const [showPrintDialog, setShowPrintDialog] = useState(false);
  const [printWorkerId, setPrintWorkerId] = useState<number | null>(workerId);
  const [printOwnerId, setPrintOwnerId] = useState<number | null>(gardenOwnerId);
  const [showWorkerPicker, setShowWorkerPicker] = useState(false);
  const [showOwnerPicker, setShowOwnerPicker] = useState(false);
  const [showPageWorkerPicker, setShowPageWorkerPicker] = useState(false);
  const [showPageOwnerPicker, setShowPageOwnerPicker] = useState(false);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [showStatsDialog, setShowStatsDialog] = useState(false);
  const [showHistoryDialog, setShowHistoryDialog] = useState(false);
  const [showRankingDialog, setShowRankingDialog] = useState(false);
  const [rankingJobFilter, setRankingJobFilter] = useState<"hai_ca_phe" | "hai_tieu" | "lam_cong">("hai_ca_phe");
  const [rankingOwnerId, setRankingOwnerId] = useState<number | null>(null);
  const [showReconcileDialog, setShowReconcileDialog] = useState(false);
  const [reconcileOwnerId, setReconcileOwnerId] = useState<number | null>(null);
  const [reconcileWorkerId, setReconcileWorkerId] = useState<number | null>(null);
  const [reconcileMode, setReconcileMode] = useState<"kg" | "columns">("kg");
  const [showReconcileOwnerPicker, setShowReconcileOwnerPicker] = useState(false);
  const [showReconcileWorkerPicker, setShowReconcileWorkerPicker] = useState(false);

  const { allRecords: allDbRecords } = useLocalData();

  // Sync print pair with global state changes and reset deductions
  useEffect(() => { setPrintWorkerId(workerId); }, [workerId]);
  useEffect(() => {
    setPrintOwnerId(gardenOwnerId);
    setSelectedDeductIds(new Set());
    const key = gardenOwnerId && workerId
      ? dayDeductKeys.forJob(jobType ?? "hai_ca_phe", gardenOwnerId, workerId)
      : null;
    if (!key) { setDeductedDayKeys(new Set()); setDeductedSecondaryKeys(new Set()); setDeductedOvertimeKeys(new Set()); setCustomDayAmounts({}); return; }
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const { dayKeys = [], secKeys = [], otKeys = [], customAmounts = {} } = JSON.parse(saved);
        setDeductedDayKeys(new Set(dayKeys));
        setDeductedSecondaryKeys(new Set(secKeys));
        setDeductedOvertimeKeys(new Set(otKeys));
        setCustomDayAmounts(customAmounts);
      } else { setDeductedDayKeys(new Set()); setDeductedSecondaryKeys(new Set()); setDeductedOvertimeKeys(new Set()); setCustomDayAmounts({}); }
    } catch { setDeductedDayKeys(new Set()); setDeductedSecondaryKeys(new Set()); setDeductedOvertimeKeys(new Set()); setCustomDayAmounts({}); }
  }, [gardenOwnerId, workerId, jobType]);

  useEffect(() => {
    if (!gardenOwnerId || !workerId) return;
    const key = dayDeductKeys.forJob(jobType ?? "hai_ca_phe", gardenOwnerId, workerId);
    try {
      localStorage.setItem(key, JSON.stringify({
        dayKeys: Array.from(deductedDayKeys),
        secKeys: Array.from(deductedSecondaryKeys),
        otKeys: Array.from(deductedOvertimeKeys),
        customAmounts: customDayAmounts,
      }));
    } catch {}
  }, [gardenOwnerId, workerId, jobType, deductedDayKeys, deductedSecondaryKeys, deductedOvertimeKeys, customDayAmounts]);

  const showValidation = (msg: string) => {
    setValidationMsg(msg);
    setTimeout(() => setValidationMsg(null), 2500);
  };

  const { data: rawRecords, isLoading } = useGetRecords(
    { workerId: workerId ?? undefined, gardenOwnerId: gardenOwnerId ?? undefined, jobType, calcType: isCustomJob ? (calcType ?? null) : undefined },
    { query: { enabled: !!workerId && !!gardenOwnerId } }
  );

  // Synthesize records for làm chung co-workers who appear in ho sessions but have no saved record.
  // This handles historical data saved before the per-worker upsert fix.
  const allPeriodRecords = useMemo(() => {
    if (!workerId || !gardenOwnerId || !jobType || !_isHoLike(calcType)) return rawRecords;
    const prefix = `${_hoLikePrefix(calcType)}_session_${jobType}_`;
    const synth: any[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const date = key.slice(prefix.length);
      try {
        const session: { workerIds?: number[]; gardenId?: number } = JSON.parse(localStorage.getItem(key) || "{}");
        if (!Array.isArray(session.workerIds) || !session.workerIds.includes(workerId)) continue;
        if (session.gardenId !== gardenOwnerId) continue;
        // Only synthesize if there is no real DB record for this date
        const hasReal = (rawRecords as any[] | undefined)?.some((r: any) => r.date === date);
        if (hasReal) continue;
        const groupKey = [...session.workerIds].sort((a, b) => a - b).join('-');
        const countKey = `${_hoLikePrefix(calcType)}_count_${jobType}_${groupKey}_${date}`;
        const hoData: _KhoanExtra = JSON.parse(localStorage.getItem(countKey) || "{}");
        const hc = hoData.holeCount ?? 0;
        if (hc === 0) continue;
        synth.push({
          id: `synth_${workerId}_${date}`,
          workerId,
          gardenOwnerId,
          date,
          jobType,
          columns: [[hc]],
          totalKg: hc,
          worker: (workers as any[])?.find((w: any) => w.id === workerId) ?? null,
          gardenOwner: (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId) ?? null,
          createdAt: date,
          updatedAt: date,
          _isSynth: true,
        });
      } catch { /* ignore */ }
    }
    if (synth.length === 0) return rawRecords;
    return [...(rawRecords as any[] ?? []), ...synth];
  }, [rawRecords, workerId, gardenOwnerId, jobType, calcType, workers, gardenOwners]);

  const [selectedPeriodId, setSelectedPeriodId] = useState<string | "current">("current");
  useEffect(() => {
    setSelectedPeriodId("current");
  }, [workerId, gardenOwnerId, jobType]);
  const records = useMemo(() => {
    if (periods.length === 0) return allPeriodRecords;
    const period = selectedPeriodId === "current"
      ? null
      : periods.find(p => p.id === selectedPeriodId);
    const lastEnd = periods[periods.length - 1]?.endDate;
    return allPeriodRecords.filter(r => {
      if (period) return r.date >= period.startDate && r.date <= period.endDate;
      return !lastEnd || r.date > lastEnd;
    });
  }, [allPeriodRecords, periods, selectedPeriodId]);

  const getWorkerName = (id: number | null) =>
    (workers as any[])?.find((w: any) => w.id === id)?.name || (id ? `${t("worker_label")} #${id}` : t("not_selected"));
  const getOwnerName = (id: number | null) =>
    (gardenOwners as any[])?.find((g: any) => g.id === id)?.name || (id ? `${t("garden_label")} #${id}` : t("not_selected"));

  const advanceItems = loadAdvancesItemsForPair(printOwnerId, printWorkerId);
  const getItemShare = (item: AdvanceItem) =>
    item.sharedWorkerIds && item.sharedWorkerIds.length > 1
      ? Math.round(item.price / item.sharedWorkerIds.length)
      : item.price;
  const advancesTotal = advanceItems
    .filter(i => selectedDeductIds.has(i.id))
    .reduce((s, i) => s + getItemShare(i), 0);

  const toggleDeductItem = (id: string) =>
    setSelectedDeductIds(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const toggleAllDeduct = () =>
    setSelectedDeductIds(selectedDeductIds.size === advanceItems.length ? new Set() : new Set(advanceItems.map(i => i.id)));

  const price = selectedPrice ?? 0;
  const grandTotal = records?.reduce((sum: number, r: any) => sum + r.totalKg, 0) ?? 0;
  const grandTotalBags = (!_isHoLike(calcType) && calcType !== "sao_hecta")
    ? (records?.reduce((sum: number, r: any) => sum + getRecordTotalBags(r), 0) ?? 0)
    : 0;
  const grossKhoanIncome = useMemo(() => {
    if (!records) return 0;
    return (records as any[]).reduce((sum, r) => sum + _getRecordDayIncome(r, calcType, price), 0);
  }, [records, calcType, price]);

  const khoanBreakdownStats = useMemo(() => {
    if (!records || !calcType) return null;
    if (_isHoLike(calcType)) {
      let totalHoles = 0, totalGross = 0, maxWorkers = 0;
      const priceMap = new Map<number, { days: number; count: number }>();
      for (const r of records as any[]) {
        const ex = _loadKhoanExtra(r.jobType, r.workerId, r.gardenOwnerId, r.date, calcType);
        const hc = ex.holeCount ?? r.totalKg ?? 0;
        const pph = ex.pricePerHole ?? 0;
        const wc = (ex as any).workerIds?.length || ex.workerCount || 1;
        totalHoles += hc;
        totalGross += hc * pph * 1000;
        if (wc > maxWorkers) maxWorkers = wc;
        if (pph > 0) {
          const prev = priceMap.get(pph) ?? { days: 0, count: 0 };
          priceMap.set(pph, { days: prev.days + 1, count: prev.count + hc });
        }
      }
      const workerCount = maxWorkers || 1;
      const priceBreakdown = [...priceMap.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([price, v]) => ({ price, days: v.days, count: v.count }));
      return { type: "ho" as const, totalHoles, priceBreakdown, totalGross, workerCount };
    }
    if (calcType === "sao_hecta") {
      let totalGross = 0, maxWorkers = 0;
      for (const r of records as any[]) {
        const ex = _loadKhoanExtra(r.jobType, r.workerId, r.gardenOwnerId, r.date, calcType);
        const p = ex.pricePerArea ?? price;
        const wc = ex.workerCount ?? 1;
        totalGross += p > 0 ? p * 1000 : 0;
        if (wc > maxWorkers) maxWorkers = wc;
      }
      return { type: "sao_hecta" as const, totalGross, workerCount: maxWorkers || 1 };
    }
    return null;
  }, [records, calcType, price]);
  const secJobByDate = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getSecondaryJob>>();
    if (!workerId || !gardenOwnerId || !records) return map;
    for (const r of records as any[]) {
      const sec = r.jobType ? getSecondaryJob(workerId, gardenOwnerId, r.date, r.jobType) : null;
      if (sec) map.set(r.date, sec);
    }
    return map;
  }, [records, workerId, gardenOwnerId]);
  const secTotalIncome = useMemo(() => {
    let sum = 0;
    secJobByDate.forEach(sec => {
      if (!sec || sec.price === null) return;
      sum += calcSecondaryTotal(sec.columns) * (sec.price ?? 0) * 1000;
    });
    return sum;
  }, [secJobByDate]);

  const secTotalKg = useMemo(() => {
    let kg = 0;
    secJobByDate.forEach(sec => {
      if (!sec || sec.price === null) return;
      kg += calcSecondaryTotal(sec.columns);
    });
    return kg;
  }, [secJobByDate]);

  const secAvgPrice = useMemo(() => {
    if (secTotalKg === 0) return null;
    const prices = new Set<number>();
    secJobByDate.forEach(sec => {
      if (sec && sec.price !== null) prices.add(sec.price ?? 0);
    });
    if (prices.size === 1) return [...prices][0];
    return null;
  }, [secJobByDate, secTotalKg]);

  // ── Ranking data computation ────────────────────────────
  const rankingData = useMemo(() => {
    if (!showRankingDialog) return [];
    const uid = (() => { try { return localStorage.getItem("pephan_current_uid") || "guest"; } catch { return "guest"; } })();
    const workerList = (workers as any[]) ?? [];
    if (rankingJobFilter === "lam_cong") {
      return workerList.map(w => {
        const wid = w.id.toString();
        let att: Record<string, any> = {};
        try { att = JSON.parse(localStorage.getItem(`pephan_lc_attendance_${uid}_${wid}`) || "{}"); } catch {}
        const salary = parseInt(localStorage.getItem(`pephan_lc_salary_${uid}_${wid}`) || "200", 10);
        const otRate = parseInt(localStorage.getItem(`pephan_lc_ot_${uid}_${wid}`) || "0", 10);
        const days = Object.values(att).filter((d: any) => d.present || d.status === "worked").length;
        const otDays = Object.values(att).filter((d: any) => d.overtime).length;
        const income = days * salary * 1000 + otDays * otRate * 1000;
        return { workerId: w.id, workerName: w.name, totalKg: days, income, hasData: days > 0, price: null as number | null };
      }).filter(r => r.hasData).sort((a, b) => b.income - a.income);
    }
    const isCustom = jobType !== null && jobType !== "hai_ca_phe" && jobType !== "hai_tieu" && jobType !== "lam_cong";
    const jt = isCustom ? (jobType ?? rankingJobFilter) : rankingJobFilter;
    const filtered = allDbRecords.filter(r => {
      const rjt = r.jobType || "hai_ca_phe";
      return rjt === jt && (!rankingOwnerId || r.gardenOwnerId === rankingOwnerId) && (!isCustom || (r.calcType ?? null) === (calcType ?? null));
    });
    const byWorker = new Map<number, { totalKg: number; income: number | null }>();
    for (const r of filtered) {
      const prev = byWorker.get(r.workerId) ?? { totalKg: 0, income: null };
      if (isCustom && (_isHoLike(calcType) || calcType === "sao_hecta")) {
        const recIncome = _getRecordDayIncome(r, calcType, 0);
        byWorker.set(r.workerId, { totalKg: prev.totalKg + r.totalKg, income: (prev.income ?? 0) + recIncome });
      } else {
        byWorker.set(r.workerId, { totalKg: prev.totalKg + r.totalKg, income: null });
      }
    }
    return Array.from(byWorker.entries()).map(([wId, agg]) => {
      const workerName = workerList.find((w: any) => w.id === wId)?.name || `#${wId}`;
      if (_isHoLike(calcType) || calcType === "sao_hecta") {
        return { workerId: wId, workerName, totalKg: agg.totalKg, income: agg.income, price: null as number | null, hasData: true };
      }
      const priceStr = (() => { try { return localStorage.getItem(`pephan_price_${uid}_${wId}`); } catch { return null; } })();
      const p = priceStr ? parseFloat(priceStr) : null;
      return { workerId: wId, workerName, totalKg: agg.totalKg, income: p !== null ? agg.totalKg * p * 1000 : null, price: p, hasData: true };
    }).sort((a, b) => (b.income ?? -1) - (a.income ?? -1));
  }, [showRankingDialog, rankingJobFilter, rankingOwnerId, allDbRecords, workers, jobType, calcType]);

  // ── Reconcile data computation ───────────────────────────
  const reconcileData = useMemo(() => {
    if (!showReconcileDialog || !reconcileOwnerId || !reconcileWorkerId) return [] as typeof allDbRecords;
    const jt = jobType || "hai_ca_phe";
    const isCustomRec = jobType !== null && jobType !== "hai_ca_phe" && jobType !== "hai_tieu" && jobType !== "lam_cong";
    return allDbRecords
      .filter(r => r.gardenOwnerId === reconcileOwnerId && r.workerId === reconcileWorkerId && (r.jobType || "hai_ca_phe") === jt && (!isCustomRec || (r.calcType ?? null) === (calcType ?? null)))
      .slice().sort((a, b) => a.date.localeCompare(b.date));
  }, [showReconcileDialog, reconcileOwnerId, reconcileWorkerId, allDbRecords, jobType]);

  const reconcileColTotals = useMemo(() => {
    const totals: number[] = [];
    for (const r of reconcileData) {
      r.columns.forEach((col: number[], gorngIdx: number) => {
        const colSum = col.reduce((s, v) => s + (v || 0), 0);
        totals[gorngIdx] = (totals[gorngIdx] || 0) + colSum;
      });
    }
    return totals;
  }, [reconcileData]);

  // Hái ngày income: attendance entries tagged with this harvest jobType (or matching garden name)
  const activeGardenName = (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId)?.name ?? null;
  const khoanDates = useMemo(() => new Set((records as any[] ?? []).map((r: any) => r.date)), [records]);
  const ngayWorkedEntries = useMemo(() => {
    return Object.entries(attendance).filter(([d, v]) => {
      if (khoanDates.has(d) || v.status !== "worked") return false;
      // Only include records explicitly tagged with this harvest jobType
      return v.jobType === jobType;
    });
  }, [attendance, khoanDates, jobType, activeGardenName]);
  const ngayTotalIncome = useMemo(() => {
    return ngayWorkedEntries.reduce((sum, [date, entry]) => {
      const wc = entry.workerCount ?? 1;
      const daySalary = entry.adminSalarySnapshot ?? adminSalary;
      const dayOtRate = entry.overtimeRateSnapshot ?? overtimeRate;
      const inc = calcSlotsTotalIncome(date, wc, daySalary, dayOtRate) ||
        calcDayIncome(daySalary, dayOtRate, entry.overtimeHours, entry.customHours) * wc;
      return sum + inc;
    }, 0);
  }, [ngayWorkedEntries, adminSalary, overtimeRate]);

  const sortedRecords = records ? [...records].sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()) : [];

  const getCustomEffective = (key: string, computedIncome: number) => {
    const customK = customDayAmounts[key];
    if (customK !== undefined && customK.trim() !== "") {
      const parsed = parseFloat(customK);
      if (!isNaN(parsed) && parsed > 0) return Math.min(parsed * 1000, computedIncome);
    }
    return computedIncome;
  };

  // Day-deduct: income of days user marked as already paid
  const dayDeductTotal = useMemo(() => {
    let total = 0;
    for (const r of sortedRecords as any[]) {
      if (deductedDayKeys.has(r.date)) {
        const dayIncome = _getRecordDayIncome(r, calcType, price);
        const secJob = secJobByDate.get(r.date);
        const secKg = secJob ? calcSecondaryTotal(secJob.columns) : 0;
        const secDayIncome = deductedSecondaryKeys.has(r.date) && secJob && secJob.price !== null
          ? secKg * (secJob.price ?? 0) * 1000 : 0;
        const computedIncome = dayIncome + secDayIncome;
        const customK = customDayAmounts[r.date];
        const effectiveIncome = customK !== undefined && customK.trim() !== "" && !isNaN(parseFloat(customK)) && parseFloat(customK) > 0
          ? Math.min(parseFloat(customK) * 1000, computedIncome) : computedIncome;
        total += effectiveIncome;
      }
    }
    for (const [date, entry] of ngayWorkedEntries) {
      const key = `ngay_${date}`;
      if (deductedDayKeys.has(key)) {
        const wc = entry.workerCount ?? 1;
        const daySalary = (entry as any).adminSalarySnapshot ?? adminSalary;
        const dayOtRate = (entry as any).overtimeRateSnapshot ?? overtimeRate;
        const slotsTotal = calcSlotsTotalIncome(date, wc, daySalary, dayOtRate);
        let computedIncome: number;
        if (slotsTotal > 0) {
          computedIncome = slotsTotal;
        } else {
          const baseIncome = entry.customHours !== undefined
            ? (daySalary / 8) * entry.customHours * 1000 * wc
            : daySalary * 1000 * wc;
          const otIncome = !entry.customHours && deductedOvertimeKeys.has(key)
            ? (dayOtRate * (entry.overtimeHours ?? 0) * 1000 * wc) : 0;
          computedIncome = baseIncome + otIncome;
        }
        const customK = customDayAmounts[key];
        const effectiveIncome = customK !== undefined && customK.trim() !== "" && !isNaN(parseFloat(customK)) && parseFloat(customK) > 0
          ? Math.min(parseFloat(customK) * 1000, computedIncome) : computedIncome;
        total += effectiveIncome;
      }
    }
    return total;
  }, [deductedDayKeys, deductedSecondaryKeys, deductedOvertimeKeys, sortedRecords, price, secJobByDate, ngayWorkedEntries, adminSalary, overtimeRate, customDayAmounts]);

  // Deducted day items for display in amber card
  const deductedDayItems = useMemo(() => {
    const items: { key: string; label: string; income: number; originalIncome: number; isNgay: boolean }[] = [];
    for (const r of sortedRecords as any[]) {
      if (deductedDayKeys.has(r.date)) {
        const dayIncome = _getRecordDayIncome(r, calcType, price);
        const secJob = secJobByDate.get(r.date);
        const secKg = secJob ? calcSecondaryTotal(secJob.columns) : 0;
        const secDayIncome = deductedSecondaryKeys.has(r.date) && secJob && secJob.price !== null
          ? secKg * (secJob.price ?? 0) * 1000 : 0;
        const computedIncome = dayIncome + secDayIncome;
        items.push({ key: r.date, label: format(parseISO(r.date), "dd/MM/yyyy"), income: getCustomEffective(r.date, computedIncome), originalIncome: computedIncome, isNgay: false });
      }
    }
    for (const [date, entry] of ngayWorkedEntries) {
      const key = `ngay_${date}`;
      if (deductedDayKeys.has(key)) {
        const wc = entry.workerCount ?? 1;
        const daySalary = (entry as any).adminSalarySnapshot ?? adminSalary;
        const dayOtRate = (entry as any).overtimeRateSnapshot ?? overtimeRate;
        const slotsTotal = calcSlotsTotalIncome(date, wc, daySalary, dayOtRate);
        let computedIncome: number;
        if (slotsTotal > 0) {
          computedIncome = slotsTotal;
        } else {
          const baseIncome = entry.customHours !== undefined
            ? (daySalary / 8) * entry.customHours * 1000 * wc
            : daySalary * 1000 * wc;
          const otIncome = !entry.customHours && deductedOvertimeKeys.has(key)
            ? (dayOtRate * (entry.overtimeHours ?? 0) * 1000 * wc) : 0;
          computedIncome = baseIncome + otIncome;
        }
        items.push({ key, label: format(parseISO(date), "dd/MM/yyyy"), income: getCustomEffective(key, computedIncome), originalIncome: computedIncome, isNgay: true });
      }
    }
    return items;
  }, [deductedDayKeys, deductedSecondaryKeys, deductedOvertimeKeys, sortedRecords, price, secJobByDate, ngayWorkedEntries, adminSalary, overtimeRate, customDayAmounts]);

  // Total overtime income across all ngay entries (for display in amber card)
  const ngayOvertimeTotal = useMemo(() => {
    return ngayWorkedEntries.reduce((sum, [date, entry]) => {
      const wc = entry.workerCount ?? 1;
      const dayOtRate = (entry as any).overtimeRateSnapshot ?? overtimeRate;
      const slotsTotal = calcSlotsTotalIncome(date, wc, 1, dayOtRate);
      if (slotsTotal > 0) return sum;
      return sum + (entry.overtimeHours ?? 0) * dayOtRate * 1000 * wc;
    }, 0);
  }, [ngayWorkedEntries, overtimeRate]);

  const grossIncome = grossKhoanIncome + secTotalIncome + ngayTotalIncome;
  const totalDeductions = advancesTotal + dayDeductTotal;
  const netIncome = totalDeductions > 0 ? Math.max(0, grossIncome - totalDeductions) : grossIncome;
  const displayIncome = divideBy ? Math.round(netIncome / divideBy) : netIncome;

  const handlePrint = () => {
    if (!workersFetched || !gardensFetched) { showValidation(t("val_loading")); return; }
    if (!printWorkerId || !(workers as any[])?.find((w: any) => w.id === printWorkerId)) { showValidation(t("val_need_worker_hai")); return; }
    if (!printOwnerId || !(gardenOwners as any[])?.find((g: any) => g.id === printOwnerId)) { showValidation(t("val_need_garden")); return; }
    if (!price && !_isHoLike(calcType) && calcType !== "sao_hecta") { showValidation(t("val_need_price")); return; }
    const workerName = getWorkerName(printWorkerId);
    const ownerName = getOwnerName(printOwnerId);
    const jobLabel = getJobDisplayLabel(jobType);
    const rows = sortedRecords.map((r: any) => {
      const dateStr = format(parseISO(r.date), "dd/MM/yyyy");
      const dayIncome = _getRecordDayIncome(r, calcType, price);
      const secJob = secJobByDate.get(r.date);
      const secKg = secJob ? calcSecondaryTotal(secJob.columns) : 0;
      const secIncome = secJob && secJob.price !== null ? secKg * (secJob.price ?? 0) * 1000 : 0;
      const secRow = secIncome > 0
        ? `<tr style="background:#f5f3ff">
            <td style="font-size:11px;color:#7c3aed">${dateStr} (${secJob?.name || "Việc phụ"})</td>
            <td style="font-size:11px">${secKg.toLocaleString("vi-VN")} kg</td>
            <td style="font-size:11px">${secJob?.price} nghìn/kg</td>
            <td style="font-size:11px;color:#7c3aed">+${secIncome.toLocaleString("vi-VN")} đ</td>
          </tr>`
        : "";
      const _viUnit = calcType === "bao" ? "bao" : calcType === "san_luong_kg" ? "kg" : "hố";
      const quantityDisplay = _isHoLike(calcType)
        ? (() => { const ex = _loadKhoanExtra(r.jobType, r.workerId, r.gardenOwnerId, r.date, calcType); return `${(ex.holeCount ?? r.totalKg).toLocaleString("vi-VN")} ${_viUnit}`; })()
        : calcType === "sao_hecta"
          ? (() => { const ex = _loadKhoanExtra(r.jobType, r.workerId, r.gardenOwnerId, r.date, calcType); return `${(ex.areaValue ?? r.totalKg).toLocaleString("vi-VN")} sào`; })()
          : (() => { const bags = getRecordTotalBags(r); return `${r.totalKg.toLocaleString("vi-VN")} kg${bags > 0 ? ` (${bags.toLocaleString("vi-VN")} bao)` : ""}`; })();
      const priceDisplay = _isHoLike(calcType)
        ? (() => { const ex = _loadKhoanExtra(r.jobType, r.workerId, r.gardenOwnerId, r.date, calcType); return `${ex.pricePerHole ?? 0}k/${_viUnit}`; })()
        : calcType === "sao_hecta"
          ? (() => { const ex = _loadKhoanExtra(r.jobType, r.workerId, r.gardenOwnerId, r.date, calcType); return `${ex.pricePerArea ?? price}k/sào`; })()
          : `${price} nghìn/kg`;
      return `
        <tr>
          <td>${dateStr}</td>
          <td>${quantityDisplay}</td>
          <td>${priceDisplay}</td>
          <td>${dayIncome.toLocaleString("vi-VN")} đ</td>
        </tr>${secRow}`;
    }).join("");

    const deductRow = advancesTotal > 0
      ? `<tr style="color:#dc2626"><td colspan="3" style="text-align:right;font-style:italic">Trừ ứng tiền</td><td>-${advancesTotal.toLocaleString("vi-VN")} đ</td></tr>`
      : "";

    // — Secondary job section —
    const secDays = Array.from(secJobByDate.entries()).filter(([, sec]) => sec && sec.price !== null);
    const secSection = secDays.length > 0
      ? `<h3 style="margin-top:22px;margin-bottom:6px;font-size:13px;color:#7c3aed;border-bottom:1px solid #ede9fe;padding-bottom:4px">Việc phụ (${secDays.length} ngày) — Tổng: ${secTotalIncome.toLocaleString("vi-VN")} đ</h3>
  <table>
    <thead>
      <tr>
        <th>Ngày</th>
        <th>Tên việc phụ</th>
        <th>Số kg</th>
        <th>Đơn giá</th>
        <th>Thành tiền</th>
      </tr>
    </thead>
    <tbody>
      ${secDays.map(([date, sec]) => {
        const dateStr = format(parseISO(date), "dd/MM/yyyy");
        const kg = calcSecondaryTotal(sec!.columns);
        const inc = kg * (sec!.price ?? 0) * 1000;
        return `<tr>
          <td>${dateStr}</td>
          <td style="color:#7c3aed">${sec!.name || "Việc phụ"}</td>
          <td>${kg.toLocaleString("vi-VN")} kg</td>
          <td>${sec!.price} nghìn/kg</td>
          <td style="color:#7c3aed;font-weight:bold">+${inc.toLocaleString("vi-VN")} đ</td>
        </tr>`;
      }).join("")}
      <tr style="background:#f5f3ff">
        <td colspan="4" style="text-align:right;font-weight:bold">Tổng việc phụ</td>
        <td style="color:#7c3aed;font-weight:bold">+${secTotalIncome.toLocaleString("vi-VN")} đ</td>
      </tr>
    </tbody>
  </table>`
      : "";

    // — Hái ngày section —
    let ngaySummaryTotalOtHours = 0, ngaySummaryOtIncome = 0;
    let ngaySummaryHalfCount = 0, ngaySummaryHalfIncome = 0;
    let ngaySummaryCustomCount = 0, ngaySummaryCustomIncome = 0;

    const ngayRows = ngayWorkedEntries.length > 0
      ? ngayWorkedEntries.map(([date, entry]) => {
          const dateStr = format(parseISO(date), "dd/MM/yyyy");
          const wc = entry.workerCount ?? 1;
          const daySalary = (entry as any).adminSalarySnapshot ?? adminSalary;
          const dayOtRate = (entry as any).overtimeRateSnapshot ?? overtimeRate;
          const customH = (entry as any).customHours as number | undefined;
          const otHours = entry.overtimeHours ?? 0;
          const hasCustomSalary = (entry as any).adminSalarySnapshot !== undefined && (entry as any).adminSalarySnapshot !== adminSalary;
          const hasCustomOtRate = (entry as any).overtimeRateSnapshot !== undefined && (entry as any).overtimeRateSnapshot !== overtimeRate;

          const slotsTotal = calcSlotsTotalIncome(date, wc, daySalary, dayOtRate);
          let dayInc: number;
          let detailLines: string[] = [];

          if (slotsTotal > 0) {
            dayInc = slotsTotal;
            const groups = getSlotBreakdown(date, wc, daySalary, dayOtRate);
            groups.forEach(g => {
              if (g.hours < 8) {
                const label = g.hours === 4 ? "½ ngày (4h)" : `${g.hours}h tùy chỉnh`;
                detailLines.push(`${g.count} ${t("worker_unit_person")} × ${label} × ${daySalary}k → ${g.total.toLocaleString("vi-VN")} đ`);
                if (g.hours === 4) { ngaySummaryHalfCount += g.count; ngaySummaryHalfIncome += g.total; }
                else { ngaySummaryCustomCount += g.count; ngaySummaryCustomIncome += g.total; }
              } else if (g.overtimeHours > 0) {
                detailLines.push(`${g.count} ${t("worker_unit_person")} × ngày + ${t("ot_abbr")} ${g.overtimeHours}h × ${dayOtRate}k → ${g.total.toLocaleString("vi-VN")} đ`);
                ngaySummaryTotalOtHours += g.overtimeHours * g.count;
                ngaySummaryOtIncome += g.count * g.overtimeHours * dayOtRate * 1000;
              } else {
                detailLines.push(`${g.count} ${t("worker_unit_person")} × ngày đầy đủ × ${daySalary}k → ${g.total.toLocaleString("vi-VN")} đ`);
              }
            });
          } else if (customH !== undefined) {
            const inc = ((daySalary / 8) * customH * 1000) * wc;
            dayInc = inc;
            const label = customH === 4 ? "½ ngày (4h)" : `${customH}h tùy chỉnh`;
            detailLines.push(`${wc} ${t("worker_unit_person")} × ${label} × ${daySalary}k → ${inc.toLocaleString("vi-VN")} đ`);
            if (customH === 4) { ngaySummaryHalfCount += wc; ngaySummaryHalfIncome += inc; }
            else { ngaySummaryCustomCount += wc; ngaySummaryCustomIncome += inc; }
          } else {
            const baseInc = daySalary * 1000 * wc;
            const otInc = dayOtRate * otHours * 1000 * wc;
            dayInc = baseInc + otInc;
            detailLines.push(`${wc} ${t("worker_unit_person")} × ngày đầy đủ × ${daySalary}k → ${baseInc.toLocaleString("vi-VN")} đ`);
            if (otHours > 0) {
              detailLines.push(`${wc} ${t("worker_unit_person")} × ${t("ot_abbr")} ${otHours}h × ${dayOtRate}k → +${otInc.toLocaleString("vi-VN")} đ`);
              ngaySummaryTotalOtHours += otHours * wc;
              ngaySummaryOtIncome += otInc;
            }
          }

          const customTags = [
            hasCustomSalary ? `<span style="font-size:10px;background:#ede9fe;color:#7c3aed;padding:1px 5px;border-radius:4px;margin-left:3px">★ lương ${daySalary}k</span>` : "",
            hasCustomOtRate ? `<span style="font-size:10px;background:#ede9fe;color:#7c3aed;padding:1px 5px;border-radius:4px;margin-left:3px">${t("ot_abbr")} ${dayOtRate}k/h</span>` : "",
          ].join("");

          return `<tr>
            <td>${dateStr}${customTags}</td>
            <td>${wc} ${t("worker_unit_person")}</td>
            <td style="font-size:11px;text-align:left;line-height:1.6">${detailLines.join("<br>")}</td>
            <td style="font-weight:bold">${dayInc.toLocaleString("vi-VN")} đ</td>
          </tr>`;
        }).join("")
      : "";

    const ngaySummaryRows = [
      ngaySummaryOtIncome > 0 ? `<tr style="background:#fef3c7"><td colspan="2" style="text-align:right;font-style:italic">Tổng tăng ca (${ngaySummaryTotalOtHours}h)</td><td style="text-align:right;color:#d97706;font-weight:bold">+${ngaySummaryOtIncome.toLocaleString("vi-VN")} đ</td></tr>` : "",
      ngaySummaryHalfIncome > 0 ? `<tr style="background:#e0f2fe"><td colspan="2" style="text-align:right;font-style:italic">Tổng ½ ngày (${ngaySummaryHalfCount} lượt)</td><td style="text-align:right;color:#0369a1;font-weight:bold">${ngaySummaryHalfIncome.toLocaleString("vi-VN")} đ</td></tr>` : "",
      ngaySummaryCustomIncome > 0 ? `<tr style="background:#f0fdf4"><td colspan="2" style="text-align:right;font-style:italic">Tổng giờ tùy chỉnh (${ngaySummaryCustomCount} lượt)</td><td style="text-align:right;color:#16a34a;font-weight:bold">${ngaySummaryCustomIncome.toLocaleString("vi-VN")} đ</td></tr>` : "",
    ].join("");

    const ngaySection = ngayWorkedEntries.length > 0
      ? `<h3 style="margin-top:22px;margin-bottom:6px;font-size:13px;color:#0369a1;border-bottom:1px solid #bae6fd;padding-bottom:4px">Hái ngày (${ngayWorkedEntries.length} ngày)</h3>
  <table>
    <thead>
      <tr>
        <th>Ngày</th>
        <th>Nhân công</th>
        <th>Chi tiết</th>
        <th>Thành tiền</th>
      </tr>
    </thead>
    <tbody>
      ${ngayRows}
      ${ngaySummaryRows}
      <tr class="total-row">
        <td colspan="3" style="text-align:right">Tổng hái ngày</td>
        <td>${ngayTotalIncome.toLocaleString("vi-VN")} đ</td>
      </tr>
    </tbody>
  </table>`
      : "";

    const deductedDaysSection = deductedDayItems.length > 0
      ? `<h3 style="margin-top:22px;margin-bottom:6px;font-size:13px;color:#0369a1;border-bottom:1px solid #bae6fd;padding-bottom:4px">Ngày đã lấy tiền trước (${deductedDayItems.length} ngày)</h3>
  <table>
    <thead>
      <tr>
        <th>Ngày</th>
        <th>Loại</th>
        <th>Đã lấy</th>
        <th>Còn lại</th>
      </tr>
    </thead>
    <tbody>
      ${deductedDayItems.map(item => {
        const hasCustom = item.income < item.originalIncome;
        return `<tr>
          <td>${item.label}</td>
          <td>${item.isNgay ? (isCustomJob ? "Làm ngày" : "Hái ngày") : (isCustomJob ? "Làm khoán" : "Hái khoán")}</td>
          <td style="color:#0369a1;font-weight:bold">-${item.income.toLocaleString("vi-VN")} đ</td>
          <td>${hasCustom ? (item.originalIncome - item.income).toLocaleString("vi-VN") + " đ" : "–"}</td>
        </tr>`;
      }).join("")}
      <tr style="background:#e0f2fe">
        <td colspan="2" style="font-weight:bold;text-align:right">Tổng đã lấy</td>
        <td style="color:#0369a1;font-weight:bold">-${dayDeductTotal.toLocaleString("vi-VN")} đ</td>
        <td></td>
      </tr>
    </tbody>
  </table>`
      : "";

    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>Phiếu hái khoán – ${workerName}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 28px; font-size: 13px; color: #111; }
    h2 { text-align: center; font-size: 18px; margin-bottom: 4px; letter-spacing: 1px; }
    .subtitle { text-align: center; font-size: 12px; color: #555; margin-bottom: 18px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin-bottom: 18px; }
    .info-row { font-size: 12px; }
    .info-label { color: #666; }
    .info-val { font-weight: bold; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th { background: #f0fdf4; border: 1px solid #aaa; padding: 7px 10px; text-align: center; font-size: 12px; }
    td { border: 1px solid #aaa; padding: 6px 10px; text-align: center; font-size: 12px; }
    tr:nth-child(even) td { background: #f9fafb; }
    .total-row td { background: #fef3c7; font-weight: bold; font-size: 13px; }
    .net-row td { background: #065f46; color: white; font-weight: bold; font-size: 14px; }
    .footer { margin-top: 24px; display: flex; justify-content: space-between; font-size: 12px; color: #555; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <h2>${isCustomJob ? "PHIẾU THANH TOÁN LÀM KHOÁN" : "PHIẾU THANH TOÁN HÁI KHOÁN"}</h2>
  <p class="subtitle">${jobLabel}</p>
  <div class="info-grid">
    <div class="info-row"><span class="info-label">${isCustomJob ? "Tốp làm" : "Tốp hái"}: </span><span class="info-val">${workerName}</span></div>
    <div class="info-row"><span class="info-label">${isCustomJob ? "Chủ làm" : "Chủ vườn"}: </span><span class="info-val">${ownerName}</span></div>
    ${!_isHoLike(calcType) && calcType !== "sao_hecta" ? `<div class="info-row"><span class="info-label">Đơn giá: </span><span class="info-val">${price} nghìn/kg</span></div>` : ""}
    <div class="info-row"><span class="info-label">${isCustomJob ? "Ngày làm khoán" : "Ngày hái khoán"}: </span><span class="info-val">${sortedRecords.length} ngày</span></div>
    ${ngayWorkedEntries.length > 0 ? `<div class="info-row"><span class="info-label">${isCustomJob ? "Ngày làm ngày" : "Ngày hái ngày"}: </span><span class="info-val">${ngayWorkedEntries.length} ngày</span></div>` : ""}
    ${secDays.length > 0 ? `<div class="info-row"><span class="info-label">Ngày việc phụ: </span><span class="info-val">${secDays.length} ngày — ${secTotalIncome.toLocaleString("vi-VN")} đ</span></div>` : ""}
  </div>
  <table>
    <thead>
      <tr>
        <th>Ngày</th>
        <th>${_isHoLike(calcType) ? (calcType === "san_luong_kg" ? "Số kg sl" : calcType === "bao" ? "Số bao" : "Số hố") : calcType === "sao_hecta" ? "Số sào" : "Tổng kg"}</th>
        <th>Giá</th>
        <th>Thành tiền</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
    <tfoot>
      <tr class="total-row">
        <td colspan="2"><strong>Tổng cộng</strong></td>
        <td>${grandTotal.toLocaleString("vi-VN")} ${_isHoLike(calcType) ? (calcType === "bao" ? "bao" : calcType === "san_luong_kg" ? "kg" : "hố") : calcType === "sao_hecta" ? "sào" : "kg"}${grandTotalBags > 0 ? ` · ${grandTotalBags.toLocaleString("vi-VN")} bao` : ""}</td>
        <td>${grossKhoanIncome.toLocaleString("vi-VN")} đ</td>
      </tr>
      ${deductRow}
      <tr class="net-row">
        <td colspan="3"><strong>Thực nhận</strong></td>
        <td><strong>${netIncome.toLocaleString("vi-VN")} đ</strong></td>
      </tr>
    </tfoot>
  </table>
  ${secSection}
  ${ngaySection}
  ${deductedDaysSection}
  <div class="footer">
    <span>Ngày in: ${format(new Date(), "dd/MM/yyyy")}</span>
    <span>PEPHAN – Quản lý thu nhập</span>
  </div>
</body>
</html>`;

    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 400);
  };

  return (
    <div className="p-4 space-y-4 md:p-6 md:max-w-2xl md:mx-auto">
      <AnimatePresence>
        {validationMsg && (
          <motion.div
            key="val-toast-hk"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-32 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full text-sm font-bold flex items-center gap-2 whitespace-nowrap"
            style={{ backgroundColor: CN.ink, color: CN.surface, boxShadow: CN.dockShadow, fontFamily: CN.fontRounded }}
          >
            <IcoAlertCircle className="w-4 h-4 shrink-0" style={{ color: CN.accent }} />
            {validationMsg}
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex items-center justify-between px-1 gap-2">
        <h2 className="text-[28px] font-black tracking-tight leading-tight" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("totals_title")}</h2>
        {isCustomJob && jobType ? (
          <span
            className="flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full"
            style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
          >
            <IconKhoan className="w-3.5 h-3.5 shrink-0" />
            {getCustomJobListForTotals().find(j => j.key === jobType)?.label ?? jobType}
          </span>
        ) : (
          <JobTypeBadge jobType={jobType} />
        )}
      </div>

      {periods.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 hide-scrollbar">
          <button
            onClick={() => setSelectedPeriodId("current")}
            className="shrink-0 px-3.5 py-2 rounded-full text-xs font-extrabold transition-all"
            style={selectedPeriodId === "current"
              ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }
              : { backgroundColor: CN.surface, color: CN.secondary, fontFamily: CN.fontRounded }}
          >
            {t("current_period_label")}
          </button>
          {[...periods].reverse().map((p, index) => {
            const actualIndex = periods.length - 1 - index;
            return (
              <button
                key={p.id}
                onClick={() => setSelectedPeriodId(p.id)}
                className="shrink-0 px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition-all tabular-nums"
                style={selectedPeriodId === p.id
                  ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }
                  : { backgroundColor: CN.surface, color: CN.secondary, fontFamily: CN.fontRounded }}
              >
                {t("period_label")} {actualIndex + 1}: {p.startDate.slice(5).replace("-", "/")}–{p.endDate.slice(5).replace("-", "/")}
              </button>
            );
          })}
        </div>
      )}

      {/* Inline worker / garden selectors */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => setShowPageWorkerPicker(true)}
          className="flex items-center gap-2.5 rounded-[24px] px-3.5 py-3 text-left active:scale-[0.98] transition-transform"
          style={{ backgroundColor: CN.surface }}
        >
          <PastelAvatar name={getWorkerName(workerId)} size={36} />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold leading-none mb-1" style={{ color: CN.secondary }}>
              {calcType === "san_luong_kg" ? t("worker_label_khoan") : _isHoLike(calcType) ? t("doi_label") : calcType === "sao_hecta" ? t("doi_lam_label") : t(isCustomJob ? "worker_label_khoan" : "worker_label")}
            </p>
            <p className="text-sm font-extrabold truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getWorkerName(workerId)}</p>
          </div>
        </button>
        <button
          onClick={() => setShowPageOwnerPicker(true)}
          className="flex items-center gap-2.5 rounded-[24px] px-3.5 py-3 text-left active:scale-[0.98] transition-transform"
          style={{ backgroundColor: CN.surface }}
        >
          <PastelAvatar name={getOwnerName(gardenOwnerId)} size={36} />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold leading-none mb-1" style={{ color: CN.secondary }}>
              {_isHoLike(calcType) ? t("garden_label_lc") : calcType === "sao_hecta" ? t("lc_owner_fallback") : t("garden_label")}
            </p>
            <p className="text-sm font-extrabold truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{getOwnerName(gardenOwnerId)}</p>
          </div>
        </button>
      </div>

      {/* Page-level worker picker */}
      <AnimatePresence>
        {showPageWorkerPicker && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowPageWorkerPicker(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md rounded-t-[30px] z-50 p-5 pb-8"
              style={{ backgroundColor: CN.surface, boxShadow: CN.dockShadow }}
            >
              <div className="w-10 h-1 rounded-full mx-auto mb-3" style={{ backgroundColor: CN.well }} />
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-black text-lg" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("pick_worker")}</h3>
                <button onClick={() => setShowPageWorkerPicker(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ backgroundColor: CN.well, color: CN.text }}><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {(workers as any[])?.map((w: any) => (
                  <button key={w.id} onClick={() => { setWorkerId(w.id); setShowPageWorkerPicker(false); }}
                    className="w-full flex items-center gap-3 text-left px-4 py-3 rounded-[20px] font-bold transition-colors"
                    style={workerId === w.id ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded } : { backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    <PastelAvatar name={w.name} size={28} />
                    <span className="truncate">{w.name}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Page-level garden owner picker */}
      <AnimatePresence>
        {showPageOwnerPicker && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowPageOwnerPicker(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md rounded-t-[30px] z-50 p-5 pb-8"
              style={{ backgroundColor: CN.surface, boxShadow: CN.dockShadow }}
            >
              <div className="w-10 h-1 rounded-full mx-auto mb-3" style={{ backgroundColor: CN.well }} />
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-black text-lg" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("pick_garden")}</h3>
                <button onClick={() => setShowPageOwnerPicker(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ backgroundColor: CN.well, color: CN.text }}><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {(gardenOwners as any[])?.map((g: any) => (
                  <button key={g.id} onClick={() => { setGardenOwnerId(g.id); setShowPageOwnerPicker(false); }}
                    className="w-full flex items-center gap-3 text-left px-4 py-3 rounded-[20px] font-bold transition-colors"
                    style={gardenOwnerId === g.id ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded } : { backgroundColor: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    <PastelAvatar name={g.name} size={28} />
                    <span className="truncate">{g.name}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {(!workerId || !gardenOwnerId) ? (
        <div className="rounded-[30px] p-10 text-center" style={{ backgroundColor: CN.surface }}>
          <div className="w-14 h-14 rounded-full mx-auto mb-3 flex items-center justify-center" style={{ backgroundColor: CN.well }}>
            <Calculator className="w-7 h-7" style={{ color: CN.secondary }} />
          </div>
          <p className="text-sm font-semibold" style={{ color: CN.secondary }}>{t("warn_need_worker_hai")} & {t("warn_need_garden")}</p>
        </div>
      ) : isLoading ? (
        <div className="flex justify-center p-10">
          <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: CN.well, borderTopColor: CN.ink }}></div>
        </div>
      ) : (!records || records.length === 0) && ngayWorkedEntries.length === 0 ? (
        <div className="rounded-[30px] p-8 text-center" style={{ backgroundColor: CN.surface }}>
          <p className="text-sm font-semibold" style={{ color: CN.secondary }}>{t("no_data_totals")}</p>
        </div>
      ) : (<>

      {/* Corner Nook Ink Hero Card — Grand Total */}
      <motion.div
        initial={{ scale: 0.97, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="rounded-[30px] p-6 relative overflow-hidden"
        style={{ backgroundColor: CN.ink, color: CN.surface }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold opacity-70 mb-1" style={{ fontFamily: CN.fontRounded }}>
              {_isHoLike(calcType) ? t("total_ho_short") : calcType === "sao_hecta" ? t("total_sao_short") : t("total_kg_label")}
            </p>
            <div className="text-[48px] font-black tracking-tight leading-none tabular-nums" style={{ fontFamily: CN.fontRounded }}>
              {grandTotal.toLocaleString("vi-VN")}{" "}
              <span className="text-xl font-bold opacity-60">{_isHoLike(calcType) ? _getHoLikeUnit(calcType, t) : calcType === "sao_hecta" ? t("sao_unit") : "kg"}</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: CN.accent, color: CN.surface }}>
            <IcoScale className="w-6 h-6" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          {grandTotalBags > 0 && (
            <span
              className="text-xs font-extrabold px-3 py-1.5 rounded-full tabular-nums inline-flex items-center gap-1.5"
              style={{ backgroundColor: CN.accent, color: CN.surface, fontFamily: CN.fontRounded }}
            >
              {grandTotalBags.toLocaleString("vi-VN")} {t("bao_unit")}
            </span>
          )}
          <span
            className="text-xs font-bold px-3 py-1.5 rounded-full tabular-nums"
            style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 14%, transparent)", color: CN.surface, fontFamily: CN.fontRounded }}
          >
            {(records?.length ?? 0)} {t("days_unit")} {isCustomJob ? t("badge_lam_khoan") : t("badge_hai_khoan")}
          </span>
          {ngayWorkedEntries.length > 0 && (
            <span
              className="text-xs font-bold px-3 py-1.5 rounded-full tabular-nums"
              style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 14%, transparent)", color: CN.surface, fontFamily: CN.fontRounded }}
            >
              {ngayWorkedEntries.length} {t("days_unit")} {isCustomJob ? t("badge_lam_ngay") : t("badge_hai_ngay")}
            </span>
          )}
          {calcType === "sao_hecta" && khoanBreakdownStats?.type === "sao_hecta" && khoanBreakdownStats.workerCount > 1 && (
            <span
              className="text-xs font-bold px-3 py-1.5 rounded-full tabular-nums"
              style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 14%, transparent)", color: CN.surface, fontFamily: CN.fontRounded }}
            >
              {khoanBreakdownStats.workerCount} {t("n_workers_unit")}
            </span>
          )}
          {_isHoLike(calcType) && khoanBreakdownStats?.type === "ho" && khoanBreakdownStats.priceBreakdown.map(pb => (
            <span
              key={pb.price}
              className="text-xs font-bold px-3 py-1.5 rounded-full tabular-nums"
              style={{ backgroundColor: "color-mix(in srgb, var(--cn-surface) 14%, transparent)", color: CN.surface, fontFamily: CN.fontRounded }}
            >
              {pb.days} {t("days_unit")} · {pb.price}k/{_getHoLikeUnit(calcType, t)}
            </span>
          ))}
        </div>
      </motion.div>

      <motion.div initial={{ scale: 0.97, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.06 }}>
        <button
          onClick={() => setShowTotalIncome(!showTotalIncome)}
          className="w-full rounded-[30px] p-5 relative overflow-hidden flex justify-between items-start gap-3 text-left active:scale-[0.99] transition-transform"
          style={{ backgroundColor: CN.surface, color: CN.ink }}
        >
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-sm mb-1" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>{t("total_income_label")}</p>
            <AnimatePresence mode="wait">
              {showTotalIncome ? (
                <motion.div key="shown" initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}>
                  <p className="text-[30px] font-black leading-tight tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                    {displayIncome.toLocaleString("vi-VN")} đ
                  </p>
                  {advancesTotal > 0 && (
                    <p className="text-xs font-semibold tabular-nums mt-0.5" style={{ color: CN.tertiary }}>({(divideBy ? Math.round(grossIncome / divideBy) : grossIncome).toLocaleString("vi-VN")} đ)</p>
                  )}
                  <div className="mt-2.5 space-y-1">
                    {/* Hái khoán line */}
                    <p className="text-xs font-medium tabular-nums" style={{ color: CN.text }}>
                      {isCustomJob ? t("badge_lam_khoan") : t("badge_hai_khoan")}: {grandTotal.toLocaleString("vi-VN")} {_isHoLike(calcType) ? _getHoLikeUnit(calcType, t) : calcType === "sao_hecta" ? t("sao_unit") : "kg"}{grandTotalBags > 0 ? ` (${grandTotalBags.toLocaleString("vi-VN")} ${t("bao_unit")})` : ""} {!_isHoLike(calcType) && calcType !== "sao_hecta" ? `× ${price} ${t("price_unit")} ` : ""}= <strong>{grossKhoanIncome.toLocaleString("vi-VN")} đ</strong>{divideBy ? ` ÷ ${divideBy}` : ""}
                    </p>
                    {_isHoLike(calcType) && khoanBreakdownStats?.type === "ho" && khoanBreakdownStats.priceBreakdown.length > 0 && (
                      <>
                        {khoanBreakdownStats.priceBreakdown.map(pb => (
                          <p key={pb.price} className="text-xs tabular-nums" style={{ color: CN.secondary }}>
                            {pb.days} {t("days_unit")}: {pb.count.toLocaleString("vi-VN")} {_getHoLikeUnit(calcType, t)} × {pb.price}k = {(pb.count * pb.price * 1000).toLocaleString("vi-VN")} đ
                          </p>
                        ))}
                        {khoanBreakdownStats.workerCount > 1 && (
                          <p className="text-xs tabular-nums" style={{ color: CN.secondary }}>
                            ÷ {khoanBreakdownStats.workerCount} {t("worker_unit_person")} = {grossKhoanIncome.toLocaleString("vi-VN")} đ
                          </p>
                        )}
                      </>
                    )}
                    {calcType === "sao_hecta" && khoanBreakdownStats?.type === "sao_hecta" && khoanBreakdownStats.totalGross > 0 && (
                      <>
                        <p className="text-xs tabular-nums" style={{ color: CN.secondary }}>
                          {t("tong_label")}: {khoanBreakdownStats.totalGross.toLocaleString("vi-VN")} đ · {khoanBreakdownStats.workerCount} {t("worker_unit_person")}
                        </p>
                        {khoanBreakdownStats.workerCount > 1 && (
                          <p className="text-xs tabular-nums" style={{ color: CN.secondary }}>
                            {t("per_person_label")}: {grossKhoanIncome.toLocaleString("vi-VN")} đ
                          </p>
                        )}
                      </>
                    )}
                    {/* Hái ngày breakdown */}
                    {ngayWorkedEntries.length > 0 && (() => {
                      const sorted = [...ngayWorkedEntries].sort((a, b) => b[0].localeCompare(a[0]));
                      return (
                        <>
                          <p className="text-xs font-medium mt-1 tabular-nums" style={{ color: CN.text }}>
                            {isCustomJob ? t("badge_lam_ngay") : t("badge_hai_ngay")}: {ngayWorkedEntries.length} {t("days_unit")} = +{ngayTotalIncome.toLocaleString("vi-VN")} đ
                          </p>
                          {sorted.map(([date, entry]) => {
                            const wc = (entry as any).workerCount ?? 1;
                            const daySalary = (entry as any).adminSalarySnapshot ?? adminSalary;
                            const dayOtRate = (entry as any).overtimeRateSnapshot ?? overtimeRate;
                            const otHours = (entry as any).overtimeHours ?? 0;
                            const [, m, d] = date.split("-");
                            const slotsTotal = calcSlotsTotalIncome(date, wc, daySalary, dayOtRate);
                            const dayInc = slotsTotal || calcDayIncome(daySalary, dayOtRate, otHours, (entry as any).customHours) * wc;
                            return (
                              <p key={date} className="text-xs pl-2 tabular-nums" style={{ color: CN.secondary }}>
                                {d}/{m}: {t("salary_label")} {daySalary}k{otHours > 0 ? ` + ${t("overtime_label")} ${otHours}h×${dayOtRate}k` : ""}{wc > 1 ? ` ×${wc}` : ""} = {dayInc.toLocaleString("vi-VN")} đ
                              </p>
                            );
                          })}
                        </>
                      );
                    })()}
                    {/* Việc phụ — directly below Hái khoán */}
                    {secTotalIncome > 0 && (
                      <p className="text-xs flex items-center gap-1 tabular-nums" style={{ color: CN.text }}>
                        <Layers className="w-3 h-3 inline shrink-0" style={{ color: CN.accent }} />
                        {t("secondary_job_label")}: {secTotalKg.toLocaleString("vi-VN")} kg{secAvgPrice !== null ? ` × ${secAvgPrice} ${t("price_unit")}` : ""} = +{secTotalIncome.toLocaleString("vi-VN")} đ
                      </p>
                    )}
                    {advancesTotal > 0 && (
                      <p className="text-xs font-bold tabular-nums" style={{ color: CN.accent }}>{t("deducted_label")} -{advancesTotal.toLocaleString("vi-VN")} đ</p>
                    )}
                    {deductedDayItems.length > 0 && (
                      <div className="mt-2 space-y-1 pt-2" style={{ borderTop: `1px solid ${CN.hairline}` }}>
                        <div className="flex items-center gap-1 mb-1">
                          <span className="text-[11px] font-bold" style={{ color: CN.secondary }}>{t("deducted_days_header")}</span>
                          <span className="text-[11px]" style={{ color: CN.tertiary }}>{t("deducted_and")}</span>
                          <span className="text-[11px] font-bold" style={{ color: CN.secondary }}>{t("deducted_amount_header")}</span>
                        </div>
                        {deductedDayItems.map(item => {
                          const hasCustom = item.income < item.originalIncome;
                          const remaining = item.originalIncome - item.income;
                          return (
                            <p key={item.key} className="text-xs flex items-start gap-1.5 tabular-nums" style={{ color: CN.text }}>
                              <IconLich className="w-3 h-3 shrink-0 mt-0.5" style={{ color: CN.secondary }} />
                              <span>
                                {item.label}{item.isNgay ? ` (${isCustomJob ? t("badge_lam_ngay") : t("badge_hai_ngay")})` : ` (${isCustomJob ? t("badge_lam_khoan") : t("badge_hai_khoan")})`}: <strong>-{item.income.toLocaleString("vi-VN")} đ</strong>
                                {hasCustom && (
                                  <span style={{ color: CN.secondary }}> · {t("deducted_remaining")} {remaining.toLocaleString("vi-VN")} đ <span className="opacity-70">({t("deducted_original")}: {item.originalIncome.toLocaleString("vi-VN")} đ)</span></span>
                                )}
                              </span>
                            </p>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.div>
              ) : (
                <motion.p
                  key="hidden"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-xl font-black"
                  style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                >
                  {t("tap_to_reveal")}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
          <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: CN.well, color: CN.ink }}>
            <IcoDollar className="w-5 h-5" />
          </div>
        </button>
        {/* Divide buttons – hidden for "tính hố/bao/sl_kg" (workers set per-entry) */}
      {!_isHoLike(calcType) && (
        <div className="flex gap-2 mt-2.5">
          {[2, 3, 4].map(n => (
            <button
              key={n}
              onClick={() => { setDivideBy(divideBy === n ? null : n); setShowCustomDivide(false); setCustomDivideInput(""); }}
              className="flex-1 py-2.5 rounded-full text-sm font-extrabold transition-all tabular-nums active:scale-95"
              style={divideBy === n
                ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }
                : { backgroundColor: CN.surface, color: CN.text, fontFamily: CN.fontRounded }}
            >÷ {n}</button>
          ))}
          {showCustomDivide ? (
            <input
              autoFocus
              type="number"
              inputMode="numeric"
              min={2}
              value={customDivideInput}
              onChange={e => setCustomDivideInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter") {
                  const v = parseInt(customDivideInput);
                  if (v >= 2) { setDivideBy(v); setShowCustomDivide(false); setCustomDivideInput(""); }
                }
                if (e.key === "Escape") { setShowCustomDivide(false); setCustomDivideInput(""); }
              }}
              onBlur={() => {
                const v = parseInt(customDivideInput);
                if (v >= 2) setDivideBy(v);
                setShowCustomDivide(false); setCustomDivideInput("");
              }}
              placeholder="?"
              className="flex-1 py-2.5 rounded-full text-sm font-black text-center outline-none tabular-nums"
              style={{ backgroundColor: CN.surface, color: CN.ink, boxShadow: `0 0 0 2px ${CN.ink}`, fontFamily: CN.fontRounded }}
            />
          ) : (
            <button
              onClick={() => { setShowCustomDivide(true); setCustomDivideInput(""); }}
              className="flex-1 py-2.5 rounded-full text-sm font-extrabold transition-all active:scale-95"
              style={divideBy && ![2,3,4].includes(divideBy)
                ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }
                : { backgroundColor: CN.surface, color: CN.text, fontFamily: CN.fontRounded }}
            >
              {divideBy && ![2,3,4].includes(divideBy) ? `÷ ${divideBy}` : "+"}
            </button>
          )}
          {calcType !== "sao_hecta" && (
          <button
            onClick={() => setShowHistoryDialog(true)}
            className={cn(
              "px-3 py-2 rounded-xl text-sm font-bold transition-colors flex items-center gap-0.5 shrink-0",
              deductedDayItems.length > 0
                ? "bg-sky-100 text-sky-700 hover:bg-sky-200"
                : "bg-gray-100 text-gray-400 hover:bg-gray-200"
            )}
          >
            <IcoDollar className="w-3.5 h-3.5" />
            <IconLich className="w-3.5 h-3.5" />
            {deductedDayItems.length > 0 && <span className="text-[11px] font-bold text-sky-600 ml-0.5">{deductedDayItems.length}</span>}
          </button>
          )}
        </div>
      )}
      </motion.div>

      {/* Print + Stats + Ranking + Reconcile + deduct buttons row */}
      <div className="flex gap-2">
        <div className="grid grid-cols-2 gap-2 shrink-0">
          {calcType !== "bao" && (
          <button
            onClick={() => setShowPrintDialog(true)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full font-extrabold text-xs transition-transform active:scale-95"
            style={{ backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }}
          >
            <IcoPrint className="w-3.5 h-3.5" />
            {t("print_btn")}
          </button>
          )}
          <button
            onClick={() => setShowStatsDialog(true)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full font-extrabold text-xs transition-transform active:scale-95"
            style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
          >
            <IconTinhTong className="w-3.5 h-3.5" />
            {t("stats_btn")}
          </button>
          {(!_isHoLike(calcType) && calcType !== "sao_hecta") && (
          <button
            onClick={() => setShowRankingDialog(true)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full font-extrabold text-xs transition-transform active:scale-95"
            style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
          >
            <IcoTrophy className="w-3.5 h-3.5" style={{ color: CN.accent }} />
            {t("ranking_btn")}
          </button>
          )}
          {(!isCustomJob || (!_isHoLike(calcType) && calcType !== "sao_hecta")) && (
          <button
            onClick={() => { setReconcileOwnerId(gardenOwnerId); setReconcileWorkerId(workerId); setShowReconcileDialog(true); }}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full font-extrabold text-xs transition-transform active:scale-95"
            style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
          >
            <IcoScale className="w-3.5 h-3.5" />
            {t("reconcile_btn")}
          </button>
          )}
        </div>
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          {/* Trừ ngày làm */}
          {calcType !== "sao_hecta" && (
          <button
            onClick={() => setShowDayDeductDialog(true)}
            className="flex items-center gap-2 w-full min-w-0 rounded-[20px] px-3.5 py-2.5 active:scale-[0.98] transition-transform overflow-hidden"
            style={{ backgroundColor: CN.surface }}
          >
            <IconLich className="w-4 h-4 shrink-0" style={{ color: CN.ink }} />
            <span className="text-xs font-bold truncate min-w-0" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("deduct_day_btn")}</span>
            <span className="ml-auto shrink-0 flex items-center gap-1">
              {deductedDayKeys.size > 0
                ? <span className="text-xs font-extrabold whitespace-nowrap tabular-nums" style={{ color: CN.accent }}>-{dayDeductTotal.toLocaleString("vi-VN")} đ</span>
                : <span className="text-xs font-semibold tabular-nums" style={{ color: CN.tertiary }}>{deductedDayKeys.size === 0 ? `${(sortedRecords as any[]).length + ngayWorkedEntries.length}` : ""}</span>
              }
              <ChevronRight className="w-4 h-4" style={{ color: CN.tertiary }} />
            </span>
          </button>
          )}
          {/* Trừ ứng tiền */}
          {calcType !== "sao_hecta" && (
          <button
            onClick={() => setShowDeductDialog(true)}
            className="flex items-center gap-2 w-full min-w-0 rounded-[20px] px-3.5 py-2.5 active:scale-[0.98] transition-transform overflow-hidden"
            style={{ backgroundColor: CN.surface }}
          >
            <IcoCart className="w-4 h-4 shrink-0" style={{ color: CN.accent }} />
            <span className="text-xs font-bold truncate min-w-0" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("deduct_btn")}</span>
            <span className="ml-auto shrink-0 flex items-center gap-1">
              {selectedDeductIds.size > 0
                ? <span className="text-xs font-extrabold tabular-nums" style={{ color: CN.accent }}>-{advancesTotal.toLocaleString("vi-VN")} đ</span>
                : advanceItems.length > 0
                  ? <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ backgroundColor: CN.accentSoft, color: CN.accent }}>{advanceItems.length} {t("adv_count_found")}</span>
                  : <span className="text-xs" style={{ color: CN.tertiary }}>{t("no_advances")}</span>
              }
              <ChevronRight className="w-4 h-4" style={{ color: CN.tertiary }} />
            </span>
          </button>
          )}
        </div>
      </div>

      {/* History Dialog */}
      <AnimatePresence>
        {showHistoryDialog && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowHistoryDialog(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-10"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <IconLich className="w-5 h-5 text-sky-500" />
                  {t("deducted_days_header")}
                </h3>
                <button onClick={() => setShowHistoryDialog(false)} className="p-2 rounded-full hover:bg-gray-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {deductedDayItems.length === 0 ? (
                <div className="py-10 text-center text-gray-400">
                  <IconLich className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{t("no_day_deduct_items")}</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[55vh] overflow-y-auto">
                  {deductedDayItems.map(item => {
                    const hasCustom = item.income < item.originalIncome;
                    return (
                      <div key={item.key} className="flex items-center justify-between gap-2 bg-[var(--cn-well)] rounded-[22px] px-4 py-3 border border-sky-100">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-800">{item.label}</p>
                            <p className="text-[11px] text-gray-400">{item.isNgay ? (isCustomJob ? t("badge_lam_ngay") : t("badge_hai_ngay")) : (isCustomJob ? t("badge_lam_khoan") : t("badge_hai_khoan"))}</p>
                            {hasCustom && <p className="text-[11px] text-gray-400">{t("deducted_original")}: {item.originalIncome.toLocaleString("vi-VN")} đ</p>}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-sky-600">-{item.income.toLocaleString("vi-VN")} đ</p>
                          {hasCustom && <p className="text-[11px] text-emerald-500">{t("deducted_remaining")}: {(item.originalIncome - item.income).toLocaleString("vi-VN")} đ</p>}
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex justify-between items-center px-4 py-3 bg-[var(--cn-well)] rounded-[22px] mt-2">
                    <span className="text-sm font-bold text-sky-700">{t("total_deduct")} ({deductedDayItems.length} {t("days_unit")})</span>
                    <span className="text-sm font-bold text-sky-700">-{dayDeductTotal.toLocaleString("vi-VN")} đ</span>
                  </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Stats Dialog */}
      <AnimatePresence>
        {showStatsDialog && (
          <StatsDialog
            onClose={() => setShowStatsDialog(false)}
            workers={(workers as any[]) ?? []}
            gardenOwners={(gardenOwners as any[]) ?? []}
            price={price}
            t={t}
            jobType={jobType}
            ngayTotalIncome={ngayTotalIncome}
            ngayDays={ngayWorkedEntries.length}
            ngayOvertimeTotal={ngayOvertimeTotal}
            initialWorkerId={workerId}
            initialGardenOwnerId={gardenOwnerId}
          />
        )}
      </AnimatePresence>

      {/* Ranking Dialog */}
      <AnimatePresence>
        {showRankingDialog && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowRankingDialog(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-10 max-h-[85vh] flex flex-col"
            >
              <div className="flex justify-between items-center mb-3 shrink-0">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <IcoTrophy className="w-5 h-5 text-amber-500" />
                  {t("ranking_title")}
                </h3>
                <button
                  onClick={() => setShowRankingDialog(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: CN.well, color: CN.text }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {!isCustomJob && (
                <div className="flex gap-2 mb-3 shrink-0">
                  {(["hai_ca_phe", "hai_tieu"] as const).map(jt => (
                    <button
                      key={jt}
                      onClick={() => setRankingJobFilter(jt)}
                      className="flex-1 px-3 py-2 rounded-full text-xs font-extrabold transition-colors"
                      style={rankingJobFilter === jt
                        ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }
                        : { backgroundColor: CN.well, color: CN.secondary, fontFamily: CN.fontRounded }}
                    >
                      {jt === "hai_ca_phe" ? t("ranking_job_ca_phe") : t("ranking_job_tieu")}
                    </button>
                  ))}
                </div>
              )}
              {rankingJobFilter !== "lam_cong" && (
                <div className="flex gap-2 mb-3 shrink-0 flex-wrap">
                  <button
                    onClick={() => setRankingOwnerId(null)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-colors"
                    style={rankingOwnerId === null
                      ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }
                      : { backgroundColor: CN.well, color: CN.secondary, fontFamily: CN.fontRounded }}
                  >
                    {t("ranking_all_owners")}
                  </button>
                  {(gardenOwners as any[])?.map((g: any) => (
                    <button
                      key={g.id}
                      onClick={() => setRankingOwnerId(g.id)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-colors"
                      style={rankingOwnerId === g.id
                        ? { backgroundColor: CN.ink, color: CN.surface, fontFamily: CN.fontRounded }
                        : { backgroundColor: CN.well, color: CN.secondary, fontFamily: CN.fontRounded }}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex-1 overflow-y-auto space-y-2.5">
                {rankingData.length === 0 ? (
                  <div className="py-10 text-center" style={{ color: CN.tertiary }}>
                    <IcoTrophy className="w-10 h-10 mx-auto mb-2 opacity-40" />
                    <p className="text-sm font-semibold">{t("ranking_no_data")}</p>
                  </div>
                ) : (() => {
                  const maxKg = Math.max(...rankingData.map(d => d.totalKg), 1);
                  return rankingData.map((item, idx) => {
                    const pct = Math.max(8, Math.round((item.totalKg / maxKg) * 100));
                    const isLeader = idx === 0;
                    return (
                      <div
                        key={item.workerId}
                        className="px-4 py-3.5 rounded-[24px] space-y-2"
                        style={{ backgroundColor: CN.well }}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 tabular-nums"
                            style={isLeader
                              ? { backgroundColor: CN.accent, color: CN.surface, fontFamily: CN.fontRounded }
                              : { backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
                          >
                            {idx + 1}
                          </span>
                          <PastelAvatar name={item.workerName} size={32} />
                          <div className="flex-1 min-w-0">
                            <p className="font-extrabold text-sm truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{item.workerName}</p>
                            <p className="text-xs font-semibold tabular-nums" style={{ color: CN.secondary }}>
                              {item.totalKg} {rankingJobFilter === "lam_cong" ? t("ranking_days_unit") : _isHoLike(calcType) ? _getHoLikeUnit(calcType, t) : calcType === "sao_hecta" ? t("sao_unit") : "kg"}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            {item.income !== null && item.income > 0 ? (
                              <p className="font-black text-sm tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{item.income.toLocaleString("vi-VN")} đ</p>
                            ) : (
                              <p className="text-xs italic" style={{ color: CN.tertiary }}>{t("ranking_no_price")}</p>
                            )}
                          </div>
                        </div>
                        <div className="h-2.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: CN.surface }}>
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: isLeader ? CN.accent : CN.ink,
                            }}
                          />
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Reconcile Dialog */}
      <AnimatePresence>
        {showReconcileDialog && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowReconcileDialog(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-10 max-h-[85vh] flex flex-col"
            >
              <div className="flex justify-between items-center mb-3 shrink-0">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <IcoScale className="w-5 h-5 text-teal-500" />
                  {t("reconcile_title")}
                </h3>
                <button onClick={() => setShowReconcileDialog(false)} className="p-2 rounded-full hover:bg-gray-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-2 mb-3 shrink-0">
                {/* Owner picker */}
                <button
                  onClick={() => { setShowReconcileOwnerPicker(p => !p); setShowReconcileWorkerPicker(false); }}
                  className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors",
                    showReconcileOwnerPicker ? "bg-amber-50 border-amber-300" : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                  )}
                >
                  <IconThemChu size={20} />
                  <div className="flex-1 text-left min-w-0">
                    <p className="text-xs text-gray-500 font-medium">{t("garden_label")}</p>
                    <p className="font-bold text-gray-800 text-sm truncate">
                      {reconcileOwnerId ? (gardenOwners as any[])?.find((g: any) => g.id === reconcileOwnerId)?.name ?? t("reconcile_pick_owner") : t("reconcile_pick_owner")}
                    </p>
                  </div>
                  <ChevronRight className={cn("w-4 h-4 text-gray-400 transition-transform shrink-0", showReconcileOwnerPicker && "rotate-90")} />
                </button>
                <AnimatePresence>
                  {showReconcileOwnerPicker && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="space-y-1 pl-2 max-h-40 overflow-y-auto">
                        {(gardenOwners as any[])?.map((g: any) => (
                          <button key={g.id} onClick={() => { setReconcileOwnerId(g.id); setShowReconcileOwnerPicker(false); }}
                            className={cn("w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                              reconcileOwnerId === g.id ? "bg-amber-100 text-amber-700" : "hover:bg-gray-100 text-gray-700"
                            )}>{g.name}</button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Worker picker */}
                <button
                  onClick={() => { setShowReconcileWorkerPicker(p => !p); setShowReconcileOwnerPicker(false); }}
                  className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors",
                    showReconcileWorkerPicker ? "bg-emerald-50 border-emerald-300" : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                  )}
                >
                  <IconNguoi className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1 text-left min-w-0">
                    <p className="text-xs text-gray-500 font-medium">{t("worker_picker")}</p>
                    <p className="font-bold text-gray-800 text-sm truncate">
                      {reconcileWorkerId ? (workers as any[])?.find((w: any) => w.id === reconcileWorkerId)?.name ?? t("reconcile_pick_worker") : t("reconcile_pick_worker")}
                    </p>
                  </div>
                  <ChevronRight className={cn("w-4 h-4 text-gray-400 transition-transform shrink-0", showReconcileWorkerPicker && "rotate-90")} />
                </button>
                <AnimatePresence>
                  {showReconcileWorkerPicker && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="space-y-1 pl-2 max-h-40 overflow-y-auto">
                        {(workers as any[])?.map((w: any) => (
                          <button key={w.id} onClick={() => { setReconcileWorkerId(w.id); setShowReconcileWorkerPicker(false); }}
                            className={cn("w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                              reconcileWorkerId === w.id ? "bg-emerald-100 text-emerald-700" : "hover:bg-gray-100 text-gray-700"
                            )}>{w.name}</button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="flex bg-gray-100 rounded-xl p-1 mb-3 shrink-0">
                <button onClick={() => setReconcileMode("columns")}
                  className={cn("flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                    reconcileMode === "columns" ? "bg-white text-teal-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
                  )}>
                  {t("reconcile_mode_cols")}
                </button>
                <button onClick={() => setReconcileMode("kg")}
                  className={cn("flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                    reconcileMode === "kg" ? "bg-white text-teal-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
                  )}>
                  {t("reconcile_mode_kg")}
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {(!reconcileOwnerId || !reconcileWorkerId) ? (
                  <div className="py-10 text-center text-gray-400">
                    <IcoScale className="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">{t("reconcile_pick_hint")}</p>
                  </div>
                ) : reconcileData.length === 0 ? (
                  <div className="py-10 text-center text-gray-400">
                    <IcoScale className="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">{t("reconcile_no_data")}</p>
                  </div>
                ) : reconcileMode === "kg" ? (
                  <div className="space-y-2">
                    {reconcileData.map(r => {
                      const colSums = r.columns.map((col: number[]) => col.reduce((s: number, v: number) => s + (v || 0), 0));
                      const recBags = getRecordTotalBags(r);
                      const hasMultipleCols = colSums.length > 1;
                      return (
                        <div key={r.id} className="flex items-center justify-between px-4 py-3 bg-white rounded-2xl border border-gray-100">
                          <span className="text-sm text-gray-700">{format(parseISO(r.date), "dd/MM/yyyy")}</span>
                          <span className="font-bold text-teal-600 text-sm text-right">
                            {hasMultipleCols
                              ? colSums.map((s: number, i: number) => (
                                  <span key={i}>{i > 0 && <span className="text-gray-400 font-normal mx-1">|</span>}{s}kg</span>
                                ))
                              : <>{r.totalKg} kg</>}
                            {recBags > 0 && <span className="ml-1.5 text-[11px] font-extrabold text-orange-600">({recBags} {t("bao_unit")})</span>}
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between px-4 py-3 bg-teal-50 rounded-2xl border border-teal-200 mt-1">
                      <span className="text-sm font-bold text-teal-700">{t("reconcile_total")}</span>
                      <span className="font-bold text-teal-700">
                        {reconcileData.reduce((s, r) => s + r.totalKg, 0)} kg
                        {(() => {
                          const tb = reconcileData.reduce((s, r) => s + getRecordTotalBags(r), 0);
                          return tb > 0 ? <span className="ml-1.5 text-orange-600">· {tb} {t("bao_unit")}</span> : null;
                        })()}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {reconcileData.map(r => (
                      <div key={r.id} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                        <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
                          <span className="text-sm font-semibold text-gray-700">{format(parseISO(r.date), "dd/MM/yyyy")}</span>
                          {getRecordTotalBags(r) > 0 && (
                            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full" style={{ backgroundColor: CN.accentSoft, color: CN.accent }}>
                              {getRecordTotalBags(r)} {t("bao_unit")}
                            </span>
                          )}
                        </div>
                        <div className="px-4 py-2 space-y-1.5">
                          {r.columns.map((col: number[], colIdx: number) => {
                            const cells = col.filter((v: number) => v != null && v !== 0);
                            const colSum = cells.reduce((s: number, v: number) => s + v, 0);
                            const colBag = Math.max(0, Math.floor(Number((r as any).colBags?.[colIdx]) || 0));
                            return (
                              <div key={colIdx} className="flex items-start gap-2">
                                <span className="text-xs text-gray-500 font-medium w-14 shrink-0 pt-0.5">{t("col_label")} {colIdx + 1}:</span>
                                <span className="text-sm font-bold text-teal-600 flex flex-wrap gap-x-1 items-center">
                                  {cells.length > 0
                                    ? <>
                                        {cells.map((v: number, vi: number) => (
                                          <span key={vi}>{vi > 0 && <span className="text-gray-300 font-normal">|</span>} {v}</span>
                                        ))}
                                        <span className="text-gray-400 font-normal mx-0.5">=</span>
                                        <span className="text-teal-700">{colSum}</span>
                                      </>
                                    : <span className="text-gray-300 font-normal">—</span>}
                                  {colBag > 0 && (
                                    <span className="ml-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: CN.accentSoft, color: CN.accent }}>
                                      {colBag} {t("bao_unit")}
                                    </span>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    {reconcileData.length > 0 && (
                      <div className="flex items-center justify-between px-4 py-3 bg-teal-50 rounded-2xl border border-teal-200 mt-1">
                        <span className="text-sm font-bold text-teal-700">{t("reconcile_total")}</span>
                        <span className="font-bold text-teal-700">
                          {reconcileData.reduce((s, r) => s + r.totalKg, 0)} kg
                          {(() => {
                            const tb = reconcileData.reduce((s, r) => s + getRecordTotalBags(r), 0);
                            return tb > 0 ? <span className="ml-1.5 text-orange-600">· {tb} {t("bao_unit")}</span> : null;
                          })()}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Deduct Dialog (HaiKhoan) */}
      <AnimatePresence>
        {showDeductDialog && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowDeductDialog(false)} className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-8"
            >
              <div className="flex justify-between items-center mb-1">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <CheckSquare className="w-5 h-5 text-rose-500" />
                  {t("pick_deduct_title")}
                </h3>
                <button onClick={() => setShowDeductDialog(false)} className="p-2 rounded-full hover:bg-gray-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-gray-400 mb-4">{t("pick_deduct_hint")}</p>
              {advanceItems.length === 0 ? (
                <div className="py-8 text-center text-gray-400">
                  <IcoCart className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">{t("no_advance_items")}</p>
                </div>
              ) : (
                <>
                  <button onClick={toggleAllDeduct}
                    className="w-full flex items-center gap-2 px-3 py-2 mb-3 bg-gray-50 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    {selectedDeductIds.size === advanceItems.length
                      ? <CheckSquare className="w-4 h-4 text-rose-500" />
                      : <Square className="w-4 h-4 text-gray-400" />}
                    {selectedDeductIds.size === advanceItems.length ? t("deselect_all") : t("select_all")}
                  </button>
                  <div className="space-y-2 max-h-52 overflow-y-auto">
                    {advanceItems.map(item => {
                      const checked = selectedDeductIds.has(item.id);
                      const shareCount = item.sharedWorkerIds?.length ?? 1;
                      const shareAmt = shareCount > 1 ? Math.round(item.price / shareCount) : item.price;
                      return (
                        <button key={item.id} onClick={() => toggleDeductItem(item.id)}
                          className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-all text-left",
                            checked ? "bg-rose-50 border-rose-200" : "bg-white border-gray-100 hover:bg-gray-50"
                          )}
                        >
                          {checked ? <CheckSquare className="w-5 h-5 text-rose-500 shrink-0" /> : <Square className="w-5 h-5 text-gray-300 shrink-0" />}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-semibold text-gray-800 text-sm truncate">{item.name}{item.quantity > 1 ? ` ×${item.quantity}` : ""}</p>
                              {shareCount > 1 && <span className="text-[10px] bg-purple-100 text-purple-600 font-bold px-1.5 py-0.5 rounded-full shrink-0">÷{shareCount}</span>}
                            </div>
                            <p className="text-xs text-gray-400">{item.date}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className={cn("font-bold whitespace-nowrap text-sm", checked ? "text-rose-600" : "text-gray-700")}>
                              {(shareAmt / 1000).toLocaleString("vi-VN")}k
                            </p>
                            {shareCount > 1 && <p className="text-[10px] text-gray-400 line-through">{(item.price / 1000).toLocaleString("vi-VN")}k</p>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-4 bg-[var(--cn-accent-soft)] rounded-[22px] px-4 py-3 flex items-center justify-between">
                    <span className="font-semibold text-rose-700 text-sm">{t("total_deduct")} ({selectedDeductIds.size} {t("advances_count")})</span>
                    <span className="font-bold text-rose-600 text-lg">{advancesTotal.toLocaleString("vi-VN")} đ</span>
                  </div>
                </>
              )}
              <button onClick={() => setShowDeductDialog(false)}
                className="w-full mt-3 h-12 bg-[var(--cn-accent)] hover:opacity-90 text-[var(--cn-surface)] rounded-full font-bold transition-all"
              >{t("confirm_deduct")}</button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Day Deduct Dialog */}
      <AnimatePresence>
        {showDayDeductDialog && (() => {
          type DayDialogItem = {
            key: string; label: string; dayName: string; isNgay: boolean;
            baseIncome: number; secIncome: number; overtimeIncome: number;
            hasSlots: boolean; secJobName?: string; overtimeHours: number; otRate: number;
          };
          const allDayItems: DayDialogItem[] = [
            ...(sortedRecords as any[]).map((r: any) => {
              const baseIncome = _getRecordDayIncome(r, calcType, price);
              const secJob = secJobByDate.get(r.date);
              const secKg = secJob ? calcSecondaryTotal(secJob.columns) : 0;
              const secIncome = secJob && secJob.price !== null ? secKg * (secJob.price ?? 0) * 1000 : 0;
              return { key: r.date, label: format(parseISO(r.date), "dd/MM/yyyy"), dayName: getDayName(parseISO(r.date), t), isNgay: false, baseIncome, secIncome, overtimeIncome: 0, hasSlots: false, secJobName: secJob?.name ?? undefined, overtimeHours: 0, otRate: 0 };
            }),
            ...ngayWorkedEntries.map(([date, entry]) => {
              const wc = entry.workerCount ?? 1;
              const daySalary = (entry as any).adminSalarySnapshot ?? adminSalary;
              const dayOtRate = (entry as any).overtimeRateSnapshot ?? overtimeRate;
              const slotsTotal = calcSlotsTotalIncome(date, wc, daySalary, dayOtRate);
              const hasSlots = slotsTotal > 0;
              const baseIncome = hasSlots ? slotsTotal : (entry.customHours !== undefined ? (daySalary / 8) * entry.customHours * 1000 * wc : daySalary * 1000 * wc);
              const overtimeIncome = !hasSlots && !entry.customHours ? (dayOtRate * (entry.overtimeHours ?? 0) * 1000 * wc) : 0;
              return { key: `ngay_${date}`, label: format(parseISO(date), "dd/MM/yyyy"), dayName: getDayName(parseISO(date), t), isNgay: true, baseIncome, secIncome: 0, overtimeIncome, hasSlots, overtimeHours: entry.overtimeHours ?? 0, otRate: dayOtRate };
            }),
          ].sort((a, b) => b.label.localeCompare(a.label));
          const toggleDayItem = (key: string) => {
            setDeductedDayKeys(prev => {
              const s = new Set(prev);
              if (s.has(key)) {
                s.delete(key);
                setDeductedSecondaryKeys(p => { const s2 = new Set(p); s2.delete(key); return s2; });
                setDeductedOvertimeKeys(p => { const s2 = new Set(p); s2.delete(key); return s2; });
              } else { s.add(key); }
              return s;
            });
          };
          const toggleSecondary = (e: React.MouseEvent, key: string) => { e.stopPropagation(); setDeductedSecondaryKeys(prev => { const s = new Set(prev); s.has(key) ? s.delete(key) : s.add(key); return s; }); };
          const toggleOt = (e: React.MouseEvent, key: string) => { e.stopPropagation(); setDeductedOvertimeKeys(prev => { const s = new Set(prev); s.has(key) ? s.delete(key) : s.add(key); return s; }); };
          const toggleAllDays = () => {
            if (deductedDayKeys.size === allDayItems.length) { setDeductedDayKeys(new Set()); setDeductedSecondaryKeys(new Set()); setDeductedOvertimeKeys(new Set()); setCustomDayAmounts({}); }
            else { setDeductedDayKeys(new Set(allDayItems.map(i => i.key))); }
          };
          const selectedDayTotal = allDayItems.reduce((sum, item) => {
            if (!deductedDayKeys.has(item.key)) return sum;
            const computedIncome = item.baseIncome + (deductedSecondaryKeys.has(item.key) ? item.secIncome : 0) + (deductedOvertimeKeys.has(item.key) ? item.overtimeIncome : 0);
            const customK = customDayAmounts[item.key];
            const effectiveIncome = customK !== undefined && customK.trim() !== "" && !isNaN(parseFloat(customK)) && parseFloat(customK) > 0
              ? Math.min(parseFloat(customK) * 1000, computedIncome) : computedIncome;
            return sum + effectiveIncome;
          }, 0);
          return (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => setShowDayDeductDialog(false)} className="fixed inset-0 bg-black/40 z-40" />
              <motion.div
                initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-5 pb-8"
              >
                <div className="flex justify-between items-center mb-1">
                  <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                    <IconLich className="w-5 h-5 text-sky-500" />
                    {t("pick_day_deduct_title")}
                  </h3>
                  <button onClick={() => setShowDayDeductDialog(false)} className="p-2 rounded-full hover:bg-gray-100">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-xs text-gray-400 mb-4">{t("pick_day_deduct_hint")}</p>
                {allDayItems.length === 0 ? (
                  <div className="py-8 text-center text-gray-400">
                    <IconLich className="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">{t("no_day_deduct_items")}</p>
                  </div>
                ) : (
                  <>
                    <button onClick={toggleAllDays}
                      className="w-full flex items-center gap-2 px-3 py-2 mb-3 bg-gray-50 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
                    >
                      {deductedDayKeys.size === allDayItems.length
                        ? <CheckSquare className="w-4 h-4 text-sky-500" />
                        : <Square className="w-4 h-4 text-gray-400" />}
                      {deductedDayKeys.size === allDayItems.length ? t("deselect_all") : t("select_all")}
                    </button>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {allDayItems.map(item => {
                        const checked = deductedDayKeys.has(item.key);
                        const secChecked = deductedSecondaryKeys.has(item.key);
                        const otChecked = deductedOvertimeKeys.has(item.key);
                        const displayInc = item.baseIncome + (secChecked ? item.secIncome : 0) + (otChecked ? item.overtimeIncome : 0);
                        const customK = customDayAmounts[item.key] ?? "";
                        const customAmtVnd = customK.trim() !== "" && !isNaN(parseFloat(customK)) ? parseFloat(customK) * 1000 : null;
                        const effectiveDeduct = customAmtVnd !== null ? Math.min(customAmtVnd, displayInc) : displayInc;
                        const remainingVnd = displayInc - effectiveDeduct;
                        return (
                          <div key={item.key} className={cn("rounded-2xl border transition-all overflow-hidden", checked ? "bg-sky-50 border-sky-200" : "bg-white border-gray-100")}>
                            <button onClick={() => toggleDayItem(item.key)}
                              className="w-full flex items-center gap-3 px-4 py-3 text-left"
                            >
                              {checked ? <CheckSquare className="w-5 h-5 text-sky-500 shrink-0" /> : <Square className="w-5 h-5 text-gray-300 shrink-0" />}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-semibold text-gray-800 text-sm">{item.label}</p>
                                  <span className={cn("flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0",
                                    item.isNgay ? "bg-sky-100 text-sky-700" : "bg-emerald-100 text-emerald-700"
                                  )}>
                                    {item.isNgay ? <IconLich className="w-2.5 h-2.5 shrink-0" /> : <IconKhoan className="w-2.5 h-2.5 shrink-0" />}
                                    {item.isNgay ? (isCustomJob ? t("badge_lam_ngay") : t("badge_hai_ngay")) : (isCustomJob ? t("badge_lam_khoan") : t("badge_hai_khoan"))}
                                  </span>
                                </div>
                                <p className="text-xs text-gray-400 capitalize">{item.dayName}</p>
                              </div>
                              <p className={cn("font-bold whitespace-nowrap text-sm shrink-0", checked ? "text-sky-600" : "text-gray-700")}>
                                {displayInc.toLocaleString("vi-VN")} đ
                              </p>
                            </button>
                            {checked && (
                              <div className="px-4 pb-3 space-y-1.5">
                                {item.secIncome > 0 && (
                                  <button onClick={(e) => toggleSecondary(e, item.key)}
                                    className={cn("w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-all",
                                      secChecked ? "bg-emerald-100 text-emerald-700" : "bg-white border border-gray-200 text-gray-500 hover:bg-gray-50"
                                    )}
                                  >
                                    {secChecked ? <CheckSquare className="w-3.5 h-3.5 shrink-0" /> : <Square className="w-3.5 h-3.5 shrink-0" />}
                                    <span className="flex-1 text-left">{t("secondary_job_label")}</span>
                                    <span className="font-semibold">+{item.secIncome.toLocaleString("vi-VN")} đ</span>
                                  </button>
                                )}
                                {item.overtimeIncome > 0 && (
                                  <button onClick={(e) => toggleOt(e, item.key)}
                                    className={cn("w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-all",
                                      otChecked ? "bg-orange-100 text-orange-700" : "bg-white border border-gray-200 text-gray-500 hover:bg-gray-50"
                                    )}
                                  >
                                    {otChecked ? <CheckSquare className="w-3.5 h-3.5 shrink-0" /> : <Square className="w-3.5 h-3.5 shrink-0" />}
                                    <span className="flex-1 text-left">{t("overtime_btn")} ({item.overtimeHours}h × {item.otRate}k)</span>
                                    <span className="font-semibold">+{item.overtimeIncome.toLocaleString("vi-VN")} đ</span>
                                  </button>
                                )}
                                <button
                                  onClick={(e) => { e.stopPropagation(); setCustomAmountDialogKey(item.key); setTempCustomAmount(customK); }}
                                  className={cn("w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs border transition-all",
                                    customAmtVnd !== null ? "bg-sky-100 border-sky-300 text-sky-700" : "bg-white border-gray-200 text-gray-500 hover:bg-gray-50"
                                  )}
                                >
                                  <span className="flex items-center gap-1.5">
                                    <Pencil className="w-3 h-3 shrink-0" />
                                    {customAmtVnd !== null ? `${t("custom_amount_taken_label")}: ${customK}k` : t("custom_amount_placeholder")}
                                  </span>
                                  {customAmtVnd !== null && (
                                    <span className="font-semibold text-emerald-600 whitespace-nowrap">{t("custom_amount_remaining")} {remainingVnd.toLocaleString("vi-VN")} đ</span>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-4 bg-[var(--cn-well)] rounded-[22px] px-4 py-3 flex items-center justify-between">
                      <span className="font-semibold text-sky-700 text-sm">{t("total_deduct")} ({deductedDayKeys.size} {t("days_unit")})</span>
                      <span className="font-bold text-sky-600 text-lg">{selectedDayTotal.toLocaleString("vi-VN")} đ</span>
                    </div>
                  </>
                )}
                <button onClick={() => setShowDayDeductDialog(false)}
                  className="w-full mt-3 h-12 bg-[var(--cn-ink)] hover:opacity-90 text-[var(--cn-surface)] rounded-full font-bold transition-all"
                >{t("confirm_deduct")}</button>
              </motion.div>

              {/* Custom amount popup */}
              <AnimatePresence>
                {customAmountDialogKey !== null && (() => {
                  const dialogItem = allDayItems.find(i => i.key === customAmountDialogKey);
                  if (!dialogItem) return null;
                  const secCheckedDialog = deductedSecondaryKeys.has(customAmountDialogKey);
                  const otCheckedDialog = deductedOvertimeKeys.has(customAmountDialogKey);
                  const maxInc = dialogItem.baseIncome + (secCheckedDialog ? dialogItem.secIncome : 0) + (otCheckedDialog ? dialogItem.overtimeIncome : 0);
                  const tempVnd = tempCustomAmount.trim() !== "" && !isNaN(parseFloat(tempCustomAmount)) ? parseFloat(tempCustomAmount) * 1000 : null;
                  const tempEffective = tempVnd !== null ? Math.min(tempVnd, maxInc) : maxInc;
                  const tempRemaining = maxInc - tempEffective;
                  return (
                    <>
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        onClick={() => setCustomAmountDialogKey(null)}
                        className="fixed inset-0 bg-black/50 z-[60]" />
                      <motion.div
                        initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }}
                        transition={{ type: "spring", damping: 22, stiffness: 280 }}
                        className="fixed inset-x-4 top-1/2 -translate-y-1/2 max-w-sm mx-auto bg-white rounded-3xl z-[70] p-6 shadow-2xl"
                      >
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <h4 className="font-bold text-gray-800 text-base">{t("custom_amount_dialog_title")}</h4>
                            <p className="text-xs text-gray-400 mt-0.5">{dialogItem.label} · {dialogItem.dayName}</p>
                          </div>
                          <button onClick={() => setCustomAmountDialogKey(null)} className="p-1.5 rounded-full hover:bg-gray-100">
                            <X className="w-4 h-4 text-gray-400" />
                          </button>
                        </div>

                        <div className="bg-[var(--cn-well)] rounded-[22px] p-3 mb-4 flex justify-between items-center">
                          <span className="text-xs text-sky-600 font-medium">{t("custom_amount_day_total")}</span>
                          <span className="font-bold text-sky-700">{maxInc.toLocaleString("vi-VN")} đ</span>
                        </div>

                        <div className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 mb-3 focus-within:border-sky-400 transition-colors">
                          <span className="text-sm text-gray-500 shrink-0">{t("custom_amount_taken_label")}</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            autoFocus
                            placeholder={(maxInc / 1000).toFixed(1)}
                            value={tempCustomAmount}
                            onChange={e => setTempCustomAmount(e.target.value)}
                            className="flex-1 min-w-0 text-xl font-bold text-sky-700 bg-transparent outline-none text-center"
                          />
                          <span className="text-sm font-semibold text-gray-500 shrink-0">k</span>
                        </div>

                        {tempVnd !== null && (
                          <div className="flex justify-between items-center bg-emerald-50 rounded-2xl px-4 py-2.5 mb-4">
                            <span className="text-xs text-emerald-600 font-medium">{t("custom_amount_remaining_label")}</span>
                            <span className="font-bold text-emerald-700">{tempRemaining.toLocaleString("vi-VN")} đ</span>
                          </div>
                        )}

                        <div className="flex gap-3">
                          {customDayAmounts[customAmountDialogKey] && (
                            <button
                              onClick={() => { setCustomDayAmounts(prev => { const n = { ...prev }; delete n[customAmountDialogKey!]; return n; }); setCustomAmountDialogKey(null); }}
                              className="flex-1 h-11 rounded-2xl border border-gray-200 text-sm font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
                            >{t("delete_btn")}</button>
                          )}
                          <button
                            onClick={() => setCustomAmountDialogKey(null)}
                            className="flex-1 h-11 rounded-2xl border border-gray-200 text-sm font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
                          >{t("cancel_btn")}</button>
                          <button
                            onClick={() => { setCustomDayAmounts(prev => ({ ...prev, [customAmountDialogKey!]: tempCustomAmount })); setCustomAmountDialogKey(null); }}
                            className="flex-[2] h-11 bg-[var(--cn-ink)] hover:opacity-90 text-[var(--cn-surface)] rounded-full text-sm font-bold transition-colors"
                          >{t("confirm_btn")}</button>
                        </div>
                      </motion.div>
                    </>
                  );
                })()}
              </AnimatePresence>
            </>
          );
        })()}
      </AnimatePresence>

      {/* Per-day records */}
      <div className="space-y-2">
        <p className="text-sm font-semibold text-gray-500 ml-2">{t("day_detail")}</p>
        {sortedRecords.map((record: any) => {
          const dateObj = parseISO(record.date);
          const dateStr = record.date;
          const isExpanded = expandedId === dateStr;
          const ct = isCustomJob && record.jobType ? _getCalcTypeForJob(record.jobType) : undefined;
          const khoanExtra = (ct === "sao_hecta" || _isHoLike(ct)) && record.jobType && record.workerId && record.gardenOwnerId
            ? _loadKhoanExtra(record.jobType, record.workerId, record.gardenOwnerId, record.date, ct) : {} as _KhoanExtra;
          const dayIncome = (ct === "sao_hecta" || _isHoLike(ct))
            ? _calcKhoanIncome(khoanExtra, ct, price)
            : record.totalKg * price * 1000;
          const hoWC = _isHoLike(ct) ? ((khoanExtra as any).workerIds?.length || khoanExtra.workerCount || 1) : 1;
          const saoWC = ct === "sao_hecta" ? (khoanExtra.workerCount || 1) : 1;
          const secJob = secJobByDate.get(dateStr);
          const secKg = secJob ? calcSecondaryTotal(secJob.columns) : 0;
          const secDayIncome = secJob && secJob.price !== null ? secKg * (secJob.price ?? 0) * 1000 : 0;
          const totalDayIncome = dayIncome + secDayIncome;

          return (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              key={record.id} className="bg-[var(--cn-surface)] rounded-[26px] overflow-hidden"
            >
              <button onClick={() => setExpandedId(isExpanded ? null : dateStr)}
                className="w-full p-4 flex justify-between items-center hover:bg-emerald-50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <div>
                    <p className="font-bold text-gray-800 text-lg">{format(dateObj, "dd/MM/yyyy")}</p>
                    <p className="text-sm text-gray-500 capitalize">{getDayName(dateObj, t)}</p>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="flex items-center gap-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                      <IconKhoan className="w-2.5 h-2.5 shrink-0" />
                      {isCustomJob ? t("badge_lam_khoan") : t("badge_hai_khoan")}
                    </span>
                    {isCustomJob && record.jobType && (
                      <span className="text-[10px] font-bold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full">
                        {getJobDisplayLabel(record.jobType)}
                      </span>
                    )}
                    {isCustomJob && ct && (() => {
                      const labelKey = ct === "ho" ? "calc_type_label_ho"
                        : ct === "sao_hecta" ? "calc_type_label_sao"
                        : ct === "bao" ? "calc_type_label_bao"
                        : ct === "san_luong_kg" ? "calc_type_label_sl_kg"
                        : "calc_type_label_kg";
                      const colorClass = ct === "bao"
                        ? "bg-violet-100 text-violet-700"
                        : ct === "ho"
                        ? "bg-amber-100 text-amber-700"
                        : ct === "sao_hecta"
                        ? "bg-teal-100 text-teal-700"
                        : ct === "san_luong_kg"
                        ? "bg-cyan-100 text-cyan-700"
                        : "bg-sky-100 text-sky-700";
                      return (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${colorClass}`}>
                          {t(labelKey)}
                        </span>
                      );
                    })()}
                    {(() => {
                      if (!isCustomJob || !record.jobType || ct !== "ho" || hoWC <= 1) return null;
                      const session = _loadHoSession(record.jobType, record.date, ct);
                      const allIds = session.workerIds ?? [];
                      const groupNames = allIds
                        .map(id => (workers as any[])?.find((w: any) => w.id === id)?.name)
                        .filter(Boolean) as string[];
                      if (groupNames.length === 0) return null;
                      return (<>
                        {groupNames.map(name => (
                          <span key={name} className="text-[10px] font-bold bg-sky-100 text-sky-700 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                            <IconNguoi className="w-2.5 h-2.5 shrink-0" />
                            {name}
                          </span>
                        ))}
                      </>);
                    })()}
                    {secDayIncome > 0 && (
                      <span className="text-[10px] font-bold bg-violet-100 text-violet-700 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                        <Layers className="w-2.5 h-2.5" />
                        {secKg} kg · +{secDayIncome.toLocaleString("vi-VN")} đ
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    {ct === "sao_hecta" ? (<>
                      <p className="text-2xl font-bold text-emerald-600">{khoanExtra.areaValue ?? record.totalKg}</p>
                      <p className="text-xs text-gray-500">{t("sao_unit")}</p>
                      {dayIncome > 0 && (
                        <p className="text-sm font-bold text-amber-600 whitespace-nowrap mt-0.5">{Math.round(dayIncome).toLocaleString("vi-VN")} đ</p>
                      )}
                      {saoWC > 1 && dayIncome > 0 && (
                        <p className="text-[10px] text-gray-400 whitespace-nowrap">{t("tong_label")}: {Math.round(dayIncome * saoWC).toLocaleString("vi-VN")} đ</p>
                      )}
                    </>) : (ct === "ho" || ct === "bao" || ct === "san_luong_kg") ? (<>
                      <p className="text-2xl font-bold text-emerald-600">{khoanExtra.holeCount ?? record.totalKg}</p>
                      <p className="text-xs text-gray-500">{_getHoLikeUnit(ct, t)}</p>
                      {hoWC > 1 && <p className="text-[10px] text-sky-500 font-semibold whitespace-nowrap">{hoWC} {t("n_workers_unit")}</p>}
                      {dayIncome > 0 && (
                        <p className="text-sm font-bold text-amber-600 whitespace-nowrap mt-0.5">{Math.round(dayIncome).toLocaleString("vi-VN")} đ</p>
                      )}
                      {hoWC > 1 && dayIncome > 0 && (
                        <p className="text-[10px] text-gray-400 whitespace-nowrap">{t("tong_label")}: {Math.round(dayIncome * hoWC).toLocaleString("vi-VN")} đ</p>
                      )}
                    </>) : (<>
                      <p className="text-2xl font-bold text-emerald-600">{record.totalKg}</p>
                      <p className="text-xs text-gray-500">kg</p>
                      {getRecordTotalBags(record) > 0 && (
                        <span
                          className="inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full tabular-nums mt-0.5"
                          style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
                        >
                          {getRecordTotalBags(record)} {t("bao_unit")}
                        </span>
                      )}
                      {dayIncome > 0 && (
                        <p className="text-sm font-bold text-amber-600 whitespace-nowrap mt-0.5">{Math.round(dayIncome).toLocaleString("vi-VN")} đ</p>
                      )}
                    </>)}
                    {secDayIncome > 0 && (
                      <p className="text-[10px] text-violet-600 font-semibold whitespace-nowrap">+{secDayIncome.toLocaleString("vi-VN")} đ</p>
                    )}
                  </div>
                  <ChevronDown className={cn("w-5 h-5 text-gray-400 transition-transform", isExpanded && "rotate-180")} />
                </div>
              </button>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    className="border-t border-gray-100 bg-gray-50 px-4 py-3"
                  >
                    {ct === "sao_hecta" ? (
                      <div className="space-y-2">
                        <div className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                          <span className="font-medium text-sm text-gray-700">{t("sao_area_label")}</span>
                          <span className="font-bold text-emerald-600">{khoanExtra.areaValue ?? 0} {t("sao_unit")}</span>
                        </div>
                        <div className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                          <span className="font-medium text-sm text-gray-700">{t("don_gia_label")}</span>
                          <span className="font-bold text-emerald-600">{khoanExtra.pricePerArea ?? price}k/{t("sao_unit")}</span>
                        </div>
                        <div className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                          <span className="font-medium text-sm text-gray-700">{t("so_nguoi_label")}</span>
                          <span className="font-bold text-emerald-600">{khoanExtra.workerCount ?? 1} {t("worker_unit_person")}</span>
                        </div>
                        <div className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                          <span className="font-medium text-sm text-gray-700">{t("tong_label")}</span>
                          <span className="font-bold text-emerald-600">{((khoanExtra.pricePerArea ?? price) * 1000).toLocaleString("vi-VN")} đ</span>
                        </div>
                        <div className="flex justify-between items-center bg-amber-50 rounded-lg p-2 border border-amber-100 mt-1">
                          <span className="font-medium text-sm text-amber-700">{t("per_person_label")}</span>
                          <span className="font-bold text-amber-600">{dayIncome.toLocaleString("vi-VN")} đ</span>
                        </div>
                      </div>
                    ) : (ct === "ho" || ct === "bao" || ct === "san_luong_kg") ? (
                      (() => {
                        const hoWC = (khoanExtra as any).workerIds?.length || khoanExtra.workerCount || 1;
                        const grossDay = hoWC > 1 ? dayIncome * hoWC : null;
                        const hoUnit = _getHoLikeUnit(ct, t);
                        const countLabel = ct === "bao" ? t("bao_count_label") : ct === "san_luong_kg" ? t("sl_kg_count_label") : t("ho_count_label");
                        const priceLabel = ct === "bao" ? t("bao_price_label") : ct === "san_luong_kg" ? t("sl_kg_price_label") : t("gia_ho_label");
                        return (
                          <div className="space-y-2">
                            <div className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                              <span className="font-medium text-sm text-gray-700">{countLabel}</span>
                              <span className="font-bold text-emerald-600">{khoanExtra.holeCount ?? 0} {hoUnit}</span>
                            </div>
                            <div className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                              <span className="font-medium text-sm text-gray-700">{priceLabel}</span>
                              <span className="font-bold text-emerald-600">{khoanExtra.pricePerHole ?? 0}k/{hoUnit}</span>
                            </div>
                            {hoWC > 1 && (
                              <div className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                                <span className="font-medium text-sm text-gray-700">{t("so_nguoi_label")}</span>
                                <span className="font-bold text-sky-600">{hoWC} {t("worker_unit_person")}</span>
                              </div>
                            )}
                            {grossDay !== null && (
                              <div className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                                <span className="font-medium text-sm text-gray-700">{t("tong_label")}</span>
                                <span className="font-bold text-emerald-600">{Math.round(grossDay).toLocaleString("vi-VN")} đ</span>
                              </div>
                            )}
                            <div className="flex justify-between items-center bg-amber-50 rounded-lg p-2 border border-amber-100 mt-1">
                              <span className="font-medium text-sm text-amber-700">{hoWC > 1 ? t("per_person_label") : t("day_income_label")}</span>
                              <span className="font-bold text-amber-600">{Math.round(dayIncome).toLocaleString("vi-VN")} đ</span>
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-gray-700 mb-3">{t("col_detail")}</p>
                        {record.columns.map((col: number[], idx: number) => {
                          const colTotal = col.reduce((sum, val) => sum + (val || 0), 0);
                          const colBag = Math.max(0, Math.floor(Number((record as any).colBags?.[idx]) || 0));
                          return (
                            <div key={idx} className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                              <span className="font-medium text-sm text-gray-700">{t("col_label")} {idx + 1}</span>
                              <div className="flex items-center gap-1.5">
                                {colBag > 0 && (
                                  <span
                                    className="text-[11px] font-extrabold px-2 py-0.5 rounded-full tabular-nums"
                                    style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
                                  >
                                    {colBag} {t("bao_unit")}
                                  </span>
                                )}
                                <span className="font-bold text-emerald-600 tabular-nums">{colTotal} kg</span>
                              </div>
                            </div>
                          );
                        })}
                        {price > 0 && (
                          <div className="flex justify-between items-center bg-white rounded-lg p-2 border border-gray-100">
                            <span className="font-medium text-sm text-gray-700">{t("don_gia_label")}</span>
                            <span className="font-bold text-emerald-600">{record.totalKg} kg × {price}k/kg</span>
                          </div>
                        )}
                        <div className="flex justify-between items-center bg-amber-50 rounded-lg p-2 border border-amber-100 mt-1">
                          <span className="font-medium text-sm text-amber-700">{t("day_income_label")}</span>
                          <span className="font-bold text-amber-600">{dayIncome.toLocaleString("vi-VN")} đ</span>
                        </div>
                        {secJob && secKg > 0 && (
                          <>
                            <div className="flex justify-between items-center bg-violet-50 rounded-lg p-2 border border-violet-100">
                              <span className="font-medium text-sm text-violet-700 flex items-center gap-1">
                                <Layers className="w-3.5 h-3.5" />
                                {secJob.name || t("secondary_job_label")}
                              </span>
                              <span className="text-sm text-violet-600 font-semibold">
                                {secKg} kg{secJob.price !== null ? ` × ${secJob.price}k` : ""}
                              </span>
                            </div>
                            {secDayIncome > 0 && (
                              <div className="flex justify-between items-center bg-violet-50 rounded-lg p-2 border border-violet-100">
                                <span className="font-medium text-sm text-violet-700">{t("secondary_job_income_label")}</span>
                                <span className="font-bold text-violet-600">+{secDayIncome.toLocaleString("vi-VN")} đ</span>
                              </div>
                            )}
                            <div className="flex justify-between items-center bg-amber-100 rounded-lg p-2 border border-amber-200">
                              <span className="font-bold text-sm text-amber-800">{t("day_income_label")} (+ {t("secondary_job_label")})</span>
                              <span className="font-bold text-amber-700">{totalDayIncome.toLocaleString("vi-VN")} đ</span>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}

        {ngayWorkedEntries.map(([date, entry]) => {
          const dateObj = parseISO(date);
          const isExpanded = expandedId === `ngay_${date}`;
          const wc = entry.workerCount ?? 1;
          const daySalary = entry.adminSalarySnapshot ?? adminSalary;
          const dayOtRate = entry.overtimeRateSnapshot ?? overtimeRate;
          const slotsTotal = calcSlotsTotalIncome(date, wc, daySalary, dayOtRate);
          const dayIncome = slotsTotal > 0
            ? slotsTotal
            : calcDayIncome(daySalary, dayOtRate, entry.overtimeHours, entry.customHours) * wc;

          return (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              key={`ngay_${date}`} className="bg-white border border-sky-100 rounded-2xl overflow-hidden shadow-sm"
            >
              <button onClick={() => setExpandedId(isExpanded ? null : `ngay_${date}`)}
                className="w-full p-4 flex justify-between items-center hover:bg-sky-50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <div>
                    <p className="font-bold text-gray-800 text-lg">{format(dateObj, "dd/MM/yyyy")}</p>
                    <p className="text-sm text-gray-500 capitalize">{getDayName(dateObj, t)}</p>
                  </div>
                  <span className="flex items-center gap-0.5 text-[10px] font-bold bg-sky-100 text-sky-700 px-2 py-0.5 rounded-full self-start mt-1">
                    <IconLich className="w-2.5 h-2.5 shrink-0" />
                    {isCustomJob ? t("badge_lam_ngay") : t("badge_hai_ngay")}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <p className="font-bold text-amber-600 text-sm">{dayIncome.toLocaleString("vi-VN")} đ</p>
                  <ChevronDown className={cn("w-5 h-5 text-gray-400 transition-transform", isExpanded && "rotate-180")} />
                </div>
              </button>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    className="border-t border-sky-100 bg-sky-50 px-4 py-3 space-y-2"
                  >
                    {wc > 1 && (
                      <div className="flex items-center gap-1 text-xs text-pink-600 font-semibold">
                        <IconNguoi className="w-3.5 h-3.5" />
                        {wc} {t("n_workers_unit")}
                      </div>
                    )}
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">{t("admin_salary_row")} <span className="font-bold text-emerald-600">{daySalary}k</span>{wc > 1 ? ` × ${wc}` : ""}</span>
                      <span className="font-semibold text-gray-800">{(daySalary * 1000 * wc).toLocaleString("vi-VN")} đ</span>
                    </div>
                    {entry.overtimeHours > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-purple-600">{t("overtime_btn")} {entry.overtimeHours}h × <span className="font-bold">{dayOtRate}k</span>{wc > 1 ? ` × ${wc}` : ""}</span>
                        <span className="font-semibold text-purple-600">{(dayOtRate * entry.overtimeHours * 1000 * wc).toLocaleString("vi-VN")} đ</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm pt-2 border-t border-sky-200">
                      <span className="font-bold text-gray-800">{t("day_income_label")}</span>
                      <span className="font-bold text-amber-600">{dayIncome.toLocaleString("vi-VN")} đ</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>

      {/* Print Dialog */}
      <AnimatePresence>
        {showPrintDialog && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { setShowPrintDialog(false); setShowWorkerPicker(false); setShowOwnerPicker(false); }}
              className="fixed inset-0 bg-black/40 z-40" />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[var(--cn-surface)] rounded-t-[30px] z-50 p-6 pb-8 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-lg text-gray-800 flex items-center gap-2">
                  <IcoPrint className="w-5 h-5 text-blue-500" />
                  {t("summary_title")}
                </h3>
                <button onClick={() => { setShowPrintDialog(false); setShowWorkerPicker(false); setShowOwnerPicker(false); }}
                  className="p-2 rounded-full hover:bg-gray-100"><X className="w-5 h-5" /></button>
              </div>

              <div className="space-y-2 mb-4">
                <button
                  onClick={() => { setShowWorkerPicker(p => !p); setShowOwnerPicker(false); }}
                  className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors",
                    showWorkerPicker ? "bg-emerald-50 border-emerald-300" : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                  )}
                >
                  <IconNguoi className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1 text-left">
                    <p className="text-xs text-gray-500 font-medium">{_isHoLike(calcType) ? t("doi_label") : calcType === "sao_hecta" ? t("doi_lam_label") : t(isCustomJob ? "worker_label_khoan" : "worker_label")}</p>
                    <p className="font-bold text-gray-800 text-sm">{getWorkerName(printWorkerId)}</p>
                  </div>
                  <ChevronRight className={cn("w-4 h-4 text-gray-400 transition-transform", showWorkerPicker && "rotate-90")} />
                </button>

                <AnimatePresence>
                  {showWorkerPicker && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="space-y-1 pl-2 max-h-40 overflow-y-auto">
                        {(workers as any[] | undefined)?.map((w: any) => (
                          <button key={w.id} onClick={() => { setPrintWorkerId(w.id); setShowWorkerPicker(false); }}
                            className={cn("w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                              printWorkerId === w.id ? "bg-emerald-100 text-emerald-700" : "hover:bg-gray-100 text-gray-700"
                            )}>{w.name}</button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  onClick={() => { setShowOwnerPicker(p => !p); setShowWorkerPicker(false); }}
                  className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors",
                    showOwnerPicker ? "bg-amber-50 border-amber-300" : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                  )}
                >
                  <IconThemChu size={20} />
                  <div className="flex-1 text-left">
                    <p className="text-xs text-gray-500 font-medium">{_isHoLike(calcType) ? t("garden_label_lc") : calcType === "sao_hecta" ? t("lc_owner_fallback") : t("garden_label")}</p>
                    <p className="font-bold text-gray-800 text-sm">{getOwnerName(printOwnerId)}</p>
                  </div>
                  <ChevronRight className={cn("w-4 h-4 text-gray-400 transition-transform", showOwnerPicker && "rotate-90")} />
                </button>

                <AnimatePresence>
                  {showOwnerPicker && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="space-y-1 pl-2 max-h-40 overflow-y-auto">
                        {(gardenOwners as any[] | undefined)?.map((g: any) => (
                          <button key={g.id} onClick={() => { setPrintOwnerId(g.id); setShowOwnerPicker(false); }}
                            className={cn("w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                              printOwnerId === g.id ? "bg-amber-100 text-amber-700" : "hover:bg-gray-100 text-gray-700"
                            )}>{g.name}</button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Preview summary */}
              <div className="bg-[var(--cn-well)] rounded-[22px] p-4 space-y-2 mb-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">{isCustomJob ? t("print_days_label") : t("badge_hai_khoan")}</span>
                  <span className="font-bold text-emerald-600">{sortedRecords.length} {t("days_unit")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">{_isHoLike(calcType) ? t("total_ho_short") : calcType === "sao_hecta" ? t("total_sao_short") : t("total_kg_label")}</span>
                  <span className="font-bold text-emerald-600">{grandTotal.toLocaleString("vi-VN")} {_isHoLike(calcType) ? _getHoLikeUnit(calcType, t) : calcType === "sao_hecta" ? t("sao_unit") : "kg"}</span>
                </div>
                {grandTotalBags > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-500 capitalize">{t("bao_unit")}</span>
                  <span className="font-bold tabular-nums" style={{ color: CN.accent }}>{grandTotalBags.toLocaleString("vi-VN")} {t("bao_unit")}</span>
                </div>
                )}
                {!_isHoLike(calcType) && calcType !== "sao_hecta" && (
                <div className="flex justify-between">
                  <span className="text-gray-500">{t("price_unit")}</span>
                  <span className="font-semibold text-gray-800">{price} {t("price_unit")}</span>
                </div>
                )}
                <div className="flex justify-between">
                  <span className="text-gray-500">{isCustomJob ? t("badge_lam_khoan") : t("total_hai_khoan")}</span>
                  <span className="font-semibold text-gray-800">{grossKhoanIncome.toLocaleString("vi-VN")} đ</span>
                </div>
                {ngayWorkedEntries.length > 0 && (
                  <>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-500 flex items-center gap-1">
                        <span className="text-[10px] font-bold bg-sky-100 text-sky-700 px-1.5 py-0.5 rounded-full">{isCustomJob ? t("badge_lam_ngay") : t("badge_hai_ngay")}</span>
                        ({ngayWorkedEntries.length} {t("days_unit")})
                      </span>
                      <span className="font-semibold text-sky-600">{ngayTotalIncome.toLocaleString("vi-VN")} đ</span>
                    </div>
                    <div className="bg-sky-50 rounded-xl px-3 py-2 space-y-2 -mt-0.5">
                      {ngayWorkedEntries.map(([date, entry]) => {
                        const wc = entry.workerCount ?? 1;
                        const daySalary = (entry as any).adminSalarySnapshot ?? adminSalary;
                        const dayOtRate = (entry as any).overtimeRateSnapshot ?? overtimeRate;
                        const customH = (entry as any).customHours as number | undefined;
                        const otHours = entry.overtimeHours ?? 0;
                        const hasCustomSalary = (entry as any).adminSalarySnapshot !== undefined && (entry as any).adminSalarySnapshot !== adminSalary;
                        const hasCustomOtRate = (entry as any).overtimeRateSnapshot !== undefined && (entry as any).overtimeRateSnapshot !== overtimeRate;
                        const slotsTotal = calcSlotsTotalIncome(date, wc, daySalary, dayOtRate);
                        const dayInc = slotsTotal > 0
                          ? slotsTotal
                          : calcDayIncome(daySalary, dayOtRate, otHours, customH) * wc;

                        // Build detail chips
                        const chips: React.ReactNode[] = [];
                        if (slotsTotal > 0) {
                          const groups = getSlotBreakdown(date, wc, daySalary, dayOtRate);
                          groups.forEach((g, i) => {
                            const lbl = g.hours < 8 ? (g.hours === 4 ? "½ngày" : `${g.hours}h`) : (g.overtimeHours > 0 ? `+${t("ot_abbr")} ${g.overtimeHours}h` : "ngày");
                            chips.push(<span key={i} className="bg-sky-200 text-sky-800 px-1.5 py-0.5 rounded text-[10px] font-semibold">{g.count}{t("stat_worker_unit")}·{lbl}</span>);
                          });
                        } else {
                          if (customH !== undefined) {
                            const lbl = customH === 4 ? "½ ngày" : `${customH}h tùy chỉnh`;
                            chips.push(<span key="ch" className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded text-[10px] font-semibold">{lbl}</span>);
                          }
                          if (otHours > 0) chips.push(<span key="ot" className="bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded text-[10px] font-semibold">{t("ot_abbr")} {otHours}h×{dayOtRate}k</span>);
                        }
                        if (hasCustomSalary) chips.push(<span key="cs" className="bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded text-[10px] font-semibold">★{daySalary}k</span>);
                        if (hasCustomOtRate) chips.push(<span key="cr" className="bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded text-[10px]">{t("ot_abbr")} {dayOtRate}k/h</span>);

                        return (
                          <div key={date} className="space-y-0.5">
                            <div className="flex justify-between items-center text-xs">
                              <span className="font-semibold text-sky-800">{format(parseISO(date), "dd/MM")} · {wc} {t("worker_unit_person")} · {daySalary}k</span>
                              <span className="font-bold text-sky-700">{dayInc.toLocaleString("vi-VN")} đ</span>
                            </div>
                            {chips.length > 0 && <div className="flex flex-wrap gap-1">{chips}</div>}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
                {advancesTotal > 0 && (
                  <div className="flex justify-between text-rose-500">
                    <span>{t("deduct_row_label")}</span>
                    <span className="font-semibold">-{advancesTotal.toLocaleString("vi-VN")} đ</span>
                  </div>
                )}
                <div className="h-px bg-gray-200" />
                <div className="flex justify-between text-base">
                  <span className="font-bold text-gray-800">{t("print_total_label")}</span>
                  <span className="font-bold text-amber-600">{netIncome.toLocaleString("vi-VN")} đ</span>
                </div>
              </div>

              <button onClick={handlePrint}
                className="w-full h-12 bg-[var(--cn-ink)] hover:opacity-90 text-[var(--cn-surface)] rounded-full font-bold flex items-center justify-center gap-2 transition-all"
              >
                <IcoPrint className="w-5 h-5" />
                {t("print_slip_btn")}
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      </>)}
    </div>
  );
}

export default function TotalsPage() {
  const { jobType } = useAppState();
  const combineMode = loadCombineModeT();
  const { data: records } = useGetRecords();
  const { attendance } = useLamCong();

  return (
    <div className="pb-32">
      {combineMode.enabled && combineMode.jobs.length > 0 ? <CombineTotals /> : jobType === "lam_cong" ? <LamCongTotals /> : <HaiKhoanTotals />}
    </div>
  );
}
