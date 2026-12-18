import { useState, useEffect, useRef, useCallback } from "react";
import PinDialog from "@/components/PinDialog";
import { hasPin } from "@/lib/pin";
import { Plus, Trash2, Divide, X, Pencil, ChevronDown } from "lucide-react";
import { IcoNguoi, IcoPrint, IcoWallet, IcoCart, IcoAlertCircle } from "@/components/icons/AppIcons";
import { IconKhoan, IconThemChu } from "@/components/icons";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useAppState } from "@/hooks/use-app-state";
import { useT } from "@/hooks/use-language";
import { useUITheme } from "@/hooks/use-ui-theme";
import { CN } from "@/theme/cornerNook";
import { PastelAvatar } from "@/components/corner-nook/CornerNookPrimitives";
// @ts-ignore
import { useGetWorkers, useGetGardenOwners } from "@/lib/local-api-hooks";

const CUSTOM_JOBS_KEY = "pephan_custom_hai_khoans";
function getCustomJobList(): { key: string; label: string }[] {
  try { return JSON.parse(localStorage.getItem(CUSTOM_JOBS_KEY) || "[]"); }
  catch { return []; }
}
function getCustomJobLabel(key: string): string {
  return getCustomJobList().find(j => j.key === key)?.label ?? key;
}

function shortMoney(amount: number): string {
  const k = Math.round(amount / 1000);
  return k.toLocaleString("vi-VN") + "k";
}

function fullMoney(amount: number): string {
  return amount.toLocaleString("vi-VN") + "k";
}

type AdvanceItem = {
  id: string;
  name: string;
  quantity: string | number;
  price: number;
  date: string;
  sharedWorkerIds?: number[];
};

function buildKey(ownerId: number | null, workerId: number | null) {
  return `pephan_advances_${ownerId ?? 0}_${workerId ?? 0}`;
}

function loadItems(key: string): AdvanceItem[] {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : [];
  } catch { return []; }
}

function saveItems(key: string, items: AdvanceItem[]) {
  localStorage.setItem(key, JSON.stringify(items));
}

export default function AdvancesPage() {
  const { gardenOwnerId, setGardenOwnerId, workerId, setWorkerId, jobType } = useAppState();
  const { data: workers, isFetched: workersFetched } = useGetWorkers();
  const { data: gardenOwners, isFetched: gardensFetched } = useGetGardenOwners();
  const t = useT();
  const { preset } = useUITheme();

  const storageKey = buildKey(gardenOwnerId, workerId);

  const [items, setItems] = useState<AdvanceItem[]>(() => loadItems(storageKey));
  const [divideBy, setDivideBy] = useState<number | null>(null);
  const [showCustomDivide, setShowCustomDivide] = useState(false);
  const [customDivideInput, setCustomDivideInput] = useState("");
  const [editingItem, setEditingItem] = useState<AdvanceItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editError, setEditError] = useState("");
  const [isWorkerSheetOpen, setIsWorkerSheetOpen] = useState(false);
  const [isGardenSheetOpen, setIsGardenSheetOpen] = useState(false);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [addName, setAddName] = useState("");
  const [addQuantity, setAddQuantity] = useState("");
  const [addPrice, setAddPrice] = useState("");
  const [addError, setAddError] = useState("");
  const [addSharedWorkerIds, setAddSharedWorkerIds] = useState<number[]>([]);
  const [editSharedWorkerIds, setEditSharedWorkerIds] = useState<number[]>([]);

  const showValidation = (msg: string) => {
    setValidationMsg(msg);
    setTimeout(() => setValidationMsg(null), 2500);
  };

  const activeWorker = (workers as any[])?.find((w: any) => w.id === workerId);
  const activeGarden = (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId);

  const validateSelection = (): boolean => {
    if (!workersFetched || !gardensFetched) { showValidation(t("val_loading")); return false; }
    if (!workerId || !activeWorker) { showValidation(t("val_need_worker_lc")); return false; }
    if (!gardenOwnerId || !activeGarden) { showValidation(t("val_need_garden")); return false; }
    return true;
  };

  useEffect(() => {
    setItems(loadItems(storageKey));
  }, [storageKey]);

  const workerName = (workers as any[])?.find((w: any) => w.id === workerId)?.name || (workerId ? `#${workerId}` : t("not_selected"));
  const ownerName = (gardenOwners as any[])?.find((g: any) => g.id === gardenOwnerId)?.name || (gardenOwnerId ? `#${gardenOwnerId}` : t("not_selected"));

  const handleAdd = () => {
    if (!validateSelection()) return;
    if (!addName.trim()) { setAddError(t("adv_err_name")); return; }
    if (!addPrice || isNaN(+addPrice) || +addPrice <= 0) { setAddError(t("adv_err_price")); return; }
    setAddError("");

    const shareWorkers = addSharedWorkerIds.length > 1 ? [...addSharedWorkerIds] : undefined;
    const newItem: AdvanceItem = {
      id: Date.now().toString(),
      name: addName.trim(),
      quantity: addQuantity.trim() || "",
      price: Math.round(+addPrice * 1000),
      date: new Date().toLocaleDateString("vi-VN"),
      sharedWorkerIds: shareWorkers,
    };

    // Save to all selected workers' storage (shared advance)
    const saveTargets = addSharedWorkerIds.length > 0 ? addSharedWorkerIds : (workerId ? [workerId] : []);
    for (const wid of saveTargets) {
      const key = buildKey(gardenOwnerId, wid);
      const existing = loadItems(key);
      saveItems(key, [newItem, ...existing]);
    }
    setItems(loadItems(storageKey));
    setAddName("");
    setAddQuantity("");
    setAddPrice("");
    setShowAddDialog(false);
  };

  const [showPinVerify, setShowPinVerify] = useState(false);
  const pendingPinAction = useRef<(() => void) | null>(null);
  const requirePin = useCallback((action: () => void) => {
    if (hasPin()) { pendingPinAction.current = action; setShowPinVerify(true); }
    else { action(); }
  }, []);

  const doDelete = (id: string) => {
    const updated = items.filter(i => i.id !== id);
    setItems(updated);
    saveItems(storageKey, updated);
  };

  const handleDelete = (id: string) => requirePin(() => doDelete(id));

  const openEdit = (item: AdvanceItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditQuantity(item.quantity ? String(item.quantity) : "");
    setEditPrice((item.price / 1000).toString());
    setEditError("");
    setEditSharedWorkerIds(item.sharedWorkerIds ?? (workerId ? [workerId] : []));
  };

  const handleEditSave = () => {
    if (!editName.trim()) { setEditError(t("adv_err_edit_name")); return; }
    if (!editPrice || isNaN(+editPrice) || +editPrice <= 0) { setEditError(t("adv_err_edit_price")); return; }
    if (!editingItem) return;
    const newShared = editSharedWorkerIds.length > 1 ? editSharedWorkerIds : undefined;
    const updatedItem: AdvanceItem = {
      ...editingItem,
      name: editName.trim(),
      quantity: editQuantity.trim() || "",
      price: Math.round(+editPrice * 1000),
      sharedWorkerIds: newShared,
    };
    // Update in all relevant workers' storage
    const allTargets = new Set([
      ...(editingItem.sharedWorkerIds ?? (workerId ? [workerId] : [])),
      ...(newShared ?? (workerId ? [workerId] : [])),
    ]);
    for (const wid of allTargets) {
      const key = buildKey(gardenOwnerId, wid);
      const existing = loadItems(key);
      const inOld = (editingItem.sharedWorkerIds ?? [workerId]).includes(wid);
      const inNew = (newShared ?? [workerId]).includes(wid);
      if (inNew) {
        // Update or add
        const has = existing.find(x => x.id === updatedItem.id);
        const nextList = has
          ? existing.map(x => x.id === updatedItem.id ? updatedItem : x)
          : [updatedItem, ...existing];
        saveItems(key, nextList);
      } else if (inOld && !inNew) {
        // Remove from this worker
        saveItems(key, existing.filter(x => x.id !== updatedItem.id));
      }
    }
    setItems(loadItems(storageKey));
    setEditingItem(null);
  };

  const perPersonTotal = items.reduce((sum, i) => {
    const share = i.sharedWorkerIds && i.sharedWorkerIds.length > 1
      ? Math.round(i.price / i.sharedWorkerIds.length)
      : i.price;
    return sum + share;
  }, 0);
  const grandTotal = perPersonTotal;
  const displayGrand = divideBy ? Math.round(grandTotal / divideBy) : grandTotal;

  const noSelection = !activeWorker || !activeGarden;

  const handlePrint = () => {
    if (!validateSelection()) return;
    const now = new Date();
    const dateStr = now.toLocaleDateString("vi-VN", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    const timeStr = now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

    const rows = items.map((item, idx) => {
      const shareCount = item.sharedWorkerIds && item.sharedWorkerIds.length > 1 ? item.sharedWorkerIds.length : 1;
      const perPersonAmt = shareCount > 1 ? Math.round(item.price / shareCount) : item.price;
      const splitBadge = shareCount > 1
        ? `<span style="font-size:10px;color:#7c3aed;font-weight:700;margin-left:4px">÷${shareCount} ${t("worker_unit_person")}</span>`
        : "";
      const perPersonStr = shareCount > 1
        ? `<div style="font-size:10px;color:#6b7280;text-align:right">→ ${fullMoney(perPersonAmt)}/${t("worker_unit_person")}</div>`
        : "";
      return `
      <tr>
        <td style="text-align:center;padding:7px 6px;border-bottom:1px solid #f0f0f0;">${idx + 1}</td>
        <td style="padding:7px 6px;border-bottom:1px solid #f0f0f0;font-weight:600;">${item.name}${splitBadge}</td>
        <td style="text-align:center;padding:7px 6px;border-bottom:1px solid #f0f0f0;">${item.quantity}</td>
        <td style="text-align:right;padding:7px 6px;border-bottom:1px solid #f0f0f0;color:#e11d48;font-weight:700;">${fullMoney(item.price)}${perPersonStr}</td>
        <td style="text-align:center;padding:7px 6px;border-bottom:1px solid #f0f0f0;color:#9ca3af;font-size:11px;">${item.date}</td>
      </tr>
    `}).join("");

    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Phiếu ứng tiền</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #fff; color: #111; }
    .page { max-width: 420px; margin: 0 auto; padding: 24px 20px 32px; }
    .logo { font-size: 22px; font-weight: 900; letter-spacing: 2px; color: #15171C; text-align: center; }
    .logo-dot { display: inline-block; width: 6px; height: 6px; border-radius: 999px; background: #FF5533; margin-left: 2px; vertical-align: baseline; }
    .title { text-align: center; font-size: 18px; font-weight: 800; letter-spacing: 1px; margin: 6px 0 2px; color: #111; }
    .subtitle { text-align: center; font-size: 11px; color: #6b7280; margin-bottom: 14px; }
    .divider { border: none; border-top: 2px dashed #d1d5db; margin: 12px 0; }
    .info-row { display: flex; justify-content: space-between; font-size: 13px; padding: 3px 0; }
    .info-label { color: #6b7280; font-weight: 500; }
    .info-val { font-weight: 700; color: #111; max-width: 60%; text-align: right; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
    thead tr { background: #f9fafb; }
    thead th { padding: 8px 6px; text-align: left; font-size: 11px; color: #6b7280; font-weight: 700; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb; }
    thead th:nth-child(1), thead th:nth-child(3) { text-align: center; }
    thead th:nth-child(4) { text-align: right; }
    .total-row { background: #fff7ed; }
    .total-row td { padding: 10px 6px; font-size: 15px; font-weight: 800; }
    .total-label { color: #111; }
    .total-val { text-align: right; color: #e11d48; font-size: 18px; }
    .footer { text-align: center; font-size: 10px; color: #d1d5db; margin-top: 24px; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .page { padding: 12px 14px 20px; }
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="logo">PEPHAN<span class="logo-dot"></span></div>
    <div class="title">PHIẾU ỨNG TIỀN / MUA SẮM</div>
    <div class="subtitle">In lúc ${timeStr} — ${dateStr}</div>
    <hr class="divider"/>
    <div class="info-row">
      <span class="info-label">Người ứng/Cặp ứng</span>
      <span class="info-val">${workerName}</span>
    </div>
    <div class="info-row">
      <span class="info-label">${t("garden_label")}</span>
      <span class="info-val">${ownerName}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Số khoản</span>
      <span class="info-val">${items.length} khoản</span>
    </div>
    <hr class="divider"/>
    <table>
      <thead>
        <tr>
          <th style="width:28px">#</th>
          <th>Tên hàng / Khoản chi</th>
          <th style="width:36px">SL</th>
          <th style="width:80px;text-align:right">Tiền</th>
          <th style="width:72px;text-align:center">Ngày</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
        <tr class="total-row">
          <td colspan="3" class="total-label">TỔNG CỘNG (phần của ${workerName})</td>
          <td colspan="2" class="total-val">${fullMoney(grandTotal)}</td>
        </tr>
        ${divideBy ? `<tr style="background:#ede9fe">
          <td colspan="3" style="text-align:right;font-weight:700;color:#7c3aed;padding:8px 6px">Chia ${divideBy} ${t("worker_unit_person")} — mỗi ${t("worker_unit_person")} trả:</td>
          <td colspan="2" style="text-align:right;font-weight:800;color:#7c3aed;font-size:16px;padding:8px 6px">${fullMoney(Math.round(grandTotal / divideBy))}</td>
        </tr>` : ""}
      </tbody>
    </table>
    <div class="footer">Tạo bởi PEPHAN · pephan.app</div>
  </div>
  <script>window.onload = () => { window.print(); }</script>
</body>
</html>`;

    const win = window.open("", "_blank");
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  return (
    <div className="px-5 pt-2 pb-28 space-y-[18px] md:max-w-2xl md:mx-auto">
      <AnimatePresence>
        {validationMsg && (
          <motion.div
            key="val-toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-32 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full text-[13.5px] font-bold flex items-center gap-2 whitespace-nowrap text-white"
            style={{ backgroundColor: CN.accent, boxShadow: CN.dockShadow, fontFamily: CN.fontRounded }}
          >
            <IcoAlertCircle className="w-4 h-4 shrink-0" />
            {validationMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Corner Nook Title Block */}
      <div className="flex items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <p
            className="text-[13.5px] font-bold leading-tight mb-0.5 truncate"
            style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
          >
            {jobType && jobType !== "hai_ca_phe" && jobType !== "hai_tieu" && jobType !== "lam_cong"
              ? `${t("badge_lam_khoan")} · ${getCustomJobLabel(jobType)}`
              : t("adv_total_label")}
          </p>
          <h2
            className="text-[32px] font-extrabold leading-[1.05] tracking-[-0.025em] truncate"
            style={{ color: CN.ink, fontFamily: CN.fontRounded }}
          >
            {t("adv_page_title")}
          </h2>
        </div>
        {items.length > 0 && (
          <button
            onClick={handlePrint}
            className="h-11 px-4 rounded-full flex items-center gap-1.5 font-bold text-[13.5px] transition-transform active:scale-[0.96] shrink-0"
            style={{ backgroundColor: CN.surface, color: CN.ink, fontFamily: CN.fontRounded }}
          >
            <IcoPrint className="w-4 h-4" />
            {t("adv_print_btn")}
          </button>
        )}
      </div>

      {/* Context Selectors — borderless white cards with PastelAvatars */}
      <div className="flex gap-2.5">
        <button
          onClick={() => setIsWorkerSheetOpen(true)}
          className="flex-1 min-w-0 rounded-[26px] px-3 py-2.5 flex items-center gap-2.5 transition-transform active:scale-[0.97]"
          style={{ backgroundColor: CN.surface }}
        >
          <PastelAvatar name={workerName} seed={workerId ?? "adv-w"} size={36} dimmed={!workerId} />
          <div className="flex flex-col items-start min-w-0 flex-1">
            <span
              className="text-[11px] font-bold leading-none mb-1"
              style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
            >
              {t("worker_label_lc")}
            </span>
            <span
              className="text-[14px] font-extrabold truncate w-full text-left"
              style={{ color: workerId ? CN.ink : CN.tertiary, fontFamily: CN.fontRounded }}
            >
              {workerName}
            </span>
          </div>
          <ChevronDown className="w-4 h-4 shrink-0" style={{ color: CN.tertiary }} />
        </button>

        <button
          onClick={() => setIsGardenSheetOpen(true)}
          className="flex-1 min-w-0 rounded-[26px] px-3 py-2.5 flex items-center gap-2.5 transition-transform active:scale-[0.97]"
          style={{ backgroundColor: CN.surface }}
        >
          <PastelAvatar name={ownerName} seed={gardenOwnerId ? `g-${gardenOwnerId}` : "adv-g"} size={36} dimmed={!gardenOwnerId} />
          <div className="flex flex-col items-start min-w-0 flex-1">
            <span
              className="text-[11px] font-bold leading-none mb-1"
              style={{ color: CN.secondary, fontFamily: CN.fontRounded }}
            >
              {t("adv_owner_label")}
            </span>
            <span
              className="text-[14px] font-extrabold truncate w-full text-left"
              style={{ color: gardenOwnerId ? CN.ink : CN.tertiary, fontFamily: CN.fontRounded }}
            >
              {ownerName}
            </span>
          </div>
          <ChevronDown className="w-4 h-4 shrink-0" style={{ color: CN.tertiary }} />
        </button>
      </div>

      {noSelection && (
        <div
          className="rounded-[22px] px-4 py-3 text-[13.5px] font-semibold"
          style={{ backgroundColor: CN.accentSoft, color: CN.accent }}
        >
          {t("adv_selection_hint")}
        </div>
      )}

      {/* Signature Corner Nook Dark Ink Summary Card with top-trailing Tomato badge */}
      <motion.div initial={{ scale: 0.97, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.18 }}>
        <div
          className="relative rounded-[30px] p-5 overflow-hidden"
          style={{ backgroundColor: CN.cardInkBg, color: CN.cardInkFg }}
        >
          {/* Top-trailing Tomato badge disc */}
          <div
            className="absolute top-3.5 right-3.5 w-12 h-12 rounded-full flex items-center justify-center"
            style={{ backgroundColor: CN.accent, color: "#FFFFFF" }}
          >
            <IcoWallet className="w-6 h-6" />
          </div>

          <p
            className="text-[13.5px] font-bold mb-1"
            style={{ color: CN.cardInkMuted, fontFamily: CN.fontRounded }}
          >
            {t("adv_total_label")}
          </p>
          <div
            className="text-[48px] font-extrabold leading-none tracking-[-0.03em] tabular-nums pr-14"
            style={{ fontFamily: CN.fontRounded }}
          >
            {shortMoney(displayGrand)}
          </div>
          <p className="text-[13px] font-medium mt-2" style={{ color: CN.cardInkMuted }}>
            {items.length} {t("adv_items_count")}
            {divideBy ? ` · ÷ ${divideBy} ${t("worker_unit_person")}` : ""}
          </p>

          <div
            className="flex items-center gap-2 mt-4 pt-4 flex-wrap"
            style={{ borderTop: "1px solid rgba(255,255,255,0.12)" }}
          >
            <Divide className="w-4 h-4 shrink-0" style={{ color: CN.cardInkMuted }} />
            <span className="text-[13px] font-bold" style={{ color: CN.cardInkMuted, fontFamily: CN.fontRounded }}>
              {t("divide_label")}
            </span>
            {[2, 3, 4].map(n => (
              <button
                key={n}
                onClick={() => { setDivideBy(divideBy === n ? null : n); setShowCustomDivide(false); setCustomDivideInput(""); }}
                className="px-4 py-1.5 rounded-full text-[13.5px] font-bold transition-transform active:scale-[0.95]"
                style={{
                  backgroundColor: divideBy === n ? "#FFFFFF" : "rgba(255,255,255,0.14)",
                  color: divideBy === n ? "#15171C" : "#FFFFFF",
                  fontFamily: CN.fontRounded,
                }}
              >
                {n}
              </button>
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
                className="w-14 px-2 py-1.5 rounded-full text-[13.5px] font-bold text-center outline-none"
                style={{ backgroundColor: "rgba(255,255,255,0.18)", color: "#FFFFFF" }}
              />
            ) : (
              <button
                onClick={() => { setShowCustomDivide(true); setCustomDivideInput(""); }}
                className="px-3.5 py-1.5 rounded-full text-[13.5px] font-bold transition-transform active:scale-[0.95]"
                style={{
                  backgroundColor: divideBy && ![2, 3, 4].includes(divideBy) ? "#FFFFFF" : "rgba(255,255,255,0.14)",
                  color: divideBy && ![2, 3, 4].includes(divideBy) ? "#15171C" : "#FFFFFF",
                  fontFamily: CN.fontRounded,
                }}
              >
                {divideBy && ![2, 3, 4].includes(divideBy) ? `${divideBy}` : "+"}
              </button>
            )}
            {divideBy && (
              <button
                onClick={() => { setDivideBy(null); setShowCustomDivide(false); setCustomDivideInput(""); }}
                className="ml-auto w-8 h-8 rounded-full flex items-center justify-center"
                style={{ backgroundColor: "rgba(255,255,255,0.14)", color: "#FFFFFF" }}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </motion.div>

      {/* Add prompt row (Corner Nook Prompt Card style) */}
      <div
        className="rounded-[28px] p-3 flex items-center gap-3"
        style={{ backgroundColor: CN.surface }}
      >
        <div
          className="w-[50px] h-[50px] rounded-[18px] flex items-center justify-center shrink-0"
          style={{ border: `2px dashed ${CN.tertiary}`, color: CN.secondary }}
        >
          <Plus className="w-5 h-5" strokeWidth={2.4} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-bold truncate" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
            {t("adv_add_title")}
          </p>
          <p className="text-[12.5px] truncate" style={{ color: CN.secondary }}>
            {items.length} {t("adv_items_count")}
          </p>
        </div>
        <button
          onClick={() => {
            if (!validateSelection()) return;
            setAddName(""); setAddQuantity(""); setAddPrice(""); setAddError("");
            setAddSharedWorkerIds(workerId ? [workerId] : []);
            setShowAddDialog(true);
          }}
          className="h-[42px] px-5 rounded-full text-[14px] font-bold text-white shrink-0 transition-transform active:scale-[0.96]"
          style={{ backgroundColor: CN.accent, fontFamily: CN.fontRounded }}
          data-testid="button-add-advance"
        >
          {t("adv_add_btn")}
        </button>
      </div>

      {/* Items List — Borderless White Cards */}
      {items.length > 0 && (
        <div className="space-y-2.5">
          <p
            className="text-[17px] font-bold px-1"
            style={{ color: CN.ink, fontFamily: CN.fontRounded }}
          >
            {t("adv_list_title")} · {items.length}
          </p>
          <AnimatePresence>
            {items.map((item, i) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ delay: i * 0.025 }}
                className="rounded-[26px] p-4 flex items-center justify-between gap-3"
                style={{ backgroundColor: CN.surface }}
              >
                <PastelAvatar name={item.name} seed={item.id} size={40} />
                <div className="flex-1 min-w-0">
                  <p
                    className="font-bold truncate text-[15px] leading-snug"
                    style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    {item.name}
                  </p>
                  <p className="text-[12.5px] font-medium mt-0.5 truncate" style={{ color: CN.secondary }}>
                    {item.date}
                    {item.quantity !== "" && item.quantity !== 0 && item.quantity !== "0" ? ` · ${item.quantity}` : ""}
                    {item.sharedWorkerIds && item.sharedWorkerIds.length > 1
                      ? ` · ${t("adv_shared_badge")} ÷${item.sharedWorkerIds.length}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <p
                      className="font-extrabold text-[16px] whitespace-nowrap tabular-nums"
                      style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                    >
                      {shortMoney(item.price)}
                    </p>
                    {item.sharedWorkerIds && item.sharedWorkerIds.length > 1 && (
                      <p className="text-[11px] font-bold tabular-nums whitespace-nowrap" style={{ color: CN.accent }}>
                        {shortMoney(Math.round(item.price / item.sharedWorkerIds.length))}/{t("worker_unit_person")}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => openEdit(item)}
                      className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-95"
                      style={{ backgroundColor: CN.canvas, color: CN.ink }}
                      aria-label={t("adv_edit_title")}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-95"
                      style={{ backgroundColor: CN.accentSoft, color: CN.accent }}
                      aria-label="Xóa"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {items.length === 0 && (
        <div
          className="rounded-[30px] p-8 text-center flex flex-col items-center gap-2"
          style={{ backgroundColor: CN.surface }}
        >
          <div
            className="w-14 h-14 rounded-[18px] flex items-center justify-center mb-1"
            style={{ border: `2px dashed ${CN.tertiary}`, color: CN.secondary }}
          >
            <IcoCart className="w-7 h-7" />
          </div>
          <p className="font-bold text-[16px]" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
            {t("adv_empty_title")}
          </p>
          <p className="text-[13.5px]" style={{ color: CN.secondary }}>{t("adv_empty_sub")}</p>
        </div>
      )}

      {/* Add Advance Dialog */}
      <AnimatePresence>
        {showAddDialog && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowAddDialog(false)}
              className="fixed inset-0 z-40"
              style={{ backgroundColor: "rgba(21,23,28,0.4)", backdropFilter: "blur(4px)" }}
            />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md rounded-t-[30px] z-50 p-5 pb-10"
              style={{ backgroundColor: CN.surface }}
            >
              <div className="flex justify-center pb-3">
                <div className="w-10 h-1.5 rounded-full" style={{ backgroundColor: CN.well }} />
              </div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-extrabold text-[19px]" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                  {t("adv_add_title")}
                </h3>
                <button
                  onClick={() => setShowAddDialog(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: CN.well, color: CN.ink }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  value={addName}
                  onChange={e => setAddName(e.target.value)}
                  placeholder={t("adv_name_placeholder")}
                  className="w-full rounded-[20px] px-4 py-3.5 text-[15px] font-medium outline-none"
                  style={{ backgroundColor: CN.canvas, color: CN.ink }}
                  autoFocus
                />
                <div className="flex gap-2.5">
                  <input
                    type="text"
                    value={addQuantity}
                    onChange={e => setAddQuantity(e.target.value)}
                    placeholder={t("adv_qty_placeholder")}
                    className="w-1/3 rounded-[20px] px-3 py-3.5 text-[15px] font-medium text-center outline-none"
                    style={{ backgroundColor: CN.canvas, color: CN.ink }}
                  />
                  <input
                    type="number"
                    value={addPrice}
                    onChange={e => setAddPrice(e.target.value)}
                    placeholder={t("adv_price_placeholder")}
                    className="flex-1 rounded-[20px] px-4 py-3.5 text-[15px] font-bold tabular-nums outline-none"
                    style={{ backgroundColor: CN.canvas, color: CN.ink }}
                  />
                </div>

                {(workers as any[])?.length > 1 && (
                  <div className="rounded-[22px] p-3.5 space-y-2" style={{ backgroundColor: CN.canvas }}>
                    <p className="text-[12.5px] font-bold" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>
                      {t("adv_shared_who")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(workers as any[])?.map((w: any) => {
                        const selected = addSharedWorkerIds.includes(w.id);
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => {
                              setAddSharedWorkerIds(prev =>
                                selected ? prev.filter(id => id !== w.id) : [...prev, w.id]
                              );
                            }}
                            className="px-3.5 py-1.5 rounded-full text-[13.5px] font-bold flex items-center gap-1.5 transition-transform active:scale-[0.96]"
                            style={{
                              backgroundColor: selected ? CN.ink : CN.surface,
                              color: selected ? CN.inkInverse : CN.ink,
                              fontFamily: CN.fontRounded,
                            }}
                          >
                            <PastelAvatar name={w.name} seed={w.id} size={20} />
                            {w.name}
                          </button>
                        );
                      })}
                    </div>
                    {addSharedWorkerIds.length > 1 && addPrice && +addPrice > 0 && (
                      <p className="text-[12.5px] font-bold tabular-nums" style={{ color: CN.accent }}>
                        {t("adv_per_person")}: {(+addPrice / addSharedWorkerIds.length).toLocaleString("vi-VN")}k
                      </p>
                    )}
                  </div>
                )}

                {addError && <p className="text-[13px] font-semibold px-1" style={{ color: CN.accent }}>{addError}</p>}
                <button
                  onClick={handleAdd}
                  className="w-full h-12 rounded-full font-bold text-[15px] text-white flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
                  style={{ backgroundColor: CN.accent, fontFamily: CN.fontRounded }}
                >
                  <Plus className="w-5 h-5" />
                  {t("adv_add_btn")}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Edit Dialog */}
      <AnimatePresence>
        {editingItem && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setEditingItem(null)}
              className="fixed inset-0 z-40"
              style={{ backgroundColor: "rgba(21,23,28,0.4)", backdropFilter: "blur(4px)" }}
            />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md rounded-t-[30px] z-50 p-5 pb-10"
              style={{ backgroundColor: CN.surface }}
            >
              <div className="flex justify-center pb-3">
                <div className="w-10 h-1.5 rounded-full" style={{ backgroundColor: CN.well }} />
              </div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-extrabold text-[19px]" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                  {t("adv_edit_title")}
                </h3>
                <button
                  onClick={() => setEditingItem(null)}
                  className="w-9 h-9 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: CN.well, color: CN.ink }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  placeholder={t("adv_edit_name_ph")}
                  className="w-full rounded-[20px] px-4 py-3.5 text-[15px] font-medium outline-none"
                  style={{ backgroundColor: CN.canvas, color: CN.ink }}
                />
                <div className="flex gap-2.5">
                  <input
                    type="text"
                    value={editQuantity}
                    onChange={e => setEditQuantity(e.target.value)}
                    placeholder={t("adv_qty_placeholder")}
                    className="w-1/3 rounded-[20px] px-3 py-3.5 text-[15px] font-medium text-center outline-none"
                    style={{ backgroundColor: CN.canvas, color: CN.ink }}
                  />
                  <input
                    type="number"
                    value={editPrice}
                    onChange={e => setEditPrice(e.target.value)}
                    placeholder={t("adv_price_placeholder")}
                    className="flex-1 rounded-[20px] px-4 py-3.5 text-[15px] font-bold tabular-nums outline-none"
                    style={{ backgroundColor: CN.canvas, color: CN.ink }}
                  />
                </div>

                {(workers as any[])?.length > 1 && (
                  <div className="rounded-[22px] p-3.5 space-y-2" style={{ backgroundColor: CN.canvas }}>
                    <p className="text-[12.5px] font-bold" style={{ color: CN.secondary, fontFamily: CN.fontRounded }}>
                      {t("adv_shared_who")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(workers as any[])?.map((w: any) => {
                        const selected = editSharedWorkerIds.includes(w.id);
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => {
                              setEditSharedWorkerIds(prev =>
                                selected ? prev.filter(id => id !== w.id) : [...prev, w.id]
                              );
                            }}
                            className="px-3.5 py-1.5 rounded-full text-[13.5px] font-bold flex items-center gap-1.5 transition-transform active:scale-[0.96]"
                            style={{
                              backgroundColor: selected ? CN.ink : CN.surface,
                              color: selected ? CN.inkInverse : CN.ink,
                              fontFamily: CN.fontRounded,
                            }}
                          >
                            <PastelAvatar name={w.name} seed={w.id} size={20} />
                            {w.name}
                          </button>
                        );
                      })}
                    </div>
                    {editSharedWorkerIds.length > 1 && editPrice && +editPrice > 0 && (
                      <p className="text-[12.5px] font-bold tabular-nums" style={{ color: CN.accent }}>
                        {t("adv_per_person")}: {(+editPrice / editSharedWorkerIds.length).toLocaleString("vi-VN")}k
                      </p>
                    )}
                  </div>
                )}

                {editError && <p className="text-[13px] font-semibold px-1" style={{ color: CN.accent }}>{editError}</p>}
                <button
                  onClick={handleEditSave}
                  className="w-full h-12 rounded-full font-bold text-[15px] text-white flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
                  style={{ backgroundColor: CN.accent, fontFamily: CN.fontRounded }}
                >
                  {t("adv_save_btn")}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Worker / Garden Owner Sheet */}
      <AnimatePresence>
        {(isWorkerSheetOpen || isGardenSheetOpen) && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { setIsWorkerSheetOpen(false); setIsGardenSheetOpen(false); }}
              className="fixed inset-0 z-40"
              style={{ backgroundColor: "rgba(21,23,28,0.4)", backdropFilter: "blur(4px)" }}
            />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md rounded-t-[30px] z-50 flex flex-col max-h-[65vh]"
              style={{ backgroundColor: CN.surface }}
            >
              <div className="p-4 pb-3 text-center">
                <div className="w-10 h-1.5 rounded-full mx-auto mb-3" style={{ backgroundColor: CN.well }} />
                <h2 className="font-extrabold text-[18px]" style={{ color: CN.ink, fontFamily: CN.fontRounded }}>
                  {isWorkerSheetOpen ? t("adv_pick_worker") : t("adv_pick_owner")}
                </h2>
              </div>
              <div className="overflow-y-auto px-5 pb-8 flex-1">
                <div className="space-y-2">
                  {isWorkerSheetOpen && (
                    (workers as any[])?.length
                      ? (workers as any[]).map((w: any) => (
                        <button
                          key={w.id}
                          onClick={() => { setWorkerId(w.id); setIsWorkerSheetOpen(false); }}
                          className="w-full flex items-center gap-3 p-3 rounded-[22px] text-left font-bold transition-transform active:scale-[0.98]"
                          style={{
                            backgroundColor: workerId === w.id ? CN.ink : CN.canvas,
                            color: workerId === w.id ? CN.inkInverse : CN.ink,
                            fontFamily: CN.fontRounded,
                          }}
                        >
                          <PastelAvatar name={w.name} seed={w.id} size={38} />
                          <span className="truncate">{w.name}</span>
                        </button>
                      ))
                      : <div className="text-center py-6 text-[13.5px]" style={{ color: CN.secondary }}>{t("no_workers_lc")}</div>
                  )}
                  {isGardenSheetOpen && (
                    (gardenOwners as any[])?.length
                      ? (gardenOwners as any[]).map((g: any) => (
                        <button
                          key={g.id}
                          onClick={() => { setGardenOwnerId(g.id); setIsGardenSheetOpen(false); }}
                          className="w-full flex items-center gap-3 p-3 rounded-[22px] text-left font-bold transition-transform active:scale-[0.98]"
                          style={{
                            backgroundColor: gardenOwnerId === g.id ? CN.ink : CN.canvas,
                            color: gardenOwnerId === g.id ? CN.inkInverse : CN.ink,
                            fontFamily: CN.fontRounded,
                          }}
                        >
                          <PastelAvatar name={g.name} seed={`g-${g.id}`} size={38} />
                          <span className="truncate">{g.name}</span>
                        </button>
                      ))
                      : <div className="text-center py-6 text-[13.5px]" style={{ color: CN.secondary }}>{t("no_gardens_lc")}</div>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      {showPinVerify && (
        <PinDialog
          flow="verify"
          onSuccess={() => {
            setShowPinVerify(false);
            pendingPinAction.current?.();
            pendingPinAction.current = null;
          }}
          onCancel={() => {
            setShowPinVerify(false);
            pendingPinAction.current = null;
          }}
        />
      )}
    </div>
  );
}
