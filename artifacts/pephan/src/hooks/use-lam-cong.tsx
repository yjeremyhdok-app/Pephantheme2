import { useState, createContext, useContext, useEffect } from "react";
import { KEYS, workerKeys } from "@/lib/storage-keys";
import { useAppState } from "@/hooks/use-app-state";

export type DayStatus = "worked" | "absent";

export type DayRecord = {
  status: DayStatus;
  overtimeHours: number;
  workerCount?: number;
  customHours?: number;
  workerName?: string;
  gardenOwnerName?: string;
  adminSalarySnapshot?: number;
  overtimeRateSnapshot?: number;
  jobType?: string;
};

/** A closed work period — date range only; attendance data stays in lcAttendance. */
export type WorkPeriod = {
  id: string;
  startDate: string; // "yyyy-MM-dd"
  endDate: string;   // "yyyy-MM-dd"
  /** Exact work dates captured when the period is closed. */
  dates?: string[];
  boundarySource?: "selected" | "migrated";
};

type LamCongState = {
  attendance: { [date: string]: DayRecord };
  adminSalary: number;
  overtimeRate: number;
  currentOvertimeHours: number;
  periods: WorkPeriod[];
  markDay: (date: string, status: DayStatus, overtimeHours?: number, workerCount?: number, customHours?: number, workerName?: string, gardenOwnerName?: string, adminSalary?: number, overtimeRate?: number, jobType?: string) => void;
  setAdminSalaryDisplay: (v: number) => void;
  setOvertimeRateDisplay: (v: number) => void;
  unmarkDay: (date: string) => void;
  resetAll: () => void;
  clearDisplay: () => void;
  setAdminSalary: (v: number) => void;
  setOvertimeRate: (v: number) => void;
  setCurrentOvertimeHours: (h: number) => void;
  updateDayWorkerCount: (date: string, count: number) => void;
  endPeriod: (endDate: string, sourceDates?: string[]) => boolean;
};

const LamCongContext = createContext<LamCongState | null>(null);

function getUid(): string {
  try { return localStorage.getItem(KEYS.currentUid) || "guest"; }
  catch { return "guest"; }
}

function getWid(): string {
  try {
    const uid = getUid();
    return localStorage.getItem(`pephan_workerId_${uid}`) || "none";
  } catch { return "none"; }
}

function getGid(): string {
  try {
    const uid = getUid();
    return localStorage.getItem(`pephan_gardenOwnerId_${uid}`) || "none";
  } catch { return "none"; }
}

function isSeparateAttendanceJob(jobType: string | null | undefined): jobType is string {
  return !!jobType && jobType !== "lam_cong";
}

function parseAttendance(raw: string | null): { [date: string]: DayRecord } {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function loadAttendance(uid: string, wid: string, gid: string, jobType?: string | null): { [date: string]: DayRecord } {
  const legacy = parseAttendance(localStorage.getItem(workerKeys.lcAttendance(uid, wid, gid)));
  if (!isSeparateAttendanceJob(jobType)) return legacy;

  // New hái ngày data is isolated by job type. Read tagged legacy entries as
  // a one-way compatibility bridge, without importing untagged làm công data.
  const legacyForJob = Object.fromEntries(
    Object.entries(legacy).filter(([, record]) => record.jobType === jobType),
  );
  const separate = parseAttendance(
    localStorage.getItem(workerKeys.haiNgayAttendance(uid, wid, gid, jobType)),
  );
  return { ...legacyForJob, ...separate };
}

function saveAttendance(
  uid: string,
  wid: string,
  gid: string,
  jobType: string | null | undefined,
  attendance: { [date: string]: DayRecord },
) {
  const key = isSeparateAttendanceJob(jobType)
    ? workerKeys.haiNgayAttendance(uid, wid, gid, jobType)
    : workerKeys.lcAttendance(uid, wid, gid);
  localStorage.setItem(key, JSON.stringify(attendance));
}

function normalizeJobType(jobType?: string | null): string {
  return jobType || "hai_ca_phe";
}

function loadRecordedDates(uid: string, wid: string, gid: string, jobType?: string | null): string[] {
  const dates = new Set<string>();
  try {
    const records = JSON.parse(localStorage.getItem(KEYS.dbRecords) || "[]");
    const wantedJob = normalizeJobType(jobType);
    for (const record of Array.isArray(records) ? records : []) {
      if (
        String(record.workerId) === wid &&
        String(record.gardenOwnerId) === gid &&
        normalizeJobType(record.jobType) === wantedJob &&
        typeof record.date === "string"
      ) {
        dates.add(record.date.slice(0, 10));
      }
    }
  } catch {}

  const attendance = loadAttendance(uid, wid, gid, jobType);
  for (const [date, record] of Object.entries(attendance)) {
    if (record.status === "worked") dates.add(date.slice(0, 10));
  }
  return [...dates].sort();
}

function todayKey(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function isNextCalendarDate(previous: string, next: string): boolean {
  const date = new Date(`${previous}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10) === next;
}

function loadPeriods(uid: string, wid: string, gid: string, jobType?: string | null): WorkPeriod[] {
  try {
    const key = isSeparateAttendanceJob(jobType)
      ? workerKeys.khoanPeriods(jobType, uid, wid, gid)
      : workerKeys.lcPeriods(uid, wid, gid);
    const s = localStorage.getItem(key);
    const raw = s ? JSON.parse(s) : [];
    if (!Array.isArray(raw)) return [];
    const normalized = raw.map((period: WorkPeriod) => ({
      ...period,
      startDate: period.startDate.slice(0, 10),
      endDate: period.endDate.slice(0, 10),
      boundarySource: period.boundarySource,
      dates: Array.isArray(period.dates)
        ? [...new Set(period.dates.map(date => date.slice(0, 10)))].sort()
        : undefined,
    }));

    // Older periods only stored start/end. Rebuild their exact work dates from
    // the same local sources used by the Làm công history.
    const recordedDates = loadRecordedDates(uid, wid, gid, jobType);
    const repaired = normalized.map((period, index) => {
      const previousEnd = index > 0 ? normalized[index - 1].endDate : null;
      const sourceDates = period.dates?.length
        ? period.dates
        : recordedDates.filter(date =>
            date <= period.endDate && (!previousEnd || date > previousEnd),
          );
      if (sourceDates.length === 0) return period;

      // A previous version always closed at today's date, even when the user
      // had selected an earlier calendar day. Repair that legacy shape once.
      const legacyEndWasToday = !period.boundarySource && period.endDate === todayKey();
      const dates = legacyEndWasToday
        ? sourceDates.reduce<string[]>((result, date) => {
            if (result.length === 0 || isNextCalendarDate(result[result.length - 1], date)) {
              result.push(date);
            }
            return result;
          }, [])
        : sourceDates;
      const repairedEndDate = legacyEndWasToday && dates.length
        ? dates[dates.length - 1]
        : period.endDate;
      return {
        ...period,
        startDate: dates[0],
        endDate: repairedEndDate,
        dates,
        boundarySource: legacyEndWasToday ? "migrated" : period.boundarySource,
      };
    });

    if (JSON.stringify(repaired) !== JSON.stringify(normalized)) {
      localStorage.setItem(key, JSON.stringify(repaired));
    }
    return repaired;
  } catch { return []; }
}

export function periodContainsDate(period: WorkPeriod, date: string): boolean {
  const normalizedDate = date.slice(0, 10);
  if (period.dates?.length) return period.dates.includes(normalizedDate);
  return normalizedDate >= period.startDate.slice(0, 10) && normalizedDate <= period.endDate.slice(0, 10);
}

export function LamCongProvider({ children }: { children: React.ReactNode }) {
  const { jobType } = useAppState();
  const uid = getUid();
  const wid = getWid();
  const gid = getGid();

  const [attendance, setAttendanceState] = useState<{ [date: string]: DayRecord }>(() => loadAttendance(uid, wid, gid, jobType));
  const [adminSalary, setAdminSalaryState] = useState<number>(() => {
    return parseInt(localStorage.getItem(workerKeys.adminSalary(uid, wid)) || "200", 10);
  });
  const [overtimeRate, setOvertimeRateState] = useState<number>(() => {
    return parseInt(localStorage.getItem(workerKeys.overtimeRate(uid, wid)) || "30", 10);
  });
  const [currentOvertimeHours, setCurrentOvertimeHoursState] = useState(0);
  const [periods, setPeriodsState] = useState<WorkPeriod[]>(() => loadPeriods(uid, wid, gid, jobType));

  useEffect(() => {
    const reload = () => {
      const newUid = getUid();
      const newWid = getWid();
      const newGid = getGid();
      setAttendanceState(loadAttendance(newUid, newWid, newGid, jobType));
      setPeriodsState(loadPeriods(newUid, newWid, newGid, jobType));
      setAdminSalaryState(parseInt(localStorage.getItem(workerKeys.adminSalary(newUid, newWid)) || "200", 10));
      setOvertimeRateState(parseInt(localStorage.getItem(workerKeys.overtimeRate(newUid, newWid)) || "30", 10));
      setCurrentOvertimeHoursState(0);
    };
    window.addEventListener("storage", reload);
    window.addEventListener("pephan:uid-changed", reload);
    window.addEventListener("pephan:worker-changed", reload);
    window.addEventListener("pephan:garden-changed", reload);
    window.addEventListener("pephan:periods-changed", reload);
    reload();
    return () => {
      window.removeEventListener("storage", reload);
      window.removeEventListener("pephan:uid-changed", reload);
      window.removeEventListener("pephan:worker-changed", reload);
      window.removeEventListener("pephan:garden-changed", reload);
      window.removeEventListener("pephan:periods-changed", reload);
    };
  }, [jobType]);

  const markDay = (date: string, status: DayStatus, overtimeHours = 0, workerCount?: number, customHours?: number, workerName?: string, gardenOwnerName?: string, salarySnap?: number, otRateSnap?: number, jobTypeArg?: string) => {
    const uid = getUid();
    const wid = getWid();
    const gid = getGid();
    const effectiveJobType = jobTypeArg ?? (isSeparateAttendanceJob(jobType) ? jobType : "lam_cong");
    const existing = attendance[date];
    const record: DayRecord = {
      status,
      overtimeHours: customHours !== undefined ? 0 : overtimeHours,
      workerCount: workerCount ?? existing?.workerCount,
      customHours,
      workerName: workerName ?? existing?.workerName,
      gardenOwnerName: gardenOwnerName ?? existing?.gardenOwnerName,
      adminSalarySnapshot: salarySnap ?? existing?.adminSalarySnapshot,
      overtimeRateSnapshot: otRateSnap ?? existing?.overtimeRateSnapshot,
      jobType: effectiveJobType,
    };
    const updated = { ...attendance, [date]: record };
    setAttendanceState(updated);
    saveAttendance(uid, wid, gid, effectiveJobType, updated);
  };

  const setAdminSalaryDisplay = (v: number) => setAdminSalaryState(v);
  const setOvertimeRateDisplay = (v: number) => setOvertimeRateState(v);

  const unmarkDay = (date: string) => {
    const uid = getUid();
    const wid = getWid();
    const gid = getGid();
    const updated = { ...attendance };
    delete updated[date];
    setAttendanceState(updated);
    saveAttendance(uid, wid, gid, jobType, updated);
    if (isSeparateAttendanceJob(jobType)) {
      const legacyKey = workerKeys.lcAttendance(uid, wid, gid);
      const legacy = parseAttendance(localStorage.getItem(legacyKey));
      if (legacy[date]?.jobType === jobType) {
        delete legacy[date];
        localStorage.setItem(legacyKey, JSON.stringify(legacy));
      }
    }
  };

  const resetAll = () => {
    const uid = getUid();
    const wid = getWid();
    const gid = getGid();
    setAttendanceState({});
    const key = isSeparateAttendanceJob(jobType)
      ? workerKeys.haiNgayAttendance(uid, wid, gid, jobType)
      : workerKeys.lcAttendance(uid, wid, gid);
    localStorage.removeItem(key);
    if (isSeparateAttendanceJob(jobType)) {
      const legacyKey = workerKeys.lcAttendance(uid, wid, gid);
      const legacy = parseAttendance(localStorage.getItem(legacyKey));
      const remaining = Object.fromEntries(
        Object.entries(legacy).filter(([, record]) => record.jobType !== jobType),
      );
      localStorage.setItem(legacyKey, JSON.stringify(remaining));
    }
  };

  const clearDisplay = () => {
    setAttendanceState({});
  };

  const setAdminSalary = (v: number) => {
    const uid = getUid();
    const wid = getWid();
    setAdminSalaryState(v);
    localStorage.setItem(workerKeys.adminSalary(uid, wid), v.toString());
  };

  const setOvertimeRate = (v: number) => {
    const uid = getUid();
    const wid = getWid();
    setOvertimeRateState(v);
    localStorage.setItem(workerKeys.overtimeRate(uid, wid), v.toString());
  };

  const setCurrentOvertimeHours = (h: number) => setCurrentOvertimeHoursState(h);

  const updateDayWorkerCount = (date: string, count: number) => {
    const uid = getUid();
    const wid = getWid();
    const gid = getGid();
    const existing = attendance[date];
    if (!existing) return;
    const updated = { ...attendance, [date]: { ...existing, workerCount: count } };
    setAttendanceState(updated);
    saveAttendance(uid, wid, gid, jobType, updated);
  };

  /**
   * End the current work period at endDate.
   * Determines startDate from: either the earliest lam_cong day in attendance (if no
   * prior periods) or the day after the last closed period's endDate.
   * Returns true if a period was created, false if there were no worked days to close.
   */
  const endPeriod = (endDate: string, sourceDates?: string[]): boolean => {
    const uid = getUid();
    const wid = getWid();
    const gid = getGid();

    // Khoán periods use saved record dates supplied by the khoán screen.
    // Làm công keeps using its attendance dates, preserving the old behavior.
    const periodDates = sourceDates ?? Object.entries(attendance)
      .filter(([, rec]) => !rec.jobType || rec.jobType === "lam_cong")
      .map(([d]) => d)
      .sort();
    const allRecordedDates = loadRecordedDates(uid, wid, gid, jobType);
    const completePeriodDates = [...new Set([
      ...allRecordedDates,
      ...periodDates.map(date => date.slice(0, 10)),
    ])].sort();

    let startDate: string;
    if (periods.length === 0) {
      if (completePeriodDates.length === 0) return false;
      startDate = completePeriodDates[0];
    } else {
      const lastEnd = periods[periods.length - 1].endDate;
      // startDate = day after last period's endDate
      const d = new Date(lastEnd);
      d.setDate(d.getDate() + 1);
      startDate = d.toISOString().slice(0, 10);
    }

    // Check there's at least one day in this range
    const workedInRange = completePeriodDates.filter(d => d >= startDate && d <= endDate);
    if (workedInRange.length === 0) return false;

    const newPeriod: WorkPeriod = {
      id: `period_${Date.now()}`,
      startDate,
      endDate,
      dates: [...new Set(workedInRange.map(date => date.slice(0, 10)))].sort(),
      boundarySource: "selected",
    };

    const updatedPeriods = [...periods, newPeriod];
    setPeriodsState(updatedPeriods);
    try {
      const key = isSeparateAttendanceJob(jobType)
        ? workerKeys.khoanPeriods(jobType, uid, wid, gid)
        : workerKeys.lcPeriods(uid, wid, gid);
      localStorage.setItem(key, JSON.stringify(updatedPeriods));
    } catch {}
    window.dispatchEvent(new CustomEvent("pephan:periods-changed"));
    return true;
  };

  return (
    <LamCongContext.Provider value={{
      attendance, adminSalary, overtimeRate, currentOvertimeHours, periods,
      markDay, unmarkDay, resetAll, clearDisplay, setAdminSalary, setOvertimeRate, setCurrentOvertimeHours,
      updateDayWorkerCount, setAdminSalaryDisplay, setOvertimeRateDisplay, endPeriod,
    }}>
      {children}
    </LamCongContext.Provider>
  );
}

export function useLamCong() {
  const ctx = useContext(LamCongContext);
  if (!ctx) throw new Error("useLamCong must be inside LamCongProvider");
  return ctx;
}

export function calcDayIncome(
  adminSalary: number,
  overtimeRate: number,
  overtimeHours: number,
  customHours?: number
): number {
  if (customHours !== undefined && customHours > 0) {
    return ((adminSalary / 8) * customHours) * 1000;
  }
  return (adminSalary + overtimeRate * overtimeHours) * 1000;
}
