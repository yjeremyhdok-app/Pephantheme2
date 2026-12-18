import { useState, useRef, useEffect, useMemo } from "react";
import { useGetRecords, useGetWorkers, useGetGardenOwners } from "@/lib/local-api-hooks";
import { useAppState } from "@/hooks/use-app-state";
import { useLamCong } from "@/hooks/use-lam-cong";
import { format, parseISO, isValid, parse } from "date-fns";
import { getDayName } from "@/lib/day-utils";
import { Search, X, ArrowLeft, ChevronRight, List } from "lucide-react";
import { IcoLich, IcoNguoi } from "@/components/icons/AppIcons";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { useT } from "@/hooks/use-language";
import { EmptyState } from "@/components/ui/EmptyState";
import { CN } from "@/theme/cornerNook";
import { PastelAvatar } from "@/components/corner-nook/CornerNookPrimitives";

const CUSTOM_JOBS_KEY = "pephan_custom_hai_khoans";
function getCustomJobLabel(key: string): string {
  try {
    const jobs: { key: string; label: string }[] = JSON.parse(localStorage.getItem(CUSTOM_JOBS_KEY) || "[]");
    return jobs.find(j => j.key === key)?.label ?? key;
  } catch { return key; }
}
function getCalcTypeForJob(key: string): string | undefined {
  try {
    const jobs: { key: string; calcType?: string }[] = JSON.parse(localStorage.getItem(CUSTOM_JOBS_KEY) || "[]");
    return jobs.find(j => j.key === key)?.calcType;
  } catch { return undefined; }
}
function isCustomJob(jt: string | null | undefined): boolean {
  return !!jt && jt !== "hai_ca_phe" && jt !== "hai_tieu" && jt !== "lam_cong";
}

function deduplicateKhoanItems(items: FlatItem[]): FlatItem[] {
  const groups = new Map<string, FlatItem[]>();
  for (const item of items) {
    const key = `${item.workerId}|${item.gardenOwnerId}|${item.date}|${item.jobType ?? ""}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  const result: FlatItem[] = [];
  for (const group of groups.values()) {
    const hasNonNull = group.some(r => r.calcType !== null);
    if (hasNonNull) result.push(...group.filter(r => r.calcType !== null));
    else result.push(...group);
  }
  return result;
}

function getRecentSearches(): string[] {
  try { return JSON.parse(localStorage.getItem("pephan_recent_searches") || "[]").slice(0, 5); }
  catch { return []; }
}
function addRecentSearch(q: string) {
  if (!q) return;
  const recent = getRecentSearches();
  const filtered = recent.filter(s => s !== q);
  filtered.unshift(q);
  localStorage.setItem("pephan_recent_searches", JSON.stringify(filtered.slice(0, 5)));
}
function removeRecentSearch(q: string) {
  const recent = getRecentSearches();
  const filtered = recent.filter(s => s !== q);
  localStorage.setItem("pephan_recent_searches", JSON.stringify(filtered));
}

function tryParseDate(q: string): string | null {
  try {
    const d = parse(q, "dd/MM/yyyy", new Date());
    if (isValid(d)) return format(d, "yyyy-MM-dd");
  } catch {}
  try {
    const d = parse(q, "dd/MM", new Date());
    if (isValid(d)) return format(d, "yyyy-MM-dd");
  } catch {}
  if (/^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
  return null;
}

type FlatItem = {
  id: number;
  date: string;
  workerName: string;
  gardenOwnerName: string;
  workerId: number;
  gardenOwnerId: number;
  sourceType?: "khoan" | "ngay" | "lam_cong";
  jobType?: string | null;
  calcType?: string | null;
};

export default function SearchPage({ onClose }: { onClose?: () => void }) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"search" | "results">("search");
  const [recentSearches, setRecentSearches] = useState(() => getRecentSearches());
  const inputRef = useRef<HTMLInputElement>(null);
  const { jobType, setJobType, workerId, gardenOwnerId, setWorkerId, setGardenOwnerId, setHistoryHighlight } = useAppState();
  const isLamCong = jobType === "lam_cong";
  const isHarvestJob = jobType === "hai_ca_phe" || jobType === "hai_tieu";
  const [, navigate] = useLocation();
  const t = useT();

  const { data: allRecords } = useGetRecords(undefined, { query: { enabled: !isLamCong } });
  const { data: workers } = useGetWorkers();
  const { data: gardenOwners } = useGetGardenOwners();
  const { attendance } = useLamCong();

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { setView("search"); }, [query]);

  const q = query.trim().toLowerCase();
  const dateTarget = q ? tryParseDate(q) : null;

  const { flatItems, label } = useMemo<{ flatItems: FlatItem[] | null; label: string }>(() => {
    if (!q) return { flatItems: null, label: "" };

    if (isLamCong) {
      const dateStr = dateTarget ? format(parseISO(dateTarget), "dd/MM/yyyy") : null;
      if (dateTarget) {
        const entry = attendance[dateTarget];
        if (entry?.status !== "worked") return { flatItems: [], label: `${t("day_num")} ${dateStr}` };
        const workerName = entry.workerName ?? workers?.find((w: any) => w.id === workerId)?.name ?? "?";
        const gardenOwnerName = entry.gardenOwnerName ?? gardenOwners?.find((g: any) => g.id === gardenOwnerId)?.name ?? "?";
        return {
          flatItems: [{ id: 0, date: dateTarget, workerName, gardenOwnerName, workerId: workerId ?? 0, gardenOwnerId: gardenOwnerId ?? 0 }],
          label: `${t("day_num")} ${dateStr}`,
        };
      }
      const workerMatch = (workers as any[] | undefined)?.find((w: any) => w.name.toLowerCase().includes(q));
      if (!workerMatch) return { flatItems: [], label: `"${query.trim()}"` };
      const workedItems: FlatItem[] = Object.entries(attendance)
        .filter(([, entry]) => entry.status === "worked")
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([date, entry]) => ({
          id: 0,
          date,
          workerName: entry.workerName ?? workerMatch.name,
          gardenOwnerName: entry.gardenOwnerName ?? gardenOwners?.find((g: any) => g.id === gardenOwnerId)?.name ?? "?",
          workerId: workerMatch.id,
          gardenOwnerId: gardenOwnerId ?? 0,
        }));
      return { flatItems: workedItems, label: `"${workerMatch.name}"` };
    }

    if (!allRecords) return { flatItems: null, label: "" };

    if (dateTarget) {
      const dateStr = format(parseISO(dateTarget), "dd/MM/yyyy");
      const khoanItems: FlatItem[] = (allRecords as any[])
        .filter((r: any) => r.date === dateTarget)
        .sort((a: any, b: any) => b.id - a.id)
        .map((r: any) => ({
          id: r.id,
          date: r.date,
          workerName: r.worker?.name ?? "?",
          gardenOwnerName: r.gardenOwner?.name ?? "?",
          workerId: r.workerId,
          gardenOwnerId: r.gardenOwnerId,
          sourceType: "khoan" as const,
          jobType: r.jobType ?? jobType,
          calcType: r.calcType ?? null,
        }));
      const ngayItems: FlatItem[] = [];
      if (isHarvestJob && khoanItems.length === 0) {
        const entry = attendance[dateTarget];
        if (entry?.status === "worked") {
          const wName = entry.workerName ?? (workers as any[])?.find((w: any) => w.id === workerId)?.name ?? "?";
          const gName = entry.gardenOwnerName ?? (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId)?.name ?? "?";
          ngayItems.push({ id: -1, date: dateTarget, workerName: wName, gardenOwnerName: gName, workerId: workerId ?? 0, gardenOwnerId: gardenOwnerId ?? 0, sourceType: "ngay", jobType });
        }
      }
      return { flatItems: [...deduplicateKhoanItems(khoanItems), ...ngayItems], label: `${t("day_num")} ${dateStr}` };
    }

    const matchedWorkerIds = (workers as any[] | undefined)
      ?.filter((w: any) => w.name.toLowerCase().includes(q))
      .map((w: any) => w.id) ?? [];
    if (matchedWorkerIds.length === 0) return { flatItems: [], label: `"${query.trim()}"` };

    const khoanMatched: FlatItem[] = (allRecords as any[])
      .filter((r: any) => matchedWorkerIds.includes(r.workerId))
      .sort((a: any, b: any) => b.date.localeCompare(a.date))
      .map((r: any) => ({
        id: r.id,
        date: r.date,
        workerName: r.worker?.name ?? "?",
        gardenOwnerName: r.gardenOwner?.name ?? "?",
        workerId: r.workerId,
        gardenOwnerId: r.gardenOwnerId,
        sourceType: "khoan" as const,
        jobType: r.jobType ?? jobType,
        calcType: r.calcType ?? null,
      }));
    const ngayMatched: FlatItem[] = [];
    if (isHarvestJob) {
      const khoanDates = new Set(khoanMatched.map(i => i.date));
      Object.entries(attendance)
        .filter(([date, entry]) => !khoanDates.has(date) && entry.status === "worked" &&
          entry.workerName && matchedWorkerIds.some(id =>
            (workers as any[])?.find((w: any) => w.id === id)?.name === entry.workerName))
        .sort(([a], [b]) => b.localeCompare(a))
        .forEach(([date, entry]) => {
          ngayMatched.push({
            id: -1, date,
            workerName: entry.workerName ?? "?",
            gardenOwnerName: entry.gardenOwnerName ?? (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId)?.name ?? "?",
            workerId: workerId ?? 0,
            gardenOwnerId: gardenOwnerId ?? 0,
            sourceType: "ngay",
            jobType,
          });
        });
    }
    const combined = [...deduplicateKhoanItems(khoanMatched), ...ngayMatched].sort((a, b) => b.date.localeCompare(a.date));
    const workerNames = [...new Set(
      (workers as any[])?.filter((w: any) => matchedWorkerIds.includes(w.id)).map((w: any) => w.name)
    )].join(", ");
    return { flatItems: combined, label: `"${workerNames}"` };
  }, [q, dateTarget, isLamCong, isHarvestJob, attendance, allRecords, workers, gardenOwners, workerId, gardenOwnerId, t]);

  const goToHistory = (item: FlatItem) => {
    if (item.jobType && item.jobType !== jobType) setJobType(item.jobType);
    setWorkerId(item.workerId);
    setGardenOwnerId(item.gardenOwnerId);
    const highlightKey = item.sourceType === "ngay" ? `ngay-${item.date}` : item.date;
    setHistoryHighlight(highlightKey);
    onClose?.();
    navigate("/history");
  };

  const lamChungMap = useMemo(() => {
    if (!flatItems) return new Map<number, string[]>();
    const groups = new Map<string, number[]>();
    flatItems.forEach((item, idx) => {
      const key = `${item.date}|${item.gardenOwnerId}|${item.jobType ?? ""}|${item.calcType ?? ""}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(idx);
    });
    const map = new Map<number, string[]>();
    for (const idxs of groups.values()) {
      if (idxs.length >= 2) {
        idxs.forEach(i => {
          const coWorkerNames = idxs
            .filter(j => j !== i)
            .map(j => {
              const n = flatItems[j].workerName;
              return n && n !== "?" ? n : null;
            })
            .filter(Boolean) as string[];
          map.set(i, coWorkerNames);
        });
      }
    }
    return map;
  }, [flatItems]);

  const currentWorkerName = (workers as any[])?.find((w: any) => w.id === workerId)?.name;
  const currentGardenName = (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId)?.name;

  const resolveName = (storedName: string, id: number, list: any[] | undefined) => {
    if (storedName && storedName !== "?") return storedName;
    return list?.find((x: any) => x.id === id)?.name ?? "?";
  };
  const resolveLC = (storedName: string, isSelf: boolean) => {
    if (storedName && storedName !== "?") return storedName;
    return (isSelf ? currentWorkerName : currentGardenName) ?? "?";
  };

  const renderBadges = (item: FlatItem, idx: number) => {
    const pill = (text: string, accent = false) => (
      <span
        key={text}
        className="text-[10.5px] font-bold px-2 py-0.5 rounded-full shrink-0"
        style={{
          backgroundColor: accent ? CN.accentSoft : CN.well,
          color: accent ? CN.accent : CN.ink,
          fontFamily: CN.fontRounded,
        }}
      >
        {text}
      </span>
    );
    const out: React.ReactNode[] = [];
    if (item.jobType === "hai_ca_phe") out.push(pill(t("job_hai_ca_phe")));
    if (item.jobType === "hai_tieu") out.push(pill(t("job_hai_tieu")));
    if (item.jobType === "lam_cong") out.push(pill(t("job_lam_cong")));
    if (isCustomJob(item.jobType)) out.push(pill(getCustomJobLabel(item.jobType!)));
    if (isCustomJob(item.jobType)) {
      const ct = item.calcType ?? getCalcTypeForJob(item.jobType!);
      const lbl = ct === "ho" ? t("calc_type_label_ho") : ct === "bao" ? t("calc_type_label_bao") : ct === "san_luong_kg" ? t("calc_type_label_sl_kg") : ct === "sao_hecta" ? t("calc_type_label_sao") : ct === "kg" ? t("calc_type_label_kg") : null;
      if (lbl) out.push(pill(lbl));
    }
    if (item.sourceType === "ngay") out.push(pill(t("badge_hai_ngay")));
    if (item.sourceType === "khoan" && !isCustomJob(item.jobType) && item.jobType !== "lam_cong") out.push(pill(t("badge_hai_khoan")));
    if (lamChungMap.has(idx)) {
      out.push(pill(`${t("lam_chung_badge")}${lamChungMap.get(idx)!.length > 0 ? ` & ${lamChungMap.get(idx)!.join(", ")}` : ""}`, true));
    }
    return out;
  };

  if (view === "results" && flatItems) {
    return (
      <div className="p-4 space-y-3 pb-32 md:max-w-2xl md:mx-auto" style={{ fontFamily: CN.fontBody }}>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setView("search")}
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
            style={{ backgroundColor: CN.surface, color: CN.ink }}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <p className="font-extrabold text-[17px] leading-tight tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
              {flatItems.length} {t("search_count")}
            </p>
            <p className="text-[12.5px] font-medium" style={{ color: CN.secondary }}>{label}</p>
          </div>
        </div>

        {flatItems.length === 0 ? (
          <EmptyState variant="records" title={t("search_no_data")} description={label} />
        ) : (
          <div className="space-y-2.5">
            <AnimatePresence>
              {flatItems.map((item, idx) => {
                const dateObj = parseISO(item.date);
                const dayName = getDayName(dateObj, t);
                const dateStr = format(dateObj, "dd/MM/yyyy");
                const displayWorker = isLamCong ? resolveLC(item.workerName, true) : resolveName(item.workerName, item.workerId, workers as any[]);
                const displayGarden = isLamCong ? resolveLC(item.gardenOwnerName, false) : resolveName(item.gardenOwnerName, item.gardenOwnerId, gardenOwners as any[]);
                return (
                  <motion.button
                    key={`${item.date}-${idx}`}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.025 }}
                    onClick={() => goToHistory(item)}
                    className="w-full text-left rounded-[26px] p-4 flex items-center gap-3 active:scale-[0.97] transition-transform cursor-pointer"
                    style={{ backgroundColor: CN.surface }}
                  >
                    <PastelAvatar name={displayWorker} seed={item.workerId || displayWorker} size={42} />
                    <div className="flex-1 min-w-0">
                      <p className="font-extrabold text-[15px] capitalize leading-tight tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                        {dayName}, {dateStr}
                      </p>
                      <p className="text-[12.5px] font-medium truncate mt-0.5" style={{ color: CN.secondary }}>
                        {displayWorker} · {displayGarden}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        {renderBadges(item, idx)}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: CN.tertiary }} />
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4 pb-32 md:max-w-2xl md:mx-auto" style={{ fontFamily: CN.fontBody }}>
      {/* Search bar */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5" style={{ color: CN.tertiary }} />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={isLamCong ? t("search_ph_lc") : t("search_ph_hai")}
          className="w-full pl-12 pr-11 py-3.5 rounded-full text-[15px] font-medium outline-none"
          style={{ backgroundColor: CN.well, color: CN.ink }}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-full cursor-pointer"
            style={{ backgroundColor: CN.surface, color: CN.secondary }}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Hints */}
      {!q && (
        <div className="space-y-2">
          <p className="font-extrabold uppercase tracking-wider text-[11px] px-2" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>
            {t("search_hint_title")}
          </p>
          <div className="rounded-[28px] p-4 space-y-3" style={{ backgroundColor: CN.surface }}>
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: CN.well, color: CN.ink }}>
                <IcoLich className="w-5 h-5" />
              </div>
              <div>
                <p className="font-extrabold text-[15px]" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("search_hint_date")}</p>
                <p className="text-[12.5px] font-medium mt-0.5" style={{ color: CN.secondary }}>{t("search_hint_date_ex")}</p>
              </div>
            </div>
            <div className="h-px" style={{ backgroundColor: CN.canvas }} />
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: CN.well, color: CN.ink }}>
                <IcoNguoi className="w-5 h-5" />
              </div>
              <div>
                <p className="font-extrabold text-[15px]" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>{t("search_hint_worker")}</p>
                <p className="text-[12.5px] font-medium mt-0.5" style={{ color: CN.secondary }}>{t("search_hint_worker_ex")}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Results preview */}
      <AnimatePresence mode="wait">
        {q && flatItems !== null && (
          <motion.div key={q} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            {flatItems.length === 0 ? (
              <EmptyState variant="search" title={t("search_no_result")} description={label} />
            ) : (
              <div className="rounded-[28px] overflow-hidden p-2 space-y-1.5" style={{ backgroundColor: CN.surface }}>
                <div className="px-3 pt-2.5 pb-2 flex items-center justify-between">
                  <div>
                    <p className="font-extrabold text-[16px] tabular-nums" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                      {t("search_found")}{" "}
                      <span style={{ color: CN.accent }}>{flatItems.length} {t("search_count")}</span>
                    </p>
                    <p className="text-[12.5px] font-medium mt-0.5" style={{ color: CN.secondary }}>
                      {t("search_for")} {label}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: CN.well, color: CN.ink }}>
                    <List className="w-5 h-5" />
                  </div>
                </div>

                {flatItems.slice(0, 3).map((item, idx) => {
                  const dateObj = parseISO(item.date);
                  const displayWorker = isLamCong ? resolveLC(item.workerName, true) : resolveName(item.workerName, item.workerId, workers as any[]);
                  const displayGarden = isLamCong ? resolveLC(item.gardenOwnerName, false) : resolveName(item.gardenOwnerName, item.gardenOwnerId, gardenOwners as any[]);
                  return (
                    <motion.button
                      key={`${item.date}-${idx}`}
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => goToHistory(item)}
                      className="w-full px-3 py-3 rounded-[20px] flex items-center gap-3 text-left cursor-pointer"
                      style={{ backgroundColor: CN.canvas }}
                    >
                      <PastelAvatar name={displayWorker} seed={item.workerId || displayWorker} size={36} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-extrabold truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                            {displayWorker}
                          </span>
                          <span className="text-[12px] font-bold tabular-nums shrink-0" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>
                            {format(dateObj, "dd/MM/yyyy")}
                          </span>
                        </div>
                        <p className="text-[12px] font-medium truncate" style={{ color: CN.secondary }}>{displayGarden}</p>
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          {renderBadges(item, idx)}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 shrink-0" style={{ color: CN.tertiary }} />
                    </motion.button>
                  );
                })}

                {flatItems.length > 3 && (
                  <p className="py-1 text-[12px] font-semibold text-center" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>
                    {t("search_and")} {flatItems.length - 3} {t("search_more")}
                  </p>
                )}

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    addRecentSearch(query.trim());
                    setRecentSearches(getRecentSearches());
                    setView("results");
                  }}
                  className="w-full py-3.5 rounded-full font-extrabold text-[14.5px] flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: CN.ink, color: CN.inkInverse, fontFamily: CN.fontRounded }}
                >
                  <List className="w-4.5 h-4.5" />
                  {t("search_view")}
                  <ChevronRight className="w-4.5 h-4.5" />
                </motion.button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Recent */}
      {!q && recentSearches.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-[11px] uppercase font-extrabold px-2 tracking-wider" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>
            {t("search_recent")}
          </p>
          <div className="flex flex-wrap gap-2">
            {recentSearches.map((s, idx) => (
              <div
                key={idx}
                className="flex items-center gap-1.5 text-[13px] font-bold px-3.5 py-2 rounded-full"
                style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
              >
                <button type="button" onClick={() => setQuery(s)} className="cursor-pointer">{s}</button>
                <button
                  type="button"
                  onClick={() => { removeRecentSearch(s); setRecentSearches(getRecentSearches()); }}
                  className="p-0.5 rounded-full cursor-pointer"
                  style={{ color: CN.tertiary }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
