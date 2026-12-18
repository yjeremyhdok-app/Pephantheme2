/**
 * storage-keys.ts
 * ───────────────
 * Nguồn sự thật duy nhất cho tất cả localStorage keys của app.
 * Không hardcode string "pephan_..." ở bất kỳ đâu khác ngoài file này.
 */

// ── Auth / identity ──────────────────────────────────────────────────────────
export const KEYS = {
  currentUid:    "pephan_current_uid",
  langSelected:  "pephan_lang_selected",
  language:      "pephan_language",
  introSeen:     "pephan_intro_seen_v1",
  tourDone:      "pephan_tour_done",
  soundEnabled:  "pephan_sound_enabled",
  deletePin:     "pephan_delete_pin",

  // ── Local DB ────────────────────────────────────────────────────────────────
  dbWorkers:     "pephan_local_workers",
  dbGardens:     "pephan_local_garden_owners",
  dbRecords:     "pephan_local_records",
  dbNextId:      "pephan_local_next_id",

  // ── Custom jobs ─────────────────────────────────────────────────────────────
  customJobs:    "pephan_custom_hai_khoans",
  combineMode:   "pephan_combine_mode",
  secJobNames:   "pephan_sec_job_names",
} as const;

// ── Per-user keys (cần uid) ──────────────────────────────────────────────────
export const userKeys = {
  workerId:     (uid: string) => `pephan_workerId_${uid}`,
  gardenId:     (uid: string) => `pephan_gardenOwnerId_${uid}`,
  jobType:      (uid: string) => `pephan_jobType_${uid}`,
  workerCount:  (uid: string) => `pephan_workerCount_${uid}`,
  price:        (uid: string, wid: number) => `pephan_price_${uid}_${wid}`,
  haiMode:      (uid: string, jobType: string | null) => `pephan_hai_mode_${jobType}_${uid}`,
} as const;

// ── Per-worker / per-garden keys ─────────────────────────────────────────────
export const workerKeys = {
  lcAttendance: (uid: string, wid: string, gid: string) =>
    `pephan_lc_attendance_${uid}_w${wid}_g${gid}`,
  haiNgayAttendance: (uid: string, wid: string, gid: string, jobType: string) =>
    `pephan_hai_ngay_attendance_${jobType}_${uid}_w${wid}_g${gid}`,
  lcPeriods:    (uid: string, wid: string, gid: string) =>
    `pephan_lc_periods_${uid}_w${wid}_g${gid}`,
  khoanPeriods: (jobType: string, uid: string, wid: string, gid: string) =>
    `pephan_khoan_periods_${jobType}_${uid}_w${wid}_g${gid}`,
  adminSalary:  (uid: string, wid: string) => `pephan_lc_admin_salary_${uid}_w${wid}`,
  overtimeRate: (uid: string, wid: string) => `pephan_lc_overtime_rate_${uid}_w${wid}`,
  wslots:       (uid: string, wid: string, date: string) =>
    `pephan_wslots_${uid}_w${wid}_${date}`,
} as const;

// ── Hái khoán / tính khoán keys ─────────────────────────────────────────────

/** Prefix cho các calcType giống tính hố */
export function calcTypeStoragePrefix(ct?: string | null): string {
  if (ct === "bao") return "pephan_bao";
  if (ct === "san_luong_kg") return "pephan_slkg";
  return "pephan_ho";
}

export const khoanKeys = {
  extra: (jt: string, wid: number, gid: number, date: string, ct?: string | null) =>
    ct
      ? `pephan_khoan_extra_${jt}_${ct}_${wid}_${gid}_${date}`
      : `pephan_khoan_extra_${jt}_${wid}_${gid}_${date}`,

  session: (jt: string, date: string, ct?: string | null) =>
    `${calcTypeStoragePrefix(ct)}_session_${jt}_${date}`,

  count: (jt: string, date: string, workerKey: string, ct?: string | null) =>
    `${calcTypeStoragePrefix(ct)}_count_${jt}_${workerKey}_${date}`,

  lamChung: (jt: string, date: string, ct?: string | null) =>
    `${calcTypeStoragePrefix(ct)}_lam_chung_${jt}_${date}`,
} as const;

export const dayDeductKeys = {
  forJob: (jobType: string, ownerId: number, workerId: number) =>
    `pephan_day_deduct_${jobType}_${ownerId}_${workerId}`,
} as const;

export const priceKeys = {
  recentPrices: (jobType: string) => `pephan_recent_prices_${jobType}`,
  extraPrices:  (jobType: string) => `pephan_extra_prices_${jobType}`,
} as const;

export const secondaryJobKeys = {
  entry: (uid: string, wid: number, gid: number, mainJobType: string, date: string) =>
    `pephan_secondary_${uid}_${wid}_${gid}_${mainJobType}_${date}`,
  prefix: (uid: string, wid: number, gid: number, mainJobType: string) =>
    `pephan_secondary_${uid}_${wid}_${gid}_${mainJobType}_`,
} as const;
