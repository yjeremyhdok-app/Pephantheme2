/**
 * job-types.ts
 * ────────────
 * Constants cho tất cả job type strings.
 * Không hardcode "hai_ca_phe", "lam_cong"... ở nơi khác.
 */

export const JOB_TYPES = {
  HAI_CA_PHE: "hai_ca_phe",
  HAI_TIEU:   "hai_tieu",
  LAM_CONG:   "lam_cong",
} as const;

export type BuiltinJobType = typeof JOB_TYPES[keyof typeof JOB_TYPES];

export const CALC_TYPES = {
  KG:          "kg",
  HO:          "ho",
  SAO_HECTA:   "sao_hecta",
  BAO:         "bao",
  SAN_LUONG_KG: "san_luong_kg",
} as const;

export type KhoanCalcType = typeof CALC_TYPES[keyof typeof CALC_TYPES];

/** Kiểm tra có phải job hái (cà phê hoặc tiêu) không */
export function isHarvestJob(jobType: string | null): boolean {
  return jobType === JOB_TYPES.HAI_CA_PHE || jobType === JOB_TYPES.HAI_TIEU;
}

/** Kiểm tra có phải custom job (không phải builtin) không */
export function isCustomJob(jobType: string | null): boolean {
  if (!jobType) return false;
  return !Object.values(JOB_TYPES).includes(jobType as BuiltinJobType);
}

/** Các calcType dùng UI kiểu "tính hố" (nhập số đếm + đơn giá) */
export const HO_LIKE_CALC_TYPES: KhoanCalcType[] = [
  CALC_TYPES.HO,
  CALC_TYPES.BAO,
  CALC_TYPES.SAN_LUONG_KG,
];

export function isHoLikeCalcType(ct: string | null | undefined): boolean {
  return HO_LIKE_CALC_TYPES.includes(ct as KhoanCalcType);
}
