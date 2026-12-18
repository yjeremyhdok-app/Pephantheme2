import { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MessageSquare, X, Send, ChevronRight, Minus } from "lucide-react";
import { useTheme } from "@/hooks/use-theme";
import { useLocation } from "wouter";
import { useGetWorkers, useGetGardenOwners, useGetRecords } from "@/lib/local-api-hooks";
import { useAppState } from "@/hooks/use-app-state";
import { useUITheme } from "@/hooks/use-ui-theme";
import { format, parseISO, isThisMonth, isThisWeek, isToday } from "date-fns";
import { cn } from "@/lib/utils";
import { CN } from "@/theme/cornerNook";

// ── Data helpers ──────────────────────────────────────────────────────────────
function uid() { return localStorage.getItem("pephan_current_uid") || "guest"; }

function readLS<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}

function getAdvances(gid: number, wid: number): { amount: number; note?: string; date?: string }[] {
  return readLS(`pephan_advances_${gid}_${wid}`, []);
}

function getAdminSalary(wid: number): number {
  return parseFloat(localStorage.getItem(`pephan_lc_admin_salary_${uid()}_w${wid}`) || "200") || 200;
}

function getAttendance(wid: number, gid: number): Record<string, { status: string }> {
  return readLS(`pephan_lc_attendance_${uid()}_w${wid}_g${gid}`, {});
}

function getWorkerPrice(wid: number): number {
  return parseFloat(localStorage.getItem(`pephan_price_${uid()}_${wid}`) || "0") || 0;
}

function getCustomJobs(): { key: string; label: string; calcType?: string }[] {
  return readLS("pephan_custom_hai_khoans", []);
}

function getKhoanExtra(jt: string, wid: number, gid: number, date: string): { holeCount?: number; pricePerHole?: number; pricePerArea?: number } {
  return readLS(`pephan_khoan_extra_${jt}_${wid}_${gid}_${date}`, {});
}

// Reads new calcType-prefixed key first, falls back to old key (mirrors _loadKhoanExtra in totals.tsx)
function getKhoanExtraWithCalcType(jt: string, wid: number, gid: number, date: string, ct: string): { holeCount?: number; pricePerHole?: number; pricePerArea?: number } {
  try {
    const specific = readLS<{ holeCount?: number; pricePerHole?: number; pricePerArea?: number }>(`pephan_khoan_extra_${jt}_${ct}_${wid}_${gid}_${date}`, {});
    if (specific.holeCount !== undefined || specific.pricePerHole !== undefined || specific.pricePerArea !== undefined) return specific;
    return getKhoanExtra(jt, wid, gid, date);
  } catch { return {}; }
}

function getOtRateForWorker(wid: number): number {
  return parseFloat(localStorage.getItem(`pephan_lc_overtime_rate_${uid()}_w${wid}`) || "0") || 0;
}

function getOvertimeForWorker(wid: number, gids: number[]): { totalHours: number; totalIncome: number } {
  let totalHours = 0, totalIncome = 0;
  const otRate = getOtRateForWorker(wid);
  gids.forEach(gid => {
    const att = getAttendance(wid, gid);
    Object.values(att).forEach((entry: any) => {
      const hours = entry.overtimeHours || 0;
      if (hours > 0) {
        totalHours += hours;
        totalIncome += hours * ((entry.overtimeRateSnapshot || otRate)) * 1000;
      }
    });
  });
  return { totalHours, totalIncome };
}

function getHolesForWorker(wid: number, records: any[], customJobs: { key: string; label: string; calcType?: string }[], dateFilter?: string): { totalHoles: number; totalIncome: number } {
  let totalHoles = 0, totalIncome = 0;
  records.filter((r: any) => r.workerId === wid && (!dateFilter || r.date === dateFilter)).forEach((r: any) => {
    const calcType = customJobs.find(j => j.key === r.jobType)?.calcType;
    if (calcType === "ho") {
      const ex = getKhoanExtraWithCalcType(r.jobType, r.workerId, r.gardenOwnerId, r.date, "ho");
      const storedWc = (ex as any).workerCount || 1;
      const coCount = records.filter((o: any) => o.workerId !== wid && o.date === r.date && o.jobType === r.jobType && o.gardenOwnerId === r.gardenOwnerId).length;
      const wc = Math.max(storedWc, coCount + 1);
      totalHoles += Math.round((ex.holeCount || 0) / wc);
      totalIncome += ((ex.holeCount || 0) * (ex.pricePerHole || 0)) * 1000 / wc;
    }
  });
  return { totalHoles, totalIncome };
}

function getAreaForWorker(wid: number, records: any[], customJobs: { key: string; label: string; calcType?: string }[]): { totalIncome: number; entries: number } {
  let totalIncome = 0, entries = 0;
  records.filter((r: any) => r.workerId === wid).forEach((r: any) => {
    const calcType = customJobs.find(j => j.key === r.jobType)?.calcType;
    if (calcType === "sao_hecta") {
      const ex = getKhoanExtraWithCalcType(r.jobType, r.workerId, r.gardenOwnerId, r.date, "sao_hecta");
      totalIncome += (ex.pricePerArea || 0) * 1000;
      entries++;
    }
  });
  return { totalIncome, entries };
}

function getBagsForWorker(wid: number, records: any[], customJobs: { key: string; label: string; calcType?: string }[], dateFilter?: string): { totalBags: number; totalIncome: number; entries: number } {
  let totalBags = 0, totalIncome = 0, entries = 0;
  records.filter((r: any) => r.workerId === wid && (!dateFilter || r.date === dateFilter)).forEach((r: any) => {
    const calcType = customJobs.find(j => j.key === r.jobType)?.calcType;
    if (calcType === "bao") {
      const ex = getKhoanExtraWithCalcType(r.jobType, r.workerId, r.gardenOwnerId, r.date, "bao");
      const storedWc = (ex as any).workerCount || 1;
      const coCount = records.filter((o: any) => o.workerId !== wid && o.date === r.date && o.jobType === r.jobType && o.gardenOwnerId === r.gardenOwnerId).length;
      const wc = Math.max(storedWc, coCount + 1);
      totalBags += Math.round((ex.holeCount || 0) / wc);
      totalIncome += ((ex.holeCount || 0) * (ex.pricePerHole || 0)) * 1000 / wc;
      entries++;
    }
  });
  return { totalBags, totalIncome, entries };
}

function getSanLuongKgForWorker(wid: number, records: any[], customJobs: { key: string; label: string; calcType?: string }[]): { totalKg: number; totalIncome: number; entries: number } {
  let totalKg = 0, totalIncome = 0, entries = 0;
  records.filter((r: any) => r.workerId === wid).forEach((r: any) => {
    const calcType = customJobs.find(j => j.key === r.jobType)?.calcType;
    if (calcType === "san_luong_kg") {
      const ex = getKhoanExtraWithCalcType(r.jobType, r.workerId, r.gardenOwnerId, r.date, "san_luong_kg");
      totalKg += ex.holeCount || 0;
      totalIncome += ((ex.holeCount || 0) * (ex.pricePerHole || 0)) * 1000;
      entries++;
    }
  });
  return { totalKg, totalIncome, entries };
}

// ── Formatting ────────────────────────────────────────────────────────────────
function fMoney(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}tr đ`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k đ`;
  return `${Math.round(n)} đ`;
}
function fKg(n: number): string {
  return `${n.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} kg`;
}
function fDate(d: string): string {
  try { return format(parseISO(d), "dd/MM/yyyy"); } catch { return d; }
}

// ── Brain: build complete understanding of app data ───────────────────────────
interface WorkerStats {
  id: number; name: string;
  recordCount: number; totalKg: number; income: number;
  daysLamCong: number; incomeLamCong: number;
}

interface Brain {
  jobType: string | null; jobLabel: string;
  isLamCong: boolean; isHai: boolean;
  currentWorker: any; currentGarden: any;
  workers: any[]; gardenOwners: any[];
  workerStats: WorkerStats[];
  allRecords: any[];
  todayRecords: any[];
  weekRecords: any[];
  monthRecords: any[];
  totalKg: number; totalIncome: number; totalRecords: number;
  currentPrice: number;
  advances: { amount: number; note?: string; date?: string }[];
  totalAdvancesVND: number;
  customJobs: { key: string; label: string; calcType?: string }[];
  today: string;
}

function buildBrain(
  workers: any[], gardenOwners: any[], records: any[],
  workerId: number | null, gardenOwnerId: number | null,
  jobType: string | null, selectedPrice: number | null,
): Brain {
  const u = uid();
  const customJobs = getCustomJobs();
  const isLamCong = jobType === "lam_cong";
  const isHai = jobType === "hai_ca_phe" || jobType === "hai_tieu";

  const jobLabel = jobType === "lam_cong" ? "Làm công ngày"
    : jobType === "hai_ca_phe" ? "Hái cà phê"
    : jobType === "hai_tieu" ? "Hái tiêu"
    : customJobs.find(j => j.key === jobType)?.label ?? (jobType || "Chưa chọn");

  const currentWorker = workers.find(w => w.id === workerId) ?? null;
  const currentGarden = gardenOwners.find(g => g.id === gardenOwnerId) ?? null;
  const today = format(new Date(), "yyyy-MM-dd");

  // Build per-worker stats
  const statsMap = new Map<number, WorkerStats>();
  workers.forEach(w => statsMap.set(w.id, {
    id: w.id, name: w.name,
    recordCount: 0, totalKg: 0, income: 0,
    daysLamCong: 0, incomeLamCong: 0,
  }));

  // Process khoan/hai records
  (records || []).forEach((r: any) => {
    const ws = statsMap.get(r.workerId);
    if (!ws) return;
    ws.recordCount++;
    ws.totalKg += r.totalKg || 0;
    const calcType = customJobs.find(j => j.key === r.jobType)?.calcType;
    const price = getWorkerPrice(r.workerId) || (selectedPrice || 0);
    if (calcType === "ho" || calcType === "bao" || calcType === "san_luong_kg") {
      const ex = getKhoanExtraWithCalcType(r.jobType, r.workerId, r.gardenOwnerId, r.date, calcType);
      const storedWc = (ex as any).workerCount || 1;
      const coCount = (records || []).filter((o: any) => o.workerId !== r.workerId && o.date === r.date && o.jobType === r.jobType && o.gardenOwnerId === r.gardenOwnerId).length;
      const wc = Math.max(storedWc, coCount + 1);
      ws.income += ((ex.holeCount || 0) * (ex.pricePerHole || 0)) * 1000 / wc;
    } else if (calcType === "sao_hecta") {
      const ex = getKhoanExtraWithCalcType(r.jobType, r.workerId, r.gardenOwnerId, r.date, "sao_hecta");
      ws.income += (ex.pricePerArea || 0) * 1000;
    } else {
      ws.income += (r.totalKg || 0) * price * 1000;
    }
  });

  // Process lam cong attendance across all worker×garden combinations
  workers.forEach(w => {
    gardenOwners.forEach(g => {
      const att = getAttendance(w.id, g.id);
      const salary = getAdminSalary(w.id);
      const ws = statsMap.get(w.id);
      if (!ws) return;
      Object.values(att).forEach((entry: any) => {
        if (entry.status === "worked") {
          ws.daysLamCong++;
          ws.incomeLamCong += salary * 1000;
        }
      });
    });
  });

  const workerStats = Array.from(statsMap.values());

  // Date-filtered records
  const allRecords = records || [];
  const todayRecords = allRecords.filter((r: any) => r.date === today);
  const weekRecords = allRecords.filter((r: any) => {
    try { return isThisWeek(parseISO(r.date), { weekStartsOn: 1 }); } catch { return false; }
  });
  const monthRecords = allRecords.filter((r: any) => {
    try { return isThisMonth(parseISO(r.date)); } catch { return false; }
  });

  const totalKg = workerStats.reduce((s, w) => s + w.totalKg, 0);
  const totalIncome = workerStats.reduce((s, w) => s + w.income + w.incomeLamCong, 0);
  const totalRecords = workerStats.reduce((s, w) => s + w.recordCount + w.daysLamCong, 0);
  const currentPrice = workerId ? (getWorkerPrice(workerId) || selectedPrice || 0) : (selectedPrice || 0);

  // Advances for current worker/garden pair
  const advances = (workerId && gardenOwnerId) ? getAdvances(gardenOwnerId, workerId) : [];
  const totalAdvancesVND = advances.reduce((s, a) => s + (a.amount || 0) * 1000, 0);

  return {
    jobType, jobLabel, isLamCong, isHai,
    currentWorker, currentGarden,
    workers, gardenOwners,
    workerStats, allRecords,
    todayRecords, weekRecords, monthRecords,
    totalKg, totalIncome, totalRecords,
    currentPrice,
    advances, totalAdvancesVND,
    customJobs, today,
  };
}

// ── Response engine ───────────────────────────────────────────────────────────
interface Reply { text: string; route?: string; closeChat?: boolean; actions?: { label: string; route: string; highlight?: string }[]; }

// Normalize colloquial / abbreviated Vietnamese
function normalize(q: string): string {
  return q
    .replace(/\bnhêu\b|\bniêu\b|\bnhiu\b/g, "bao nhiêu")
    .replace(/\bcả hai tốp\b|\bhai tốp\b/g, "cả hai người làm")
    .replace(/\btốp\b|\btopp\b/g, "người làm")
    .replace(/\bđc\b|\bdc\b/g, "được")
    .replace(/\bbn\b|\bbnh\b/g, "bao nhiêu")
    .replace(/\bmấy kg\b|\bnhiêu kg\b|\bkilogam\b/g, "bao nhiêu kg")
    .replace(/\bm\b|\bmi\b/g, "mình")
    .replace(/chỉ tôi|chỉ mình|hướng dẫn tôi/g, "hướng dẫn")
    .replace(/vào thẳng|vào đó|chuyển vào đó|chuyển sang đó/g, "điều hướng")
    .replace(/\bai nhiều nhất\b|\bai hái nhiều\b|\bxếp hạng\b|\bhạng\b/g, "ranking")
    .replace(/\btháng trước\b|\btháng vừa rồi\b|\btháng rồi\b/g, "last month")
    .replace(/\btuần trước\b|\btuần vừa rồi\b|\btuần rồi\b/g, "last week")
    .replace(/\bvườn nào\b|\btheo vườn\b|\bphân vườn\b/g, "theo chủ vườn")
    .replace(/\bcòn nợ\b|\bnợ bao nhiêu\b|\bnợ mấy\b/g, "thực nhận")
    .replace(/\bnhân công\b|\bcông nhân\b|\bthợ\b/g, "người làm")
    .replace(/\bchủ\b/g, "chủ vườn")
    .replace(/\bsản lượng\b|\bkết quả hái\b/g, "bao nhiêu kg")
    .replace(/\btính công\b|\bcông tính\b/g, "ngày công")
    .replace(/\btiền đã lấy\b|\bđã lấy\b|\blấy tiền\b|\btiền đã nhận\b/g, "tạm ứng")
    .replace(/\bứng\b/g, "tạm ứng")
    .replace(/\btiền\b/g, "thu nhập");
}

// Parse date strings like "17/5", "17/05", "17/5/2026"
function parseDateQuery(q: string): string | null {
  const m = q.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (!m) return null;
  const day = parseInt(m[1]);
  const month = parseInt(m[2]);
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  const yearRaw = m[3];
  const year = yearRaw
    ? (yearRaw.length === 2 ? 2000 + parseInt(yearRaw) : parseInt(yearRaw))
    : new Date().getFullYear();
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function respond(msg: string, b: Brain, lastRoute: string | null): Reply {
  const raw = msg.toLowerCase().trim();
  const q = normalize(raw);

  const has = (...terms: string[]) => terms.some(t => q.includes(t));
  const hasRaw = (...terms: string[]) => terms.some(t => raw.includes(t));

  // ── "Điều hướng" (go there) — navigate to last suggested route ──
  if (has("điều hướng") && lastRoute) {
    return { text: `Đang chuyển đến trang đó...`, route: lastRoute, closeChat: true };
  }

  // ── Date query: "17/5", "ngày 17/5" ──
  const dateStr = parseDateQuery(raw);
  if (dateStr) return answerDate(dateStr, b);

  // ── Tab / trang navigation + giải thích ──
  if (has("tab hôm nay", "trang hôm nay", "màn hình hôm nay", "màn hình chính", "trang chính")) {
    return { text: "📋 Tab Hôm nay — màn hình chính để ghi công:\n• Chọn người làm và chủ vườn\n• Chọn loại công việc (Hái cà phê / Hái tiêu / Làm công...)\n• Nhập kg hái theo từng cột, hoặc điểm danh theo ngày\n• Ứng tiền nhanh cho người làm ngay tại đây\n• Nhấn Lưu để ghi vào lịch sử", route: "/" };
  }
  if (has("tab lịch sử", "trang lịch sử", "màn hình lịch sử", "lịch sử làm gì", "lịch sử để làm")) {
    return { text: "📅 Tab Lịch sử — xem lại toàn bộ bản ghi đã lưu:\n• Xem theo từng ngày\n• Lọc theo người làm hoặc chủ vườn\n• Sửa hoặc xóa bản ghi cũ\n• Xem chi tiết từng ngày làm\n\nNhấn nút để vào trang Lịch sử.", route: "/history" };
  }
  if (has("tab tổng kết", "trang tổng kết", "màn hình tổng kết", "tổng kết làm gì", "tổng kết để làm")) {
    return { text: "📊 Tab Tổng kết — thống kê thu nhập:\n• Tổng kg hái và thu nhập từng người làm\n• Chia theo chủ vườn nếu làm nhiều vườn\n• Theo dõi ứng tiền và còn lại phải trả\n• In / chia sẻ báo cáo\n\nNhấn nút để vào trang Tổng kết.", route: "/totals" };
  }
  if (has("tab tìm kiếm", "trang tìm kiếm", "màn hình tìm", "tìm kiếm làm gì", "search làm gì")) {
    return { text: "🔍 Tab Tìm kiếm — tìm nhanh bản ghi:\n• Tìm theo tên người làm\n• Tìm theo ngày cụ thể\n• Tìm theo chủ vườn\n\nNhấn nút để vào Tìm kiếm.", route: "/search" };
  }
  if (has("tab thiết lập", "tab cài đặt", "trang thiết lập", "thiết lập làm gì", "settings làm gì")) {
    return { text: "⚙️ Tab Thiết lập — quản lý danh sách:\n• Thêm / sửa / xóa người làm\n• Thêm / sửa / xóa chủ vườn\n• Tạo công việc làm khoán tùy chỉnh\n• Thiết lập kiểu tính (theo kg / hố / sào)\n• Bật chế độ Kết hợp công việc\n\nNhấn nút để vào Thiết lập.", route: "/settings" };
  }

  // ── Navigation ──
  if (has("tổng kết", "thống kê", "tính tổng")) return answerTotals(b, "/totals");
  if (has("lịch sử", "xem lại", "lịch làm")) return { text: "Chuyển sang trang Lịch sử để xem toàn bộ bản ghi đã lưu. Bạn có thể lọc theo người làm, ngày hoặc chủ vườn.", route: "/history", actions: [{ label: "Mở Lịch sử", route: "/history" }] };
  if (has("tìm kiếm", "tìm bản ghi", "search")) return { text: "Trang Tìm kiếm cho phép tìm nhanh bản ghi theo tên người làm hoặc ngày cụ thể.", route: "/search", actions: [{ label: "Mở Tìm kiếm", route: "/search" }] };
  if (has("cài đặt ứng dụng", "app setting", "giao diện", "theme", "màu sắc")) return { text: "Chuyển sang Cài đặt ứng dụng để đổi giao diện, màu sắc, ngôn ngữ.", route: "/app-settings" };
  if (has("thêm bản ghi", "ghi công", "thêm công", "nhập công", "ghi hôm nay", "ghi ngày")) return { text: "Về trang Hôm nay để thêm bản ghi mới. Chọn người làm → chọn chủ vườn → nhập kg → Lưu.", route: "/" };

  // ── Quản lý người làm / chủ vườn ──
  if (has("thêm người", "tạo người", "thêm tên", "thêm người làm", "tạo người làm")) {
    return { text: "Để thêm người làm:\n1. Vào tab Thiết lập (dưới cùng)\n2. Nhấn nút + bên cạnh \"Người làm\"\n3. Nhập tên rồi lưu", route: "/settings", actions: [{ label: "Mở Thiết lập", route: "/settings" }] };
  }
  if (has("thêm vườn", "tạo vườn", "thêm chủ vườn", "tạo chủ vườn")) {
    return { text: "Để thêm chủ vườn:\n1. Vào tab Thiết lập (dưới cùng)\n2. Nhấn nút + bên cạnh \"Chủ vườn\"\n3. Nhập tên rồi lưu", route: "/settings", actions: [{ label: "Mở Thiết lập", route: "/settings" }] };
  }
  if (has("xóa người", "xóa người làm")) {
    return { text: "Để xóa người làm:\n1. Vào Thiết lập\n2. Vuốt trái tên người làm\n3. Nhấn Xóa để xác nhận\n\n⚠ Xóa người làm sẽ không xóa bản ghi cũ của họ.", route: "/settings" };
  }
  if (has("xóa vườn", "xóa chủ vườn")) {
    return { text: "Để xóa chủ vườn:\n1. Vào Thiết lập\n2. Vuốt trái tên chủ vườn\n3. Nhấn Xóa để xác nhận", route: "/settings" };
  }
  if (has("đổi người", "chọn lại người", "người khác", "đổi tốp")) {
    return { text: "Nhấn vào ô \"Tốp hái\" (hoặc người làm) ở đầu màn hình Hôm nay để chọn người làm khác.", route: "/" };
  }
  if (has("đổi vườn", "chọn lại vườn", "vườn khác", "chủ vườn khác")) {
    return { text: "Nhấn vào ô \"Chủ vườn\" ở đầu màn hình Hôm nay để chọn chủ vườn khác.", route: "/" };
  }

  // ── Ứng tiền / tạm ứng hướng dẫn ──
  if (has("cách ứng", "ứng như thế nào", "làm sao ứng", "hướng dẫn tạm ứng", "ứng tiền ở đâu")) {
    return { text: "Để ghi ứng tiền:\n1. Vào tab Hôm nay\n2. Chọn người làm và chủ vườn\n3. Vuốt sang hoặc nhấn biểu tượng đồng tiền bên cạnh tên người làm\n4. Nhập số tiền đã ứng và ghi chú (tùy chọn)\n\nSố tiền ứng sẽ tự trừ vào tổng kết cuối vụ.", route: "/" };
  }

  // ── Giá / đơn giá ──
  if (has("đổi giá", "thay giá", "cập nhật giá", "giá mới", "nhập giá", "đặt giá", "giá bao nhiêu")) {
    if (has("giá bao nhiêu", "giá hiện tại", "giá đang")) return answerPrice(b);
    return { text: `Để đổi giá hái/công:\n• Về trang Hôm nay\n• Nhấn vào ô giá (màu vàng/xanh phía trên)\n• Nhập giá mới rồi xác nhận${b.currentWorker && b.currentPrice > 0 ? `\n\nGiá ${b.currentWorker.name} hiện tại: ${b.currentPrice.toLocaleString("vi-VN")} đ/kg` : ""}`, route: "/" };
  }

  // ── Hướng dẫn tính năng ──
  if (has("đổi kiểu tính", "chuyển kiểu tính", "kiểu tính khoán", "đổi cách tính", "tính hố", "tính sào", "tính kg", "đổi tính", "tính bao", "tính sản lượng")) {
    return { text: "Để đổi kiểu tính khoán:\n1. Vào Thiết lập (tab dưới)\n2. Trong phần Công việc làm khoán, tìm công việc muốn đổi\n3. Nhấn vào → chọn kiểu tính phù hợp\n\nCác kiểu tính:\n• Tính kg: Sản lượng × giá/kg\n• Tính hố: Số hố × giá/hố\n• Tính bao: Số bao × giá/bao\n• Tính sản lượng kg: Tổng kg khoán × giá/kg (1 người/1 lô)\n• Tính sào: Nhập tổng tiền theo diện tích", route: "/settings" };
  }
  if (has("đổi ngôn ngữ", "chuyển ngôn ngữ", "tiếng êđê", "klei êđê", "ngôn ngữ", "language")) {
    return { text: "Để đổi ngôn ngữ:\n1. Mở Menu (tab cuối)\n2. Nhấn Cài đặt ứng dụng\n3. Cuộn xuống phần Ngôn ngữ / Klei Blŭ\n4. Chọn Tiếng Việt hoặc Tiếng Êđê\n\nApp hỗ trợ đầy đủ cả 2 ngôn ngữ.", route: "/app-settings" };
  }
  if (has("chuyển chế độ hái", "đổi chế độ hái", "hái khoán", "hái ngày", "chế độ hái", "chuyển hái", "kiểu hái")) {
    return { text: "Để chuyển giữa Hái khoán và Hái ngày:\n• Nhìn vào hàng trên cùng màn hình Hôm nay\n• Nhấn biểu tượng 📦 (Hái khoán – tính theo kg)\n• Hoặc biểu tượng 📅 (Hái ngày – điểm danh)\n\nHái khoán: ghi từng kg hái mỗi cân\nHái ngày: chấm công từng ngày, tính lương theo ngày" };
  }
  if (has("bật kết hợp", "tắt kết hợp", "kết hợp công việc", "combine", "nhiều công việc cùng lúc")) {
    return { text: "Để bật chế độ Kết hợp công việc:\n1. Vào Thiết lập (tab dưới)\n2. Cuộn xuống phần Kết hợp công việc\n3. Bật công tắc và chọn các công việc muốn kết hợp\n\n→ Cho phép ghi nhiều loại công việc trong cùng một ngày (ví dụ: vừa hái cà phê vừa hái tiêu).", route: "/settings" };
  }
  if (has("xuất dữ liệu", "export", "in báo cáo", "tải về", "pdf", "chia sẻ")) {
    return { text: "Để in / chia sẻ báo cáo:\n1. Vào tab Tổng kết\n2. Nhấn nút chia sẻ / in ở góc trên phải\n3. Chọn chia sẻ qua Zalo, lưu PDF...\n\nBáo cáo bao gồm tổng kg, thu nhập, ứng tiền từng người.", route: "/totals" };
  }
  if (has("backup", "sao lưu", "khôi phục", "xuất nhập", "import export", "dữ liệu mất")) {
    return { text: "Để sao lưu dữ liệu:\n1. Vào Cài đặt ứng dụng\n2. Cuộn xuống phần Sao lưu\n3. Nhấn Xuất để tải file backup về máy\n4. Nhấn Nhập để khôi phục từ file đã lưu\n\n⚠ Nên sao lưu định kỳ để tránh mất dữ liệu.", route: "/app-settings" };
  }
  if (has("xếp hạng", "ranking", "ai hái nhiều", "ai nhiều nhất", "top người làm", "người giỏi nhất")) {
    return answerRanking(b);
  }

  // ── Hôm nay ──
  if (has("hôm nay", "today", "ngày hôm nay", "làm được gì", "được gì hôm", "hôm nay thế nào")) return answerToday(b);

  // ── Tuần này / tuần trước ──
  if (has("tuần này", "tuần nay", "this week")) return answerWeek(b);
  if (has("last week", "tuần qua")) return answerLastWeek(b);

  // ── Tháng này / tháng trước ──
  if (has("tháng này", "tháng nay", "this month")) return answerMonth(b);
  if (has("last month", "tháng qua")) return answerLastMonth(b);

  // ── Theo chủ vườn ──
  if (has("theo chủ vườn", "từng vườn", "mỗi vườn", "chia theo vườn")) return answerByGarden(b);

  // ── Người làm ──
  if (has("danh sách người", "ai đang làm", "người làm việc", "có mấy người", "mấy người", "bao nhiêu người", "cả hai người làm", "list người")) return answerWorkerList(b);
  if (has("đang chọn ai", "chọn người nào", "người hiện tại", "người làm hiện", "ai đang chọn", "tôi chọn ai")) return answerCurrentWorker(b);

  // ── Chủ vườn ──
  if (has("danh sách vườn", "ai làm chủ vườn", "có mấy vườn", "mấy vườn", "list vườn")) return answerGardenList(b);
  if (has("chủ vườn") && has("danh sách", "mấy", "bao nhiêu", "list")) return answerGardenList(b);

  // ── Thu nhập / tiền ──
  if (has("thu nhập", "lương", "kiếm được", "tiền kiếm", "mấy thu nhập", "tổng thu nhập", "tổng tiền", "tổng lương")) return answerIncome(b);

  // ── Kg / sản lượng ──
  if (has("bao nhiêu kg", "tổng kg", "hái được", "hái bao nhiêu", "mấy kg", "được mấy kg", "kg được", "cân được", "tổng cân")) return answerKg(b);

  // ── Ứng tiền / tạm ứng ──
  if (has("tạm ứng", "đã ứng", "advance", "mượn", "ứng bao nhiêu", "ứng mấy", "ứng tiền")) return answerAdvances(b);

  // ── Garden-specific all-workers query: "tất cả người cho chủ X" ──
  for (const g of b.gardenOwners) {
    if (q.includes(g.name.toLowerCase()) && has("tất cả", "tất cả người", "thống kê", "tổng hợp", "mấy người", "bao nhiêu người", "tổng cho")) {
      return answerAllWorkersForGarden(g, b);
    }
  }

  // ── Worker-specific query: "X làm được bao nhiêu / X ứng / X tăng ca ..." ──
  // NOTE: worker-specific checks MUST come before global "bao nhiêu bao" / "mấy bao" etc.
  for (const ws of b.workerStats) {
    if (q.includes(ws.name.toLowerCase())) {
      // Advance / money-taken intent — must check BEFORE generic detail
      if (has("tạm ứng", "khoản ứng", "ứng tiền", "đã ứng", "mấy khoản", "mấy tạm ứng", "bao nhiêu khoản")) {
        return answerAdvancesForWorker(ws, b);
      }
      // Overtime intent
      if (has("tăng ca", "giờ tăng", "ot", "tăng thêm giờ")) {
        return answerOvertimeForWorker(ws, b);
      }
      // Hái ngày / làm công check
      if (has("hái ngày", "làm ngày", "điểm danh", "có làm ngày", "hái ngày không", "làm ngày không", "có làm công không")) {
        return answerHaiNgayCheck(ws, b);
      }
      // Hole count (tính hố)
      if (has("bao nhiêu hố", "mấy hố", "số hố", "tính hố", "được hố")) {
        return answerHoleCountForWorker(ws, b);
      }
      // Bag count (tính bao)
      if (has("mấy bao", "bao nhiêu bao", "số bao", "đếm bao") || hasRaw("tính bao", "tổng bao")) {
        return answerBagsForWorker(ws, b);
      }
      // Sản lượng kg (tính sản lượng kg khoán)
      if (hasRaw("sản lượng kg", "tính sản lượng", "sl kg") || has("sản lượng khoán")) {
        return answerSanLuongKgForWorker(ws, b);
      }
      // Area (tính diện tích / sào)
      if (has("diện tích", "tính sào", "mấy sào", "hecta", "tính diện")) {
        return answerAreaForWorker(ws, b);
      }
      // Co-worker / làm chung
      if (has("làm chung", "cùng làm", "nhóm làm", "chung nhóm", "làm nhóm", "chung với ai", "cùng với ai", "chung người")) {
        return answerLamChungForWorker(ws, b);
      }
      // Worker + specific garden
      for (const g of b.gardenOwners) {
        if (q.includes(g.name.toLowerCase())) {
          return answerWorkerKgForGarden(ws, g, b);
        }
      }
      return answerWorkerDetail(ws, b);
    }
  }

  // ── Global aggregate queries (no specific worker named) ──

  // ── Làm chung nhóm ──
  if (has("làm chung", "cùng làm", "nhóm làm", "chung nhóm", "làm nhóm", "chung với ai", "cùng với ai", "chung người")) return answerLamChungOverall(b);

  // ── Tính bao ──
  if (has("mấy bao", "bao nhiêu bao", "số bao", "đếm bao") || hasRaw("tính bao", "tổng bao")) return answerBagsOverall(b);

  // ── Tính sản lượng kg (khoán) ──
  if (hasRaw("sản lượng kg", "tính sản lượng", "sl kg") || has("sản lượng khoán")) return answerSanLuongKgOverall(b);

  // ── Ngày công ──
  if (has("ngày công", "bao nhiêu ngày", "đã làm ngày nào", "ngày làm", "mấy ngày", "làm mấy ngày", "tổng ngày")) return answerDaysWorked(b);

  // ── Giá ──
  if (has("giá hiện tại", "giá công", "giá hái", "giá mỗi kg", "giá kg", "đang giá")) return answerPrice(b);

  // ── Loại công việc / chế độ ──
  if (has("công việc gì", "chế độ gì", "đang làm gì", "loại công", "mode", "đang làm kiểu", "làm loại gì", "công việc hiện")) return answerJobType(b);

  // ── Tình trạng tổng quan ──
  if (has("tình trạng", "tóm tắt", "summary", "tổng quan", "báo cáo nhanh", "tổng hợp", "cho biết tất cả", "tất cả thông tin")) return answerSummary(b);

  // ── Thực nhận / còn lại ──
  if (has("thực nhận", "còn lại", "sau khi trừ", "net", "trừ ứng", "thực tế nhận", "còn được bao nhiêu", "trừ đi")) return answerNet(b);

  // ── Help ──
  if (has("giúp", "help", "hướng dẫn", "làm gì được", "hỏi gì", "bạn biết gì", "có thể hỏi gì")) return answerHelp();

  // ── Default ──
  return {
    text: `Tôi chưa hiểu câu này. Thử hỏi:\n\n📊 Dữ liệu:\n• "Hôm nay làm được mấy kg?"\n• "Tháng này thu nhập bao nhiêu?"\n• "17/5 làm được gì?"\n\n👥 Người & vườn:\n• "[Tên người] làm được bao nhiêu?"\n• "Ai hái nhiều nhất?"\n\n⚙️ Tính năng:\n• "Tab tổng kết dùng để làm gì?"\n• "Cách ứng tiền"\n• "Thêm người làm"\n\nGõ "hướng dẫn" để xem đầy đủ.`
  };
}

// ── Answer builders ───────────────────────────────────────────────────────────
function answerToday(b: Brain): Reply {
  const { todayRecords, workers, gardenOwners, today } = b;
  const dateStr = fDate(today);

  if (todayRecords.length === 0) {
    // Check lam cong attendance
    if (b.currentWorker && b.currentGarden) {
      const att = getAttendance(b.currentWorker.id, b.currentGarden.id);
      const entry = att[today];
      if (entry?.status === "worked") {
        const salary = getAdminSalary(b.currentWorker.id);
        return { text: `Hôm nay (${dateStr}) — Chế độ làm công:\n• ${b.currentWorker.name} đã điểm danh đi làm\n• Lương ngày: ${fMoney(salary * 1000)}` };
      }
    }
    return { text: `Hôm nay (${dateStr}) chưa có bản ghi nào.\n\nVề trang chủ để thêm bản ghi mới.`, route: "/" };
  }

  const lines: string[] = [`Hôm nay (${dateStr}) — ${todayRecords.length} bản ghi:`];
  const workerGroups = new Map<number, { name: string; totalKg: number; count: number }>();
  todayRecords.forEach((r: any) => {
    const wName = workers.find((w: any) => w.id === r.workerId)?.name ?? "?";
    const g = workerGroups.get(r.workerId) ?? { name: wName, totalKg: 0, count: 0 };
    g.totalKg += r.totalKg || 0;
    g.count++;
    workerGroups.set(r.workerId, g);
  });
  workerGroups.forEach(g => {
    lines.push(`• ${g.name}: ${fKg(g.totalKg)}`);
  });
  return { text: lines.join("\n") };
}

function answerWeek(b: Brain): Reply {
  const { weekRecords, workers } = b;
  if (weekRecords.length === 0) return { text: "Tuần này chưa có bản ghi nào." };
  const totalKg = weekRecords.reduce((s: number, r: any) => s + (r.totalKg || 0), 0);
  const days = new Set(weekRecords.map((r: any) => r.date)).size;
  const workerSet = new Set(weekRecords.map((r: any) => workers.find((w: any) => w.id === r.workerId)?.name).filter(Boolean));
  return {
    text: `Tuần này:\n• ${weekRecords.length} bản ghi, ${days} ngày làm\n• Tổng sản lượng: ${fKg(totalKg)}\n• Người làm: ${[...workerSet].join(", ") || "—"}`
  };
}

function answerMonth(b: Brain): Reply {
  const { monthRecords, workers } = b;
  const today = new Date();
  const monthLabel = `Tháng ${today.getMonth() + 1}/${today.getFullYear()}`;

  // Count lam cong days this month
  let lcDaysThisMonth = 0;
  let lcIncomeThisMonth = 0;
  workers.forEach((w: any) => {
    b.gardenOwners.forEach((g: any) => {
      const att = getAttendance(w.id, g.id);
      Object.entries(att).forEach(([dateKey, entry]: [string, any]) => {
        try {
          const d = new Date(dateKey);
          if (d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear() && entry?.status === "worked") {
            lcDaysThisMonth++;
            lcIncomeThisMonth += getAdminSalary(w.id) * 1000;
          }
        } catch { /* skip */ }
      });
    });
  });

  if (monthRecords.length === 0 && lcDaysThisMonth === 0) return { text: `${monthLabel} chưa có bản ghi nào.` };

  const totalKg = monthRecords.reduce((s: number, r: any) => s + (r.totalKg || 0), 0);
  const days = new Set(monthRecords.map((r: any) => r.date)).size;
  const workerGroups = new Map<string, { kg: number; income: number }>();

  monthRecords.forEach((r: any) => {
    const n = workers.find((w: any) => w.id === r.workerId)?.name ?? "?";
    const price = getWorkerPrice(r.workerId) || (b.currentPrice || 0);
    const income = (r.totalKg || 0) * price * 1000;
    const cur = workerGroups.get(n) ?? { kg: 0, income: 0 };
    workerGroups.set(n, { kg: cur.kg + (r.totalKg || 0), income: cur.income + income });
  });

  const lines = [`📅 ${monthLabel}: ${monthRecords.length > 0 ? `${monthRecords.length} bản ghi, ${days} ngày` : ""}${lcDaysThisMonth > 0 ? `, ${lcDaysThisMonth} ngày làm công` : ""}`];
  if (totalKg > 0) lines.push(`Tổng sản lượng: ${fKg(totalKg)}`);
  workerGroups.forEach((data, name) => {
    let line = `• ${name}: ${fKg(data.kg)}`;
    if (data.income > 0) line += ` (~${fMoney(data.income)})`;
    lines.push(line);
  });
  if (lcIncomeThisMonth > 0) lines.push(`Thu nhập làm công: ~${fMoney(lcIncomeThisMonth)}`);
  lines.push("\nXem đầy đủ tại Tổng kết.");
  return { text: lines.join("\n"), route: "/totals", actions: [{ label: "Mở Tổng kết", route: "/totals" }] };
}

function answerWorkerList(b: Brain): Reply {
  if (b.workers.length === 0) return { text: "Chưa có người làm nào. Vào Cài đặt để thêm người làm.", route: "/settings" };
  const lines = [`Danh sách người làm (${b.workers.length} người):`];
  b.workerStats.forEach(ws => {
    const total = ws.recordCount + ws.daysLamCong;
    if (total > 0) {
      lines.push(`• ${ws.name}: ${total} ngày ghi nhận`);
    } else {
      lines.push(`• ${ws.name}`);
    }
  });
  if (b.currentWorker) lines.push(`\nĐang chọn: ${b.currentWorker.name}`);
  return { text: lines.join("\n") };
}

function answerCurrentWorker(b: Brain): Reply {
  if (!b.currentWorker) return { text: "Chưa chọn người làm nào. Nhấn vào ô người làm trên màn hình chính để chọn." };
  const ws = b.workerStats.find(w => w.id === b.currentWorker.id);
  const total = (ws?.recordCount || 0) + (ws?.daysLamCong || 0);
  let text = `Đang chọn: ${b.currentWorker.name}`;
  if (b.currentGarden) text += `\nChủ vườn: ${b.currentGarden.name}`;
  text += `\nLoại công: ${b.jobLabel}`;
  if (total > 0) text += `\nTổng ngày ghi nhận: ${total}`;
  return { text };
}

function answerGardenList(b: Brain): Reply {
  if (b.gardenOwners.length === 0) return { text: "Chưa có chủ vườn nào. Vào Cài đặt để thêm.", route: "/settings" };
  const lines = [`Danh sách chủ vườn (${b.gardenOwners.length}):`];
  b.gardenOwners.forEach((g: any) => {
    const recordsForGarden = b.allRecords.filter((r: any) => r.gardenOwnerId === g.id);
    if (recordsForGarden.length > 0) {
      lines.push(`• ${g.name}: ${recordsForGarden.length} bản ghi`);
    } else {
      lines.push(`• ${g.name}`);
    }
  });
  if (b.currentGarden) lines.push(`\nĐang chọn: ${b.currentGarden.name}`);
  return { text: lines.join("\n") };
}

function answerIncome(b: Brain): Reply {
  if (b.workerStats.every(w => w.income + w.incomeLamCong === 0)) {
    return { text: "Chưa có dữ liệu để tính thu nhập. Hãy thiết lập giá công trong trang cài đặt hoặc trang hôm nay.", route: "/settings" };
  }
  const lines = ["Thu nhập ước tính:"];
  b.workerStats.forEach(ws => {
    const total = ws.income + ws.incomeLamCong;
    if (total > 0) lines.push(`• ${ws.name}: ~${fMoney(total)}`);
  });
  if (b.totalAdvancesVND > 0 && b.currentWorker) {
    const ws = b.workerStats.find(w => w.id === b.currentWorker.id);
    const gross = (ws?.income || 0) + (ws?.incomeLamCong || 0);
    lines.push(`\nĐã ứng: ${fMoney(b.totalAdvancesVND)}`);
    lines.push(`Thực nhận (~): ${fMoney(gross - b.totalAdvancesVND)}`);
  }
  lines.push("\nXem chi tiết ở trang Tổng Kết.");
  return { text: lines.join("\n"), route: "/totals" };
}

function answerKg(b: Brain): Reply {
  if (b.totalKg === 0) return { text: "Chưa có sản lượng kg nào được ghi nhận." };
  const lines = [`Tổng sản lượng: ${fKg(b.totalKg)}`];
  b.workerStats.filter(w => w.totalKg > 0).forEach(ws => {
    lines.push(`• ${ws.name}: ${fKg(ws.totalKg)}`);
  });
  return { text: lines.join("\n") };
}

function answerAdvances(b: Brain): Reply {
  if (!b.currentWorker || !b.currentGarden) {
    return { text: "Cần chọn người làm và chủ vườn để xem ứng tiền." };
  }
  if (b.advances.length === 0) {
    return { text: `Chưa có khoản ứng tiền nào cho ${b.currentWorker.name} – ${b.currentGarden.name}.` };
  }
  const lines = [`Ứng tiền: ${b.currentWorker.name} – ${b.currentGarden.name}`];
  b.advances.forEach((a, i) => {
    const noteStr = a.note ? ` (${a.note})` : "";
    const dateStr = a.date ? ` – ${fDate(a.date)}` : "";
    lines.push(`${i + 1}. ${fMoney(a.amount * 1000)}${noteStr}${dateStr}`);
  });
  lines.push(`\nTổng đã ứng: ${fMoney(b.totalAdvancesVND)}`);
  return { text: lines.join("\n") };
}

function answerDaysWorked(b: Brain): Reply {
  const lines: string[] = [];
  b.workerStats.forEach(ws => {
    const total = ws.recordCount + ws.daysLamCong;
    if (total > 0) {
      let line = `• ${ws.name}: ${total} ngày`;
      if (ws.daysLamCong > 0 && ws.recordCount > 0) line += ` (${ws.recordCount} hái khoán + ${ws.daysLamCong} làm công)`;
      lines.push(line);
    }
  });
  if (lines.length === 0) return { text: "Chưa có ngày công nào được ghi nhận." };
  return { text: `Tổng ngày công:\n${lines.join("\n")}` };
}

function answerPrice(b: Brain): Reply {
  if (!b.currentWorker) {
    return { text: "Hãy chọn người làm để xem giá công." };
  }
  const price = getWorkerPrice(b.currentWorker.id);
  if (price <= 0) {
    return { text: `Chưa thiết lập giá cho ${b.currentWorker.name}. Nhập giá ở trang hôm nay.` };
  }
  let text = `Giá công ${b.currentWorker.name}:`;
  if (b.isHai) text += `\n• Giá hái: ${price.toLocaleString("vi-VN")} đ/kg`;
  else if (b.isLamCong) {
    const sal = getAdminSalary(b.currentWorker.id);
    text += `\n• Lương ngày: ${sal.toLocaleString("vi-VN")}k đ/ngày`;
  } else {
    text += `\n• Giá: ${price.toLocaleString("vi-VN")} đ/đơn vị`;
  }
  return { text };
}

function answerJobType(b: Brain): Reply {
  let text = `Chế độ công việc hiện tại: ${b.jobLabel}`;
  if (b.isHai) text += "\n→ Tính tiền theo kg hái được × giá hái";
  else if (b.isLamCong) text += "\n→ Tính tiền theo lương ngày (có thể bao gồm tăng ca)";
  else if (b.jobType) {
    const cj = b.customJobs.find(j => j.key === b.jobType);
    if (cj?.calcType === "ho") text += "\n→ Tính theo số hố × giá/hố";
    else if (cj?.calcType === "bao") text += "\n→ Tính theo số bao × giá/bao";
    else if (cj?.calcType === "san_luong_kg") text += "\n→ Tính theo tổng kg sản lượng × giá/kg (1 người/lô)";
    else if (cj?.calcType === "sao_hecta") text += "\n→ Tính theo diện tích (sào/héc ta)";
    else text += "\n→ Tính theo kg";
  }
  if (b.currentWorker) text += `\nNgười làm: ${b.currentWorker.name}`;
  if (b.currentGarden) text += `\nChủ vườn: ${b.currentGarden.name}`;
  return { text };
}

function answerSummary(b: Brain): Reply {
  const today = new Date();
  const lines = ["📊 Tóm tắt tổng quan:"];
  lines.push(`• Chế độ: ${b.jobLabel}`);
  lines.push(`• Người làm: ${b.currentWorker?.name ?? "Chưa chọn"}`);
  lines.push(`• Chủ vườn: ${b.currentGarden?.name ?? "Chưa chọn"}`);
  if (b.workers.length > 1) lines.push(`• Tổng số người làm: ${b.workers.length}`);
  if (b.gardenOwners.length > 1) lines.push(`• Tổng số vườn: ${b.gardenOwners.length}`);
  lines.push(`• Tổng bản ghi: ${b.totalRecords}`);
  if (b.totalKg > 0) lines.push(`• Tổng sản lượng: ${fKg(b.totalKg)}`);
  if (b.totalIncome > 0) lines.push(`• Thu nhập ước tính: ~${fMoney(b.totalIncome)}`);
  if (b.totalAdvancesVND > 0) {
    lines.push(`• Đã ứng: ${fMoney(b.totalAdvancesVND)}`);
    if (b.currentWorker) {
      const ws = b.workerStats.find(w => w.id === b.currentWorker.id);
      const gross = (ws?.income || 0) + (ws?.incomeLamCong || 0);
      lines.push(`• Còn lại phải trả: ~${fMoney(gross - b.totalAdvancesVND)}`);
    }
  }
  if (b.monthRecords.length > 0) {
    const monthKg = b.monthRecords.reduce((s: number, r: any) => s + (r.totalKg || 0), 0);
    lines.push(`• Tháng ${today.getMonth() + 1}: ${b.monthRecords.length} bản ghi${monthKg > 0 ? `, ${fKg(monthKg)}` : ""}`);
  }
  if (b.todayRecords.length > 0) {
    const todayKg = b.todayRecords.reduce((s: number, r: any) => s + (r.totalKg || 0), 0);
    lines.push(`• Hôm nay: ${b.todayRecords.length} bản ghi${todayKg > 0 ? `, ${fKg(todayKg)}` : ""}`);
  }
  return { text: lines.join("\n"), route: "/totals", actions: [{ label: "Xem Tổng kết chi tiết", route: "/totals" }] };
}

function answerNet(b: Brain): Reply {
  if (!b.currentWorker) return { text: "Cần chọn người làm để tính thực nhận." };
  const ws = b.workerStats.find(w => w.id === b.currentWorker.id);
  const gross = (ws?.income || 0) + (ws?.incomeLamCong || 0);
  if (gross === 0) return { text: "Chưa có dữ liệu thu nhập. Kiểm tra giá công đã được thiết lập chưa." };
  const net = gross - b.totalAdvancesVND;
  const lines = [
    `Thực nhận — ${b.currentWorker.name}:`,
    `• Tổng thu nhập: ~${fMoney(gross)}`,
    `• Đã ứng: ${fMoney(b.totalAdvancesVND)}`,
    `• Còn lại: ~${fMoney(net)}`,
  ];
  if (net < 0) lines.push(`⚠ Đã ứng nhiều hơn thu nhập ${fMoney(Math.abs(net))}`);
  return { text: lines.join("\n") };
}

function answerTotals(b: Brain, route: string): Reply {
  return answerSummary(b);
}

function answerWorkerDetail(ws: WorkerStats, b: Brain): Reply {
  const total = ws.recordCount + ws.daysLamCong;
  const totalIncome = ws.income + ws.incomeLamCong;
  const lines = [`${ws.name}:`];
  lines.push(`• Tổng ngày ghi nhận: ${total}`);
  if (ws.totalKg > 0) lines.push(`• Sản lượng: ${fKg(ws.totalKg)}`);
  if (ws.daysLamCong > 0) lines.push(`• Ngày làm công: ${ws.daysLamCong}`);
  if (totalIncome > 0) lines.push(`• Thu nhập ước tính: ~${fMoney(totalIncome)}`);
  else lines.push(`• Chưa có dữ liệu thu nhập`);
  // Advances for this worker
  const wAdvTotal = b.gardenOwners.reduce((s: number, g: any) => {
    const advs = getAdvances(g.id, ws.id);
    return s + advs.reduce((ss: number, a: any) => ss + (a.amount || 0) * 1000, 0);
  }, 0);
  if (wAdvTotal > 0) {
    lines.push(`• Đã ứng: ${fMoney(wAdvTotal)}`);
    lines.push(`• Còn lại: ~${fMoney(totalIncome - wAdvTotal)}`);
  }
  return { text: lines.join("\n") };
}

// ── Advances for a specific worker across all gardens ─────────────────────────
function answerAdvancesForWorker(ws: WorkerStats, b: Brain): Reply {
  const allAdvances: { garden: string; amount: number; note?: string; date?: string }[] = [];
  let total = 0;
  b.gardenOwners.forEach((g: any) => {
    const advs = getAdvances(g.id, ws.id);
    advs.forEach((a: any) => {
      allAdvances.push({ garden: g.name, amount: a.amount * 1000, note: a.note, date: a.date });
      total += a.amount * 1000;
    });
  });
  if (allAdvances.length === 0) {
    return { text: `${ws.name} chưa có khoản ứng tiền nào.` };
  }
  const multiGarden = b.gardenOwners.length > 1;
  const lines = [`Khoản ứng tiền — ${ws.name} (${allAdvances.length} khoản):`];
  allAdvances.forEach((a, i) => {
    let line = `${i + 1}. ${fMoney(a.amount)}`;
    if (multiGarden) line += ` (${a.garden})`;
    if (a.note) line += ` – ${a.note}`;
    if (a.date) line += ` – ${fDate(a.date)}`;
    lines.push(line);
  });
  lines.push(`\nTổng đã ứng: ${fMoney(total)}`);
  const ws2 = b.workerStats.find(w => w.id === ws.id);
  const gross = (ws2?.income || 0) + (ws2?.incomeLamCong || 0);
  if (gross > 0) lines.push(`Còn lại (~): ${fMoney(gross - total)}`);
  return { text: lines.join("\n") };
}

// ── Overtime for a specific worker ────────────────────────────────────────────
function answerOvertimeForWorker(ws: WorkerStats, b: Brain): Reply {
  const gids = b.gardenOwners.map((g: any) => g.id);
  const { totalHours, totalIncome } = getOvertimeForWorker(ws.id, gids);
  if (totalHours === 0) {
    return { text: `${ws.name} không có giờ tăng ca nào được ghi nhận.` };
  }
  const lines = [
    `Tăng ca — ${ws.name}:`,
    `• Tổng giờ tăng ca: ${totalHours}h`,
  ];
  if (totalIncome > 0) lines.push(`• Thu nhập tăng ca: ~${fMoney(totalIncome)}`);
  return { text: lines.join("\n") };
}

// ── Check if worker has "hái ngày" (attendance) data ─────────────────────────
function answerHaiNgayCheck(ws: WorkerStats, b: Brain): Reply {
  let hasHaiNgay = false;
  b.gardenOwners.forEach((g: any) => {
    const att = getAttendance(ws.id, g.id);
    if (Object.values(att).some((e: any) => e.status === "worked")) hasHaiNgay = true;
  });
  if (hasHaiNgay) {
    const gids = b.gardenOwners.map((g: any) => g.id);
    const { totalHours } = getOvertimeForWorker(ws.id, gids);
    const ws2 = b.workerStats.find(w => w.id === ws.id);
    const lines = [`${ws.name} có dữ liệu làm công theo ngày (điểm danh).`];
    if (ws2?.daysLamCong) lines.push(`• Tổng ngày làm: ${ws2.daysLamCong} ngày`);
    if (totalHours > 0) lines.push(`• Tổng tăng ca: ${totalHours}h`);
    if (ws2?.incomeLamCong) lines.push(`• Thu nhập làm công: ~${fMoney(ws2.incomeLamCong)}`);
    return { text: lines.join("\n") };
  }
  const hasKhoan = b.allRecords.some((r: any) => r.workerId === ws.id);
  if (hasKhoan) {
    return { text: `${ws.name} chỉ có dữ liệu hái khoán, không có dữ liệu làm công theo ngày.` };
  }
  return { text: `Không có dữ liệu nào cho ${ws.name}.` };
}

// ── Hole count (tính hố) for a worker ────────────────────────────────────────
function answerHoleCountForWorker(ws: WorkerStats, b: Brain): Reply {
  const { totalHoles, totalIncome } = getHolesForWorker(ws.id, b.allRecords, b.customJobs);
  if (totalHoles === 0 && totalIncome === 0) {
    return { text: `Chưa có dữ liệu tính hố cho ${ws.name}.` };
  }
  const lines = [
    `Tính hố — ${ws.name}:`,
    `• Tổng số hố: ${totalHoles.toLocaleString("vi-VN")} hố`,
  ];
  if (totalIncome > 0) lines.push(`• Thu nhập: ~${fMoney(totalIncome)}`);
  return { text: lines.join("\n") };
}

// ── Area (tính diện tích/sào) for a worker ────────────────────────────────────
function answerAreaForWorker(ws: WorkerStats, b: Brain): Reply {
  const { totalIncome, entries } = getAreaForWorker(ws.id, b.allRecords, b.customJobs);
  if (entries === 0) {
    return { text: `Chưa có dữ liệu tính diện tích cho ${ws.name}.` };
  }
  const lines = [
    `Tính diện tích — ${ws.name}:`,
    `• ${entries} lần ghi nhận`,
    `• Thu nhập: ~${fMoney(totalIncome)}`,
  ];
  return { text: lines.join("\n") };
}

// ── Bag count (tính bao) for a worker ─────────────────────────────────────────
function answerBagsForWorker(ws: WorkerStats, b: Brain): Reply {
  const { totalBags, totalIncome, entries } = getBagsForWorker(ws.id, b.allRecords, b.customJobs);
  if (entries === 0) {
    return { text: `Chưa có dữ liệu tính bao cho ${ws.name}.` };
  }
  const lines = [
    `Tính bao — ${ws.name}:`,
    `• Tổng số bao: ${totalBags.toLocaleString("vi-VN")} bao`,
    `• ${entries} lần ghi nhận`,
  ];
  if (totalIncome > 0) lines.push(`• Thu nhập: ~${fMoney(totalIncome)}`);
  return { text: lines.join("\n") };
}

// ── Bag count (tính bao) tổng tất cả workers ──────────────────────────────────
function answerBagsOverall(b: Brain): Reply {
  const hasAny = b.workerStats.some(ws => getBagsForWorker(ws.id, b.allRecords, b.customJobs).entries > 0);
  if (!hasAny) return { text: "Chưa có dữ liệu tính bao nào được ghi nhận." };
  const lines = ["🧺 Thống kê tính bao:"];
  b.workerStats.forEach(ws => {
    const { totalBags, totalIncome, entries } = getBagsForWorker(ws.id, b.allRecords, b.customJobs);
    if (entries > 0) {
      let line = `• ${ws.name}: ${totalBags.toLocaleString("vi-VN")} bao`;
      if (totalIncome > 0) line += ` (~${fMoney(totalIncome)})`;
      lines.push(line);
    }
  });
  lines.push("\nXem chi tiết tại Tổng kết.");
  return { text: lines.join("\n"), route: "/totals", actions: [{ label: "Mở Tổng kết", route: "/totals" }] };
}

// ── Làm chung / co-worker detection ──────────────────────────────────────────

type CoWorkEntry = { date: string; jobLabel: string; coWorkers: string[] };

function getCoWorkDays(wid: number, records: any[], customJobs: { key: string; label: string; calcType?: string }[], workers: { id: number; name: string }[]): CoWorkEntry[] {
  const results: CoWorkEntry[] = [];
  const workerRecords = records.filter((r: any) => r.workerId === wid);
  workerRecords.forEach((r: any) => {
    const calcType = customJobs.find(j => j.key === r.jobType)?.calcType;
    if (!calcType || !["ho", "bao", "san_luong_kg"].includes(calcType)) return;
    const ex = getKhoanExtraWithCalcType(r.jobType, r.workerId, r.gardenOwnerId, r.date, calcType) as any;
    if (!ex.lamChung && (ex.workerCount || 1) <= 1) return;
    const coWorkerRecords = records.filter((other: any) =>
      other.workerId !== wid &&
      other.date === r.date &&
      other.jobType === r.jobType &&
      other.gardenOwnerId === r.gardenOwnerId
    );
    const coNames = coWorkerRecords
      .map((o: any) => workers.find(w => w.id === o.workerId)?.name)
      .filter(Boolean) as string[];
    if (coNames.length === 0 && (ex.workerCount || 1) > 1) {
      results.push({ date: r.date, jobLabel: customJobs.find(j => j.key === r.jobType)?.label || r.jobType, coWorkers: [] });
    } else if (coNames.length > 0) {
      const existing = results.find(e => e.date === r.date && e.jobLabel === (customJobs.find(j => j.key === r.jobType)?.label || r.jobType));
      if (!existing) {
        results.push({ date: r.date, jobLabel: customJobs.find(j => j.key === r.jobType)?.label || r.jobType, coWorkers: [...new Set(coNames)] });
      }
    }
  });
  results.sort((a, b) => b.date.localeCompare(a.date));
  return results;
}

function answerLamChungForWorker(ws: WorkerStats, b: Brain): Reply {
  const entries = getCoWorkDays(ws.id, b.allRecords, b.customJobs, b.workers);
  if (entries.length === 0) {
    return { text: `${ws.name} chưa có ngày nào ghi nhận làm chung nhóm.` };
  }
  const lines = [`👥 Những ngày ${ws.name} làm chung:`];
  entries.slice(0, 10).forEach(e => {
    const d = e.date.split("-").reverse().join("/");
    if (e.coWorkers.length > 0) {
      lines.push(`• ${d} (${e.jobLabel}): cùng với ${e.coWorkers.join(", ")}`);
    } else {
      lines.push(`• ${d} (${e.jobLabel}): làm chung nhóm`);
    }
  });
  if (entries.length > 10) lines.push(`...và ${entries.length - 10} ngày khác.`);
  return { text: lines.join("\n") };
}

function answerLamChungOverall(b: Brain): Reply {
  const allEntries: { workerName: string; entry: CoWorkEntry }[] = [];
  b.workers.forEach(w => {
    getCoWorkDays(w.id, b.allRecords, b.customJobs, b.workers).forEach(e => {
      if (!allEntries.find(x => x.entry.date === e.date && x.workerName === w.name)) {
        allEntries.push({ workerName: w.name, entry: e });
      }
    });
  });
  allEntries.sort((a, b) => b.entry.date.localeCompare(a.entry.date));
  const uniqueDates = [...new Set(allEntries.map(x => x.entry.date))].slice(0, 7);
  if (uniqueDates.length === 0) return { text: "Chưa có dữ liệu làm chung nhóm nào được ghi nhận." };
  const lines = ["👥 Các ngày làm chung nhóm gần đây:"];
  uniqueDates.forEach(date => {
    const d = date.split("-").reverse().join("/");
    const dayEntries = allEntries.filter(x => x.entry.date === date);
    const allWorkerNames = [...new Set(dayEntries.map(x => x.workerName))];
    const job = dayEntries[0]?.entry.jobLabel || "";
    lines.push(`• ${d} (${job}): ${allWorkerNames.join(", ")}`);
  });
  return { text: lines.join("\n") };
}

// ── Sản lượng kg (tính sản lượng kg) for a worker ─────────────────────────────
function answerSanLuongKgForWorker(ws: WorkerStats, b: Brain): Reply {
  const { totalKg, totalIncome, entries } = getSanLuongKgForWorker(ws.id, b.allRecords, b.customJobs);
  if (entries === 0) {
    return { text: `Chưa có dữ liệu sản lượng kg khoán cho ${ws.name}.` };
  }
  const lines = [
    `Sản lượng kg khoán — ${ws.name}:`,
    `• Tổng sản lượng: ${fKg(totalKg)}`,
    `• ${entries} lần ghi nhận`,
  ];
  if (totalIncome > 0) lines.push(`• Thu nhập: ~${fMoney(totalIncome)}`);
  return { text: lines.join("\n") };
}

// ── Sản lượng kg tổng tất cả workers ─────────────────────────────────────────
function answerSanLuongKgOverall(b: Brain): Reply {
  const hasAny = b.workerStats.some(ws => getSanLuongKgForWorker(ws.id, b.allRecords, b.customJobs).entries > 0);
  if (!hasAny) return { text: "Chưa có dữ liệu sản lượng kg khoán nào được ghi nhận." };
  const lines = ["📦 Thống kê sản lượng kg khoán:"];
  b.workerStats.forEach(ws => {
    const { totalKg, totalIncome, entries } = getSanLuongKgForWorker(ws.id, b.allRecords, b.customJobs);
    if (entries > 0) {
      let line = `• ${ws.name}: ${fKg(totalKg)}`;
      if (totalIncome > 0) line += ` (~${fMoney(totalIncome)})`;
      lines.push(line);
    }
  });
  lines.push("\nXem chi tiết tại Tổng kết.");
  return { text: lines.join("\n"), route: "/totals", actions: [{ label: "Mở Tổng kết", route: "/totals" }] };
}

// ── Worker kg + money for a specific garden ───────────────────────────────────
function answerWorkerKgForGarden(ws: WorkerStats, garden: any, b: Brain): Reply {
  const gardenRecords = b.allRecords.filter((r: any) => r.workerId === ws.id && r.gardenOwnerId === garden.id);
  if (gardenRecords.length === 0) {
    return { text: `${ws.name} chưa có bản ghi nào cho ${garden.name}.` };
  }
  const totalKg = gardenRecords.reduce((s: number, r: any) => s + (r.totalKg || 0), 0);
  const price = getWorkerPrice(ws.id) || (b.currentPrice || 0);
  const income = totalKg * price * 1000;
  const lines = [
    `${ws.name} → ${garden.name}:`,
    `• Tổng sản lượng: ${fKg(totalKg)}`,
  ];
  if (income > 0) lines.push(`• Thu nhập: ~${fMoney(income)}`);
  lines.push(`• Số bản ghi: ${gardenRecords.length}`);
  return { text: lines.join("\n") };
}

// ── All workers for a specific garden ─────────────────────────────────────────
function answerAllWorkersForGarden(garden: any, b: Brain): Reply {
  const gardenRecords = b.allRecords.filter((r: any) => r.gardenOwnerId === garden.id);
  if (gardenRecords.length === 0) {
    return { text: `${garden.name} chưa có bản ghi nào.` };
  }
  const workerMap = new Map<number, { name: string; kg: number; income: number }>();
  gardenRecords.forEach((r: any) => {
    const wName = b.workers.find((w: any) => w.id === r.workerId)?.name ?? "?";
    const price = getWorkerPrice(r.workerId) || (b.currentPrice || 0);
    const cur = workerMap.get(r.workerId) ?? { name: wName, kg: 0, income: 0 };
    cur.kg += r.totalKg || 0;
    cur.income += (r.totalKg || 0) * price * 1000;
    workerMap.set(r.workerId, cur);
  });
  const totalKg = [...workerMap.values()].reduce((s, w) => s + w.kg, 0);
  const totalIncome = [...workerMap.values()].reduce((s, w) => s + w.income, 0);
  const lines = [`📋 ${garden.name} — ${workerMap.size} người hái:`];
  [...workerMap.values()].sort((a, z) => z.kg - a.kg).forEach(w => {
    let line = `• ${w.name}: ${fKg(w.kg)}`;
    if (w.income > 0) line += ` (~${fMoney(w.income)})`;
    lines.push(line);
  });
  lines.push(`\nTổng: ${fKg(totalKg)}`);
  if (totalIncome > 0) lines.push(`Tổng thu: ~${fMoney(totalIncome)}`);
  return { text: lines.join("\n"), actions: [{ label: "Xem Tổng kết", route: "/totals" }] };
}

function answerDate(dateStr: string, b: Brain): Reply {
  const { allRecords, workers, gardenOwners } = b;
  const dateRecords = allRecords.filter((r: any) => r.date === dateStr);
  const displayDate = (() => { try { return format(parseISO(dateStr), "dd/MM/yyyy"); } catch { return dateStr; } })();

  if (dateRecords.length === 0) {
    // Check lam cong attendance
    let lcFound = false;
    const lines: string[] = [`Ngày ${displayDate}:`];
    workers.forEach((w: any) => {
      gardenOwners.forEach((g: any) => {
        const att = getAttendance(w.id, g.id);
        const entry = att[dateStr];
        if (entry?.status === "worked") {
          lcFound = true;
          const sal = getAdminSalary(w.id);
          lines.push(`• ${w.name} (${g.name}) – làm công: ${fMoney(sal * 1000)}`);
        }
      });
    });
    if (lcFound) return { text: lines.join("\n"), actions: [{ label: "Xem trong Lịch sử", route: "/history" }] };
    return {
      text: `Ngày ${displayDate} không có bản ghi nào.`,
      actions: [{ label: "Mở Lịch sử", route: "/history" }]
    };
  }

  const lines: string[] = [`Ngày ${displayDate} — ${dateRecords.length} bản ghi:`];
  const workerGroups = new Map<number, { name: string; totalKg: number; gardenName: string }>();
  dateRecords.forEach((r: any) => {
    const wName = workers.find((w: any) => w.id === r.workerId)?.name ?? "?";
    const gName = gardenOwners.find((g: any) => g.id === r.gardenOwnerId)?.name ?? "?";
    const g = workerGroups.get(r.workerId) ?? { name: wName, totalKg: 0, gardenName: gName };
    g.totalKg += r.totalKg || 0;
    workerGroups.set(r.workerId, g);
  });
  workerGroups.forEach(g => {
    lines.push(`• ${g.name} (${g.gardenName}): ${fKg(g.totalKg)}`);
  });
  const total = dateRecords.reduce((s: number, r: any) => s + (r.totalKg || 0), 0);
  if (workerGroups.size > 1) lines.push(`Tổng: ${fKg(total)}`);

  return {
    text: lines.join("\n"),
    actions: [{ label: "Xem ngày này trong Lịch sử", route: "/history" }]
  };
}

function answerHelp(): Reply {
  return {
    text: `Tôi có thể trả lời:\n\n📊 Dữ liệu & phân tích:\n• "Hôm nay làm được mấy kg?"\n• "Tháng này thu nhập bao nhiêu?"\n• "Tháng trước như thế nào?"\n• "Ai hái nhiều nhất?"\n• "Phân tích theo từng vườn"\n• "17/5 làm được gì?"\n• "Thực nhận còn bao nhiêu?"\n\n🧺 Tính bao & sản lượng kg:\n• "Tổng bao"\n• "Tính sản lượng kg"\n• "[Tên người] mấy bao?"\n• "[Tên người] sản lượng kg khoán"\n\n👥 Người làm & nhóm:\n• "Danh sách người làm"\n• "[Tên người] làm được bao nhiêu?"\n• "Ứng tiền còn bao nhiêu?"\n• "Làm chung nhóm ngày nào?"\n• "[Tên người] làm chung ai?"\n\n⚙️ Tính năng & hướng dẫn:\n• "Tab tổng kết dùng để làm gì?"\n• "Cách ứng tiền"\n• "Thêm người làm mới"\n• "Đổi kiểu tính khoán"\n• "Cách sao lưu dữ liệu"\n\n💡 Sau khi tôi gợi ý trang nào, gõ "vào đó" để chuyển ngay.`
  };
}

// ── Ranking ───────────────────────────────────────────────────────────────────
function answerRanking(b: Brain): Reply {
  const ranked = b.workerStats
    .map(ws => ({ ...ws, total: ws.income + ws.incomeLamCong }))
    .filter(ws => ws.totalKg > 0 || ws.daysLamCong > 0)
    .sort((a, z) => z.totalKg - a.totalKg);

  if (ranked.length === 0) return { text: "Chưa có dữ liệu sản lượng để xếp hạng." };

  const lines = ["🏆 Xếp hạng sản lượng:"];
  const medals = ["🥇", "🥈", "🥉"];
  ranked.forEach((ws, i) => {
    const medal = medals[i] ?? `${i + 1}.`;
    let line = `${medal} ${ws.name}: ${fKg(ws.totalKg)}`;
    if (ws.total > 0) line += ` (~${fMoney(ws.total)})`;
    if (ws.daysLamCong > 0) line += ` | ${ws.daysLamCong} ngày làm công`;
    lines.push(line);
  });

  if (ranked.length > 1) {
    const top = ranked[0];
    const second = ranked[1];
    const diff = top.totalKg - second.totalKg;
    if (diff > 0) lines.push(`\n${top.name} hơn ${second.name}: ${fKg(diff)}`);
  }

  return { text: lines.join("\n"), actions: [{ label: "Xem Tổng kết", route: "/totals" }] };
}

// ── By garden ─────────────────────────────────────────────────────────────────
function answerByGarden(b: Brain): Reply {
  if (b.gardenOwners.length === 0) return { text: "Chưa có chủ vườn nào.", route: "/settings" };

  const gardenMap = new Map<number, { name: string; kg: number; records: number; workers: Set<string> }>();
  b.gardenOwners.forEach((g: any) => {
    gardenMap.set(g.id, { name: g.name, kg: 0, records: 0, workers: new Set() });
  });

  b.allRecords.forEach((r: any) => {
    const gd = gardenMap.get(r.gardenOwnerId);
    if (!gd) return;
    gd.kg += r.totalKg || 0;
    gd.records++;
    const wName = b.workers.find((w: any) => w.id === r.workerId)?.name;
    if (wName) gd.workers.add(wName);
  });

  const gardens = Array.from(gardenMap.values()).filter(g => g.records > 0);
  if (gardens.length === 0) return { text: "Chưa có bản ghi nào theo chủ vườn." };

  const lines = [`📋 Theo chủ vườn (${gardens.length} vườn có dữ liệu):`];
  gardens.sort((a, z) => z.kg - a.kg).forEach(g => {
    let line = `• ${g.name}: ${fKg(g.kg)}, ${g.records} bản ghi`;
    if (g.workers.size > 0) line += ` — ${[...g.workers].join(", ")}`;
    lines.push(line);
  });

  return { text: lines.join("\n"), actions: [{ label: "Xem Tổng kết", route: "/totals" }] };
}

// ── Last week ─────────────────────────────────────────────────────────────────
function answerLastWeek(b: Brain): Reply {
  const today = new Date();
  const startOfLastWeek = new Date(today);
  startOfLastWeek.setDate(today.getDate() - today.getDay() - 6);
  startOfLastWeek.setHours(0, 0, 0, 0);
  const endOfLastWeek = new Date(startOfLastWeek);
  endOfLastWeek.setDate(startOfLastWeek.getDate() + 6);
  endOfLastWeek.setHours(23, 59, 59, 999);

  const lastWeekRecords = b.allRecords.filter((r: any) => {
    try {
      const d = new Date(r.date);
      return d >= startOfLastWeek && d <= endOfLastWeek;
    } catch { return false; }
  });

  if (lastWeekRecords.length === 0) return { text: "Tuần trước không có bản ghi nào." };

  const totalKg = lastWeekRecords.reduce((s: number, r: any) => s + (r.totalKg || 0), 0);
  const days = new Set(lastWeekRecords.map((r: any) => r.date)).size;
  const workerSet = new Set(lastWeekRecords.map((r: any) => b.workers.find((w: any) => w.id === r.workerId)?.name).filter(Boolean));

  return {
    text: `Tuần trước:\n• ${lastWeekRecords.length} bản ghi, ${days} ngày làm\n• Tổng sản lượng: ${fKg(totalKg)}\n• Người làm: ${[...workerSet].join(", ") || "—"}`
  };
}

// ── Last month ────────────────────────────────────────────────────────────────
function answerLastMonth(b: Brain): Reply {
  const today = new Date();
  const lastMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
  const monthLabel = `Tháng ${lastMonthDate.getMonth() + 1}/${lastMonthDate.getFullYear()}`;

  const lastMonthRecords = b.allRecords.filter((r: any) => {
    try {
      const d = new Date(r.date);
      return d >= lastMonthDate && d <= lastMonthEnd;
    } catch { return false; }
  });

  // Lam cong for last month
  let lcDays = 0;
  let lcIncome = 0;
  b.workers.forEach((w: any) => {
    b.gardenOwners.forEach((g: any) => {
      const att = getAttendance(w.id, g.id);
      Object.entries(att).forEach(([dateKey, entry]: [string, any]) => {
        try {
          const d = new Date(dateKey);
          if (d >= lastMonthDate && d <= lastMonthEnd && entry?.status === "worked") {
            lcDays++;
            lcIncome += getAdminSalary(w.id) * 1000;
          }
        } catch { /* skip */ }
      });
    });
  });

  if (lastMonthRecords.length === 0 && lcDays === 0) {
    return { text: `${monthLabel} không có bản ghi nào.` };
  }

  const totalKg = lastMonthRecords.reduce((s: number, r: any) => s + (r.totalKg || 0), 0);
  const days = new Set(lastMonthRecords.map((r: any) => r.date)).size;
  const workerGroups = new Map<string, { kg: number; income: number }>();
  lastMonthRecords.forEach((r: any) => {
    const n = b.workers.find((w: any) => w.id === r.workerId)?.name ?? "?";
    const price = getWorkerPrice(r.workerId) || (b.currentPrice || 0);
    const inc = (r.totalKg || 0) * price * 1000;
    const cur = workerGroups.get(n) ?? { kg: 0, income: 0 };
    workerGroups.set(n, { kg: cur.kg + (r.totalKg || 0), income: cur.income + inc });
  });

  const lines = [`📅 ${monthLabel}: ${lastMonthRecords.length} bản ghi, ${days} ngày${lcDays > 0 ? ` + ${lcDays} ngày làm công` : ""}`];
  if (totalKg > 0) lines.push(`Tổng sản lượng: ${fKg(totalKg)}`);
  workerGroups.forEach((data, name) => {
    let line = `• ${name}: ${fKg(data.kg)}`;
    if (data.income > 0) line += ` (~${fMoney(data.income)})`;
    lines.push(line);
  });
  if (lcIncome > 0) lines.push(`Thu nhập làm công: ~${fMoney(lcIncome)}`);

  return { text: lines.join("\n"), actions: [{ label: "Xem Lịch sử", route: "/history" }] };
}

// ── Suggested quick questions ─────────────────────────────────────────────────
const QUICK_QUESTIONS = [
  "Hôm nay làm được mấy kg?",
  "Tháng này thu nhập bao nhiêu?",
  "Ai hái nhiều nhất?",
  "Ứng tiền còn bao nhiêu?",
  "Phân tích theo từng vườn",
  "Tháng trước như thế nào?",
  "Tab tổng kết dùng để làm gì?",
  "Tóm tắt tổng quan",
];

// ── Component ─────────────────────────────────────────────────────────────────
interface Msg { id: number; text: string; isUser: boolean; actions?: { label: string; route: string }[]; }

const HIDDEN_PATHS = ["/about", "/app-settings", "/settings"];

export function AIAssistantFAB() {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([
    { id: 1, text: "Xin chào! Tôi là trợ lý PEPHAN. Tôi có thể trả lời câu hỏi về người làm, sản lượng, thu nhập và ứng tiền dựa trên dữ liệu thực của bạn.\n\nGõ \"hướng dẫn\" để xem tôi có thể giúp gì.", isUser: false },
  ]);
  const [loading, setLoading] = useState(false);
  const [hasModal, setHasModal] = useState(false);
  const { theme } = useTheme();
  const { preset } = useUITheme();
  const [location, navigate] = useLocation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastRouteRef = useRef<string | null>(null);

  const { workerId, gardenOwnerId, jobType, selectedPrice } = useAppState();
  const { data: workers } = useGetWorkers();
  const { data: gardenOwners } = useGetGardenOwners();
  const { data: records } = useGetRecords(undefined, { query: { enabled: jobType !== "lam_cong" } });

  const brain = useMemo(() => buildBrain(
    (workers as any[]) ?? [],
    (gardenOwners as any[]) ?? [],
    (records as any[]) ?? [],
    workerId, gardenOwnerId, jobType, selectedPrice,
  ), [workers, gardenOwners, records, workerId, gardenOwnerId, jobType, selectedPrice]);

  // Detect any open dialog/modal backdrop
  useEffect(() => {
    let rafId: number;
    const checkModals = () => {
      const backdrops = document.querySelectorAll(".fixed.inset-0");
      const hasReal = Array.from(backdrops).some(el => {
        if ((el as HTMLElement).classList.contains("pointer-events-none")) return false;
        const z = parseInt(window.getComputedStyle(el as HTMLElement).zIndex || "0");
        return !isNaN(z) && z >= 30;
      });
      setHasModal(hasReal);
    };
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(checkModals);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => { observer.disconnect(); cancelAnimationFrame(rafId); };
  }, []);

  // Close chat when navigating away
  useEffect(() => {
    setOpen(false);
  }, [location]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (open && !minimized) {
      setTimeout(() => inputRef.current?.focus(), 200);
    }
  }, [open, minimized]);

  const handleSend = (text?: string) => {
    const userMsg = (text ?? input).trim();
    if (!userMsg) return;
    setInput("");
    setMessages(p => [...p, { id: Date.now(), text: userMsg, isUser: true }]);
    setLoading(true);
    setTimeout(() => {
      const reply = respond(userMsg, brain, lastRouteRef.current);
      if (reply.route) lastRouteRef.current = reply.route;
      const newMsg: Msg = { id: Date.now() + 1, text: reply.text, isUser: false, actions: reply.actions };
      setMessages(p => [...p, newMsg]);
      setLoading(false);
      if (reply.route) {
        const delay = reply.closeChat ? 600 : 800;
        setTimeout(() => {
          navigate(reply.route!);
          if (reply.closeChat) setOpen(false);
        }, delay);
      }
    }, 400);
  };

  const isDark = theme === "dark";

  // Hide on certain paths or when any modal/dialog is open
  if (HIDDEN_PATHS.includes(location) || hasModal) return null;

  return (
    <div
      className="fixed left-4 z-[45]"
      style={{ bottom: "calc(6.5rem + env(safe-area-inset-bottom, 0px))", fontFamily: CN.fontBody }}
    >
      <AnimatePresence>
        {open && !minimized && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className="absolute bottom-14 left-0 w-[296px] rounded-[28px] flex flex-col overflow-hidden"
            style={{
              height: 430,
              background: CN.surface,
              boxShadow: CN.dockShadow,
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-4 py-3.5 shrink-0"
              style={{ background: CN.cardInkBg }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ background: "rgba(255,255,255,0.14)" }}
                >
                  <MessageSquare className="w-4 h-4" color={CN.cardInkFg} strokeWidth={2.2} />
                </div>
                <div>
                  <p
                    className="font-black text-sm leading-none"
                    style={{ color: CN.cardInkFg, fontFamily: CN.fontRounded }}
                  >
                    Trợ lý PEPHAN
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setMinimized(true)}
                  className="w-7 h-7 rounded-full flex items-center justify-center transition-opacity active:opacity-70"
                  style={{ background: "rgba(255,255,255,0.12)" }}
                  aria-label="Thu gọn"
                >
                  <Minus className="w-3.5 h-3.5" color={CN.cardInkFg} strokeWidth={2.2} />
                </button>
                <button
                  onClick={() => setOpen(false)}
                  className="w-7 h-7 rounded-full flex items-center justify-center transition-opacity active:opacity-70"
                  style={{ background: "rgba(255,255,255,0.12)" }}
                  aria-label="Đóng"
                >
                  <X className="w-3.5 h-3.5" color={CN.cardInkFg} strokeWidth={2.2} />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5">
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn("flex flex-col", m.isUser ? "items-end" : "items-start")}
                >
                  <div
                    className={cn(
                      "max-w-[90%] rounded-[20px] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap",
                      m.isUser ? "rounded-tr-[6px]" : "rounded-tl-[6px]",
                    )}
                    style={
                      m.isUser
                        ? { background: CN.ink, color: CN.inkInverse }
                        : { background: CN.well, color: CN.ink }
                    }
                  >
                    {m.text}
                  </div>
                  {!m.isUser && m.actions && m.actions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5 max-w-[90%]">
                      {m.actions.map((a, idx) => (
                        <button
                          key={idx}
                          onClick={() => { navigate(a.route); setOpen(false); }}
                          className="text-[11px] px-3 py-1 rounded-full font-extrabold flex items-center gap-1 transition-opacity active:opacity-75"
                          style={{
                            background: CN.accentSoft,
                            color: CN.accent,
                            fontFamily: CN.fontRounded,
                          }}
                        >
                          <ChevronRight className="w-3 h-3" strokeWidth={2.4} />
                          {a.label}
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="rounded-[20px] rounded-tl-[6px] px-4 py-3" style={{ background: CN.well }}>
                    <div className="flex gap-1 items-center">
                      {[0, 1, 2].map(i => (
                        <motion.div
                          key={i}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ background: CN.secondary }}
                          animate={{ opacity: [0.3, 1, 0.3] }}
                          transition={{ duration: 0.9, delay: i * 0.2, repeat: Infinity }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Quick questions */}
            {messages.length <= 1 && (
              <div className="px-3.5 pb-1 shrink-0">
                <div className="flex flex-wrap gap-1.5 py-2">
                  {QUICK_QUESTIONS.slice(0, 4).map(q => (
                    <button
                      key={q}
                      onClick={() => handleSend(q)}
                      className="text-[11px] px-3 py-1.5 rounded-full font-bold transition-opacity active:opacity-75"
                      style={{
                        background: CN.canvas,
                        color: CN.text,
                        fontFamily: CN.fontRounded,
                      }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Input */}
            <div className="px-3 pb-3 pt-1 shrink-0">
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleSend()}
                  placeholder="Hỏi về dữ liệu của bạn..."
                  className="flex-1 text-[13px] px-4 py-2.5 rounded-full focus:outline-none"
                  style={{
                    background: CN.well,
                    color: CN.ink,
                  }}
                />
                <button
                  onClick={() => handleSend()}
                  disabled={!input.trim() || loading}
                  className="w-9 h-9 rounded-full flex items-center justify-center transition-transform active:scale-90 disabled:opacity-40 shrink-0"
                  style={{ background: CN.ink }}
                  aria-label="Gửi"
                >
                  <Send className="w-4 h-4" color={CN.inkInverse} strokeWidth={2.2} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimized bar */}
      <AnimatePresence>
        {open && minimized && (
          <motion.button
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            onClick={() => setMinimized(false)}
            className="absolute bottom-14 left-0 flex items-center gap-2 px-4 py-2.5 rounded-full"
            style={{
              background: CN.ink,
              boxShadow: CN.dockShadow,
              fontFamily: CN.fontRounded,
            }}
          >
            <MessageSquare className="w-3.5 h-3.5" color={CN.inkInverse} strokeWidth={2.2} />
            <span className="text-xs font-extrabold whitespace-nowrap" style={{ color: CN.inkInverse }}>
              Trợ lý PEPHAN
            </span>
            <ChevronRight className="w-3.5 h-3.5" color={CN.inkInverse} strokeWidth={2.2} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* FAB button */}
      <motion.button
        onClick={() => { setOpen(p => !p); setMinimized(false); }}
        whileTap={{ scale: 0.92 }}
        className="relative w-12 h-12 rounded-full flex items-center justify-center transition-colors"
        style={{
          background: open ? CN.surface : CN.ink,
          boxShadow: CN.dockShadow,
        }}
        aria-label="Trợ lý PEPHAN"
      >
        <AnimatePresence mode="wait">
          {open ? (
            <motion.div key="x" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.14 }}>
              <X className="w-5 h-5" color={CN.ink} strokeWidth={2.2} />
            </motion.div>
          ) : (
            <motion.div key="msg" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.14 }}>
              <MessageSquare className="w-5 h-5" color={CN.inkInverse} strokeWidth={2.2} />
            </motion.div>
          )}
        </AnimatePresence>
        {/* Unread dot when closed */}
        {!open && messages.length > 1 && (
          <span
            className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full"
            style={{ background: CN.accent, border: `2px solid ${CN.canvas}` }}
          />
        )}
      </motion.button>
    </div>
  );
}
