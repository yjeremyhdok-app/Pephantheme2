import { useState, useMemo } from "react";
import { useLanguage } from "@/hooks/use-language";
import { translations, type TranslationKey } from "@/i18n/translations";
import { ArrowLeft, Search, X, RotateCcw, Copy, Check, AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { useLocation } from "wouter";
import { CN } from "@/theme/cornerNook";

const SECTIONS: Array<{ title: string; keys: TranslationKey[] }> = [
  { title: "Điều hướng", keys: ["nav_today","nav_history","nav_totals","nav_advances","nav_settings"] },
  { title: "Ô chọn (Header)", keys: ["worker_label","worker_label_lc","garden_label","garden_label_lc","not_selected","pick_worker","pick_worker_lc","pick_garden","pick_garden_lc","no_workers","no_workers_lc","no_gardens","no_gardens_lc","add_in_settings","toast_worker_selected","toast_worker_selected_lc","toast_garden_selected","toast_garden_selected_lc","toast_signed_out","toast_dark_on","toast_light_on"] },
  { title: "Menu 3 chấm", keys: ["menu_sign_out","menu_sign_in","menu_settings","menu_about","menu_dark","menu_light","menu_guest"] },
  { title: "Loại công việc", keys: ["job_lam_cong","job_hai_ca_phe","job_hai_tieu"] },
  { title: "Hôm nay – Hái khoán", keys: ["price_dialog_title","price_hint","job_dialog_title","price_placeholder","price_unit","kg_total_label","erase_nums","col_label","add_col","daily_total","calc_income","today_income","divide_label","save_data","update_data"] },
  { title: "Thông báo lỗi", keys: ["val_loading","val_need_worker_hai","val_need_garden","val_need_price","val_need_worker_lc","val_need_garden_lc","warn_need_worker_hai","warn_need_garden","warn_need_worker_lc","warn_need_garden_lc"] },
  { title: "Hôm nay – Làm công", keys: ["lc_label","salary_label","overtime_label","reset_month","already_marked","not_marked","overtime_btn","day_num","ot_hours_label","ot_rate_label","confirm_btn","confirm_today","confirm_day","worked_stat","absent_stat","ot_stat","calc_month_income","month_income","legend_worked","legend_absent","legend_today","legend_hint","admin_salary_label","admin_salary_saved","admin_salary_need_sel","no_overtime","day_total","reset_confirm_title","reset_confirm_body","reset_btn","cancel_btn","save_salary_btn"] },
  { title: "Lịch sử", keys: ["history_title_hai","history_title_lc","no_data","no_worker_title","no_worker_body","edit_btn","delete_btn","confirm_delete","garden_owner_label","employer_label","attendance_start_hint","status_worked","status_absent"] },
  { title: "Tính tổng", keys: ["totals_title","worked_days_label","days_unit","absent_days","ot_hours_short","total_income","deducted_label","print_btn","deduct_btn","no_advances","advances_count","pick_deduct_title","pick_deduct_hint","no_advance_items","select_all","deselect_all","total_deduct","confirm_deduct","day_detail","status_worked_short","status_absent_short","admin_salary_row","no_ot_row","summary_title","worker_picker","owner_picker","print_days_label","print_ot_label","print_salary_label","print_ot_pay_label","print_total_label","print_slip_btn","deduct_row_label","kg_total_label_short","total_kg_label","total_income_label","per_person_label","records_count","no_records_found","tap_to_reveal","col_detail","day_income_label"] },
  { title: "Thiết lập (Settings)", keys: ["settings_title","job_type_section","in_use_badge","change_job","manage_workers","manage_workers_lc","manage_gardens","manage_gardens_lc","worker_placeholder","worker_placeholder_lc","garden_placeholder","garden_placeholder_lc","no_workers_yet","no_gardens_yet","confirm_del_worker","confirm_del_garden"] },
  { title: "Cài đặt (App Settings)", keys: ["app_settings_title","appearance","light_mode","dark_mode","in_use","language_section","lang_note","account_section","guest_mode","guest_limited","sync_pephan","sync_desc","sign_in_google","sign_out_btn","sync_data","sync_local_note","user_default","under_dev","feature_dev_title","ede_coming","understood"] },
  { title: "Chọn công việc", keys: ["job_sel_title","job_sel_sub","hai_khoan","hai_khoan_sub","lam_cong_sub","other_job","job_name_placeholder","go_back","pick_hai_type","ca_phe_price","tieu_price","change_in_settings"] },
  { title: "Chọn ngôn ngữ", keys: ["lang_sel_title","lang_sel_sub","lang_can_change","coming_soon","vi_label","vi_sub","ede_label","ede_sub"] },
  { title: "Màn hình đăng nhập", keys: ["login_sub","login_google_title","login_google_sub","login_or","login_guest_title","login_guest_sub"] },
  { title: "Trang giới thiệu", keys: ["about_tagline","about_version","about_intro_title","about_intro_body","about_features_title","about_feat_1","about_feat_2","about_feat_3","about_feat_4","about_feat_5","about_author_title","about_author_role"] },
  { title: "Tìm kiếm", keys: ["search_hint_title","search_hint_date","search_hint_date_ex","search_hint_worker","search_hint_worker_ex","search_no_data","search_no_result","search_found","search_count","search_for","search_more","search_view","search_ph_hai","search_ph_lc"] },
  { title: "Tab Ứng tiền", keys: ["advances_title","adv_page_title","adv_print_btn","adv_owner_label","adv_selection_hint","adv_total_label","adv_items_count","adv_add_title","adv_name_placeholder","adv_qty_placeholder","adv_price_placeholder","adv_err_name","adv_err_price","adv_add_btn","adv_list_title","adv_empty_title","adv_empty_sub","adv_edit_title","adv_edit_name_ph","adv_err_edit_name","adv_err_edit_price","adv_save_btn","adv_pick_worker","adv_pick_owner"] },
];

export default function TranslationAdminPage() {
  const [, navigate] = useLocation();
  const { edeOverrides, setEdeOverride, clearEdeOverride, resetAllEdeOverrides } = useLanguage();
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const changedCount = Object.keys(edeOverrides).length;

  const filtered = useMemo(() => {
    if (!q) return SECTIONS;
    return SECTIONS.map(sec => ({
      ...sec,
      keys: sec.keys.filter(k => {
        const vi = translations.vi[k] ?? "";
        const ede = edeOverrides[k] ?? translations.ede[k] ?? "";
        return k.includes(q) || vi.toLowerCase().includes(q) || ede.toLowerCase().includes(q);
      }),
    })).filter(sec => sec.keys.length > 0);
  }, [q, edeOverrides]);

  const handleExport = () => {
    if (changedCount === 0) {
      setNotice("Chưa có thay đổi nào để xuất.");
      setTimeout(() => setNotice(null), 2500);
      return;
    }
    const lines = Object.entries(edeOverrides)
      .map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`)
      .join("\n");
    const output = `// Êđê overrides — ${new Date().toLocaleDateString("vi-VN")}\n{\n${lines}\n}`;
    navigator.clipboard.writeText(output).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      setNotice("Không thể truy cập clipboard.");
      setTimeout(() => setNotice(null), 2500);
    });
  };

  const handleReset = () => {
    if (!confirmReset) { setConfirmReset(true); setTimeout(() => setConfirmReset(false), 3000); return; }
    resetAllEdeOverrides();
    setConfirmReset(false);
  };

  const toggleSection = (title: string) => {
    setCollapsed(c => ({ ...c, [title]: !c[title] }));
  };

  return (
    <div
      className="min-h-screen flex flex-col pb-32"
      style={{ backgroundColor: CN.canvas, fontFamily: CN.fontBody }}
    >
      {/* Sticky header */}
      <div className="sticky top-0 z-20 px-4 pt-3 pb-3 space-y-2.5" style={{ backgroundColor: CN.canvas }}>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate("/app-settings")}
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
            style={{ backgroundColor: CN.surface, color: CN.ink }}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0">
            <p
              className="font-extrabold text-[18px] leading-tight truncate"
              style={{ color: CN.ink, fontFamily: CN.fontRounded }}
            >
              Sửa bản dịch Êđê
            </p>
            {changedCount > 0 && (
              <p className="text-[12px] font-bold" style={{ color: CN.accent, fontFamily: CN.fontRounded }}>
                {changedCount} từ đã thay đổi
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-extrabold shrink-0 cursor-pointer active:scale-95 transition-transform"
            style={{
              backgroundColor: changedCount > 0 ? CN.ink : CN.surface,
              color: changedCount > 0 ? CN.inkInverse : CN.secondary,
              fontFamily: CN.fontRounded,
            }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Đã copy!" : "Export"}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-extrabold shrink-0 cursor-pointer active:scale-95 transition-transform"
            style={{
              backgroundColor: confirmReset ? CN.accent : CN.surface,
              color: confirmReset ? "#FFFFFF" : CN.secondary,
              fontFamily: CN.fontRounded,
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {confirmReset ? "Xác nhận?" : "Reset"}
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: CN.tertiary }} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Tìm từ cần sửa..."
            className="w-full pl-11 pr-10 py-3 rounded-full text-[14px] font-medium outline-none"
            style={{ backgroundColor: CN.surface, color: CN.ink }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: CN.well, color: CN.secondary }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Notice */}
      <div className="mx-4 mt-1 mb-2 rounded-[22px] p-3.5 flex items-start gap-2.5" style={{ backgroundColor: CN.accentSoft }}>
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: CN.accent }} />
        <p className="text-[12.5px] font-medium leading-relaxed" style={{ color: CN.ink }}>
          {notice ?? "Bản dịch sửa được lưu trên thiết bị này. Sau khi hoàn chỉnh, bấm Export để sao chép."}
        </p>
      </div>

      {/* Sections */}
      <div className="flex-1 px-4 py-2 space-y-2.5">
        {filtered.length === 0 && (
          <div className="rounded-[28px] p-10 text-center" style={{ backgroundColor: CN.surface, color: CN.secondary }}>
            <Search className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="font-bold text-[14px]" style={{ fontFamily: CN.fontRounded }}>Không tìm thấy từ nào</p>
          </div>
        )}

        {filtered.map(section => {
          const isOpen = !collapsed[section.title];
          const changedInSection = section.keys.filter(k => edeOverrides[k] !== undefined).length;

          return (
            <div key={section.title} className="rounded-[26px] overflow-hidden" style={{ backgroundColor: CN.surface }}>
              <button
                type="button"
                onClick={() => toggleSection(section.title)}
                className="w-full flex items-center justify-between px-4 py-3.5 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="font-extrabold text-[15px] truncate"
                    style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    {section.title}
                  </span>
                  <span className="text-[12px] font-bold tabular-nums" style={{ color: CN.tertiary, fontFamily: CN.fontRounded }}>
                    {section.keys.length}
                  </span>
                  {changedInSection > 0 && (
                    <span
                      className="text-[11px] px-2 py-0.5 rounded-full font-extrabold"
                      style={{ backgroundColor: CN.accentSoft, color: CN.accent, fontFamily: CN.fontRounded }}
                    >
                      {changedInSection} sửa
                    </span>
                  )}
                </div>
                {isOpen
                  ? <ChevronDown className="w-4 h-4 shrink-0" style={{ color: CN.secondary }} />
                  : <ChevronRight className="w-4 h-4 shrink-0" style={{ color: CN.secondary }} />
                }
              </button>

              {isOpen && (
                <div className="px-3 pb-3 space-y-2">
                  {section.keys.map(key => {
                    const viVal = translations.vi[key] ?? "";
                    const edeDefault = translations.ede[key] ?? "";
                    const current = edeOverrides[key] ?? edeDefault;
                    const isChanged = edeOverrides[key] !== undefined && edeOverrides[key] !== edeDefault;

                    return (
                      <div key={key} className="rounded-[18px] p-2.5" style={{ backgroundColor: CN.canvas }}>
                        <div className="flex items-center justify-between gap-2 mb-1.5 px-1">
                          <code className="text-[10.5px] font-mono" style={{ color: CN.secondary }}>
                            {key}
                          </code>
                          {isChanged && (
                            <button
                              type="button"
                              onClick={() => clearEdeOverride(key)}
                              className="text-[11px] font-bold flex items-center gap-0.5 cursor-pointer"
                              style={{ color: CN.accent, fontFamily: CN.fontRounded }}
                            >
                              <RotateCcw className="w-3 h-3" /> hoàn
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-[14px] p-2.5" style={{ backgroundColor: CN.surface }}>
                            <p className="text-[9.5px] font-extrabold uppercase tracking-wide mb-0.5" style={{ color: CN.tertiary, fontFamily: CN.fontRounded }}>
                              Tiếng Việt
                            </p>
                            <p className="text-[12px] leading-relaxed break-words" style={{ color: CN.text }}>
                              {viVal}
                            </p>
                          </div>

                          <div
                            className="rounded-[14px] p-2.5"
                            style={{ backgroundColor: isChanged ? CN.accentSoft : CN.well }}
                          >
                            <p
                              className="text-[9.5px] font-extrabold uppercase tracking-wide mb-0.5"
                              style={{ color: isChanged ? CN.accent : CN.secondary, fontFamily: CN.fontRounded }}
                            >
                              Êđê {isChanged ? "✎" : ""}
                            </p>
                            <textarea
                              value={current}
                              onChange={e => setEdeOverride(key, e.target.value)}
                              rows={current.length > 40 ? 2 : 1}
                              className="w-full text-[12px] leading-relaxed bg-transparent outline-none resize-none"
                              style={{ color: CN.ink }}
                              spellCheck={false}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
