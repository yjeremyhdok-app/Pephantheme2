import { useState, useRef, useCallback, useEffect } from "react";
import { ScanLine, X, CheckCircle, RefreshCw, ChevronLeft, Plus, Trash2, AlertCircle, Loader2, UserPlus } from "lucide-react";
import { useTheme } from "@/hooks/use-theme";
import { useLocation } from "wouter";
import { useAppState } from "@/hooks/use-app-state";
import { useGetWorkers, useCreateRecord } from "@/lib/local-api-hooks";
import { getWorkers, createWorker as createDbWorker } from "@/lib/local-db";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { CN } from "@/theme/cornerNook";

const DEFAULT_COLS = 2;

type ScanRow = {
  id: string;
  rawName: string;
  workerId: number | null;
  kgs: string[];
  isNewWorker: boolean;
};

type ScanState = {
  date: string;
  rows: ScanRow[];
  numCols: number;
};

function normVietnamese(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
}

function extractDateFromText(text: string): string | null {
  const cleaned = text.replace(/[|!lI]/g, "/");
  const patterns = [
    /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/,
    /ngày\s*(\d{1,2})[\/\-\. ]+(\d{1,2})/i,
    /(\d{1,2})[\/\-\.](\d{1,2})/,
    /(\d{1,2})\s+(\d{1,2})\s*$/m,
  ];
  for (const pat of patterns) {
    const m = cleaned.match(pat);
    if (m) {
      const day = parseInt(m[1]);
      const month = parseInt(m[2]);
      const year = m[3] ? parseInt(m[3]) : new Date().getFullYear();
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
        return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
    }
  }
  return null;
}

function looksLikeDateNums(nums: number[]): boolean {
  if (nums.length === 2) {
    return nums[0] >= 1 && nums[0] <= 31 && nums[1] >= 1 && nums[1] <= 12;
  }
  if (nums.length === 3) {
    return nums[0] >= 1 && nums[0] <= 31 && nums[1] >= 1 && nums[1] <= 12 && nums[2] >= 2000 && nums[2] <= 2100;
  }
  return false;
}

async function compressImageForGemini(file: File, maxSize = 1024): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      resolve({ base64: dataUrl.split(",")[1], mimeType: "image/jpeg" });
    };
    img.onerror = reject;
    img.src = url;
  });
}

async function scanWithGemini(file: File): Promise<ScanState> {
  const apiKey = (import.meta.env.VITE_GOOGLE_API_KEY as string) || "";
  if (!apiKey) throw new Error("No Gemini API key");

  const { base64, mimeType } = await compressImageForGemini(file);

  const prompt = `Đây là ảnh phiếu ghi công thu hoạch viết tay. Hãy đọc và trích xuất thông tin.

Phiếu thường có 2 dạng:
1. Một tên ở đầu, sau đó nhiều hàng số (mỗi hàng là một lần cân riêng cho người đó)
   Ví dụ: "Rim 20/11" rồi bên dưới có: "95 92", "96 91", "97 97"...
2. Mỗi hàng có tên + số liền nhau: "An 95 92", "Bình 96 91"...

Trả về JSON (chỉ JSON, không có gì thêm):
{
  "date": "DD/MM hoặc DD/MM/YYYY (để trống nếu không có)",
  "rows": [
    { "name": "tên người (để trống nếu cùng người dòng trên)", "numbers": [số1, số2, ...] }
  ]
}

Với dạng 1, mỗi hàng số là một row riêng, và name của tất cả các row đó là tên ở đầu phiếu.
Với số bị viết tắt hoặc khó đọc, hãy đoán hợp lý nhất.
Chỉ trả về JSON.`;

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1024 },
      }),
    }
  );

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Gemini ${resp.status}: ${err.slice(0, 200)}`);
  }

  const data = await resp.json();
  const text: string = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("Gemini returned no JSON");

  const parsed = JSON.parse(jsonMatch[0]);
  return geminiToScanState(parsed);
}

async function scanWithDeepSeek(file: File): Promise<ScanState> {
  const apiKey = (import.meta.env.VITE_DEEPSEEK_API_KEY as string) || "";
  if (!apiKey) throw new Error("No DeepSeek API key");

  const { base64, mimeType } = await compressImageForGemini(file);

  const prompt = `Đây là ảnh phiếu ghi công thu hoạch viết tay. Hãy đọc và trích xuất thông tin.

Phiếu thường có 2 dạng:
1. Một tên ở đầu, sau đó nhiều hàng số (mỗi hàng là một lần cân riêng cho người đó)
   Ví dụ: "Rim 20/11" rồi bên dưới có: "95 92", "96 91", "97 97"...
2. Mỗi hàng có tên + số liền nhau: "An 95 92", "Bình 96 91"...

Trả về JSON (chỉ JSON, không có gì thêm):
{
  "date": "DD/MM hoặc DD/MM/YYYY (để trống nếu không có)",
  "rows": [
    { "name": "tên người (để trống nếu cùng người dòng trên)", "numbers": [số1, số2, ...] }
  ]
}

Với dạng 1, mỗi hàng số là một row riêng, và name của tất cả các row đó là tên ở đầu phiếu.
Với số bị viết tắt hoặc khó đọc, hãy đoán hợp lý nhất.
Chỉ trả về JSON.`;

  const resp = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "deepseek-vl2",
      messages: [{
        role: "user",
        content: [
          { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
          { type: "text", text: prompt },
        ],
      }],
      max_tokens: 1024,
      temperature: 0.1,
    }),
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`DeepSeek ${resp.status}: ${err.slice(0, 300)}`);
  }

  const data = await resp.json();
  const text: string = data.choices?.[0]?.message?.content ?? "";
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("DeepSeek returned no JSON");

  const parsed = JSON.parse(jsonMatch[0]);
  return geminiToScanState(parsed);
}

function geminiToScanState(data: any): ScanState {
  const existingWorkers = getWorkers();
  const detectedDate = data.date ? extractDateFromText(String(data.date)) : null;
  const rawRows: { name: string; numbers: number[] }[] = data.rows ?? [];

  let maxCols = DEFAULT_COLS;
  let lastSeenName = "";

  const rows: ScanRow[] = rawRows.map((r) => {
    const name = String(r.name ?? "").trim() || lastSeenName;
    if (name) lastSeenName = name;
    const kgs = (r.numbers ?? []).map(String);
    if (kgs.length > maxCols) maxCols = kgs.length;
    const matched = name ? matchWorker(name, existingWorkers) : null;
    return {
      id: Math.random().toString(36).slice(2),
      rawName: name,
      workerId: matched?.id ?? null,
      kgs,
      isNewWorker: !!name && !matched,
    };
  });

  const finalCols = Math.max(maxCols, DEFAULT_COLS);
  const normalizedRows = rows.map((r) => ({
    ...r,
    kgs: Array.from({ length: finalCols }, (_, i) => r.kgs[i] ?? ""),
  }));

  return {
    date: detectedDate ?? format(new Date(), "yyyy-MM-dd"),
    rows: normalizedRows.length > 0 ? normalizedRows : [{
      id: Math.random().toString(36).slice(2),
      rawName: "",
      workerId: null,
      kgs: Array.from({ length: DEFAULT_COLS }, () => ""),
      isNewWorker: false,
    }],
    numCols: finalCols,
  };
}

function parseNumbers(text: string): number[] {
  const matches = text.match(/\d+([.,]\d+)?/g) || [];
  return matches
    .map(s => parseFloat(s.replace(",", ".")))
    .filter(n => !isNaN(n) && n >= 0 && n <= 9999);
}

function isNumberOnlyLine(text: string): boolean {
  return /^[\d\s.,]+$/.test(text.trim()) && parseNumbers(text).length >= 1;
}

function extractNameFromLine(text: string): string {
  return text
    .replace(/\d+([.,]\d+)?/g, "")
    .replace(/[|:;\-_\/\\!@#$%^&*()]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .substring(0, 40);
}

function matchWorker(name: string, workers: { id: number; name: string }[]): { id: number; name: string } | null {
  if (!name.trim()) return null;
  const normName = normVietnamese(name);
  return workers.find(w => {
    const wn = normVietnamese(w.name);
    return wn === normName || wn.includes(normName) || normName.includes(wn);
  }) ?? null;
}

function parseOCR(text: string, existingWorkers: { id: number; name: string }[]): ScanState {
  const detectedDate = extractDateFromText(text);

  const lines = text
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean)
    .filter(l => l.length >= 2);

  const rows: ScanRow[] = [];
  let maxCols = DEFAULT_COLS;
  let contextName = "";

  for (const line of lines) {
    const nums = parseNumbers(line);

    if (isNumberOnlyLine(line)) {
      // Filter out lines that look like just a date (e.g. "20 11" or "25 5")
      if (looksLikeDateNums(nums) && nums.length <= 2) {
        continue;
      }
      const kgs = nums.slice(0, 7).map(String);
      if (kgs.length > maxCols) maxCols = kgs.length;
      const matched = contextName ? matchWorker(contextName, existingWorkers) : null;
      rows.push({
        id: Math.random().toString(36).slice(2),
        rawName: contextName,
        workerId: matched?.id ?? null,
        kgs,
        isNewWorker: !!contextName && !matched,
      });
    } else {
      const name = extractNameFromLine(line);
      const looksLikeName = name.length >= 2 && /[a-zA-ZÀ-ỹ]/.test(name);

      if (looksLikeName && nums.length === 0) {
        contextName = name;
      } else if (looksLikeName && nums.length >= 1) {
        // If the numbers look like a date (e.g. "Rim 20/11"), treat as name+date header
        // Don't create a data row for this line
        if (looksLikeDateNums(nums)) {
          contextName = name;
        } else {
          // Numbers are actual kg values (e.g. "Nam 95 92")
          const kgs = nums.slice(0, 7).map(String);
          if (kgs.length > maxCols) maxCols = kgs.length;
          const matched = matchWorker(name, existingWorkers);
          rows.push({
            id: Math.random().toString(36).slice(2),
            rawName: name,
            workerId: matched?.id ?? null,
            kgs,
            isNewWorker: !matched,
          });
          contextName = name;
        }
      }
    }
  }

  const finalCols = Math.max(maxCols, DEFAULT_COLS);
  const normalizedRows = rows.map(r => ({
    ...r,
    kgs: Array.from({ length: finalCols }, (_, i) => r.kgs[i] ?? ""),
  }));

  return {
    date: detectedDate ?? format(new Date(), "yyyy-MM-dd"),
    rows: normalizedRows.length > 0 ? normalizedRows : [{
      id: Math.random().toString(36).slice(2),
      rawName: "",
      workerId: null,
      kgs: Array.from({ length: DEFAULT_COLS }, () => ""),
      isNewWorker: false,
    }],
    numCols: finalCols,
  };
}

async function pingInternet(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 4000);
    await fetch("https://www.google.com/generate_204", {
      method: "HEAD",
      mode: "no-cors",
      cache: "no-store",
      signal: ctrl.signal,
    });
    clearTimeout(tid);
    return true;
  } catch {
    return false;
  }
}

function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isChecking, setIsChecking] = useState(true);

  const check = useCallback(async () => {
    setIsChecking(true);
    const ok = await pingInternet();
    setIsOnline(ok);
    setIsChecking(false);
  }, []);

  useEffect(() => {
    check();
    const onOnline = () => check();
    const onOffline = () => { setIsOnline(false); setIsChecking(false); };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [check]);

  return { isOnline, isChecking, recheck: check };
}

export default function ScanPage() {
  const [, navigate] = useLocation();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const { jobType, gardenOwnerId } = useAppState();
  const { data: workersRaw } = useGetWorkers();
  const workers = (workersRaw as any[]) ?? [];
  const { mutateAsync: createRecord } = useCreateRecord();

  const [step, setStep] = useState<"capture" | "processing" | "review" | "done">("capture");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [scan, setScan] = useState<ScanState>({
    date: format(new Date(), "yyyy-MM-dd"),
    rows: [{ id: "r1", rawName: "", workerId: null, kgs: Array.from({ length: DEFAULT_COLS }, () => ""), isNewWorker: false }],
    numCols: DEFAULT_COLS,
  });
  const [saving, setSaving] = useState(false);
  const [showNewWorkerDialog, setShowNewWorkerDialog] = useState(false);
  const [showMethodDialog, setShowMethodDialog] = useState(false);
  const [pendingCaptureMode, setPendingCaptureMode] = useState<"camera" | "gallery" | null>(null);
  const [scanMethod, setScanMethod] = useState<"gemini" | "deepseek">("gemini");
  const scanMethodRef = useRef<"gemini" | "deepseek">("gemini");
  const fileRef = useRef<HTMLInputElement>(null);

  const { isOnline, isChecking, recheck } = useOnlineStatus();

  const isCustomJob = jobType !== null && jobType !== "lam_cong" && jobType !== "hai_ca_phe" && jobType !== "hai_tieu";
  const calcType = (() => {
    if (!isCustomJob || !jobType) return null;
    try {
      const list: { key: string; calcType?: string }[] = JSON.parse(localStorage.getItem("pephan_custom_hai_khoans") || "[]");
      return list.find(j => j.key === jobType)?.calcType ?? null;
    } catch { return null; }
  })();

  const newWorkerRows = scan.rows.filter(r => r.isNewWorker && r.rawName.trim());

  const openFilePicker = useCallback((mode: "camera" | "gallery") => {
    if (!fileRef.current) return;
    if (mode === "camera") {
      fileRef.current.setAttribute("capture", "environment");
    } else {
      fileRef.current.removeAttribute("capture");
    }
    fileRef.current.click();
  }, []);

  const handlePickRequest = useCallback((mode: "camera" | "gallery") => {
    setPendingCaptureMode(mode);
    setShowMethodDialog(true);
  }, []);

  const handleMethodChosen = useCallback((method: "gemini" | "deepseek") => {
    scanMethodRef.current = method;
    setScanMethod(method);
    setShowMethodDialog(false);
    if (pendingCaptureMode) openFilePicker(pendingCaptureMode);
  }, [pendingCaptureMode, openFilePicker]);

  const handleImagePicked = useCallback(async (file: File, method?: "gemini" | "deepseek") => {
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setStep("processing");
    setProgress(0);
    setOcrError(null);

    const useMethod = method ?? scanMethodRef.current;

    if (useMethod === "gemini") {
      try {
        setProgress(10);
        // Animate progress while waiting for API
        const timer = setInterval(() => setProgress(p => Math.min(p + 3, 88)), 300);
        let parsed: ScanState;
        try {
          parsed = await scanWithGemini(file);
        } finally {
          clearInterval(timer);
        }
        setProgress(100);
        setScan(parsed);
        setStep("review");
        return;
      } catch (geminiErr) {
        console.warn("[Scan] Gemini failed:", geminiErr);
        setOcrError(`Gemini gặp lỗi: ${String(geminiErr).slice(0, 120)}`);
        setProgress(0);
        setStep("review");
        return;
      }
    }

    // DeepSeek Vision
    try {
      setProgress(10);
      const timer = setInterval(() => setProgress(p => Math.min(p + 3, 88)), 300);
      let parsed: ScanState;
      try {
        parsed = await scanWithDeepSeek(file);
      } finally {
        clearInterval(timer);
      }
      setProgress(100);
      setScan(parsed);
      setStep("review");
    } catch (dsErr) {
      console.warn("[Scan] DeepSeek failed:", dsErr);
      setOcrError(`DeepSeek gặp lỗi: ${String(dsErr).slice(0, 120)}`);
      setScan({
        date: format(new Date(), "yyyy-MM-dd"),
        rows: [{ id: "r1", rawName: "", workerId: null, kgs: Array.from({ length: DEFAULT_COLS }, () => ""), isNewWorker: false }],
        numCols: DEFAULT_COLS,
      });
      setStep("review");
    }
  }, []);

  const addRow = () => {
    setScan(s => ({
      ...s,
      rows: [...s.rows, {
        id: Math.random().toString(36).slice(2),
        rawName: "",
        workerId: null,
        kgs: Array.from({ length: s.numCols }, () => ""),
        isNewWorker: false,
      }],
    }));
  };

  const removeRow = (id: string) => {
    setScan(s => ({ ...s, rows: s.rows.filter(r => r.id !== id) }));
  };

  const updateKg = (id: string, colIdx: number, value: string) => {
    setScan(s => ({
      ...s,
      rows: s.rows.map(r => {
        if (r.id !== id) return r;
        const kgs = [...r.kgs];
        kgs[colIdx] = value;
        return { ...r, kgs };
      }),
    }));
  };

  const updateWorker = (id: string, workerId: number | null, rawName?: string) => {
    setScan(s => ({
      ...s,
      rows: s.rows.map(r => {
        if (r.id !== id) return r;
        return { ...r, workerId, rawName: rawName ?? r.rawName, isNewWorker: false };
      }),
    }));
  };

  const confirmNewWorker = (rowId: string, name: string) => {
    const w = createDbWorker(name.trim());
    updateWorker(rowId, w.id, name.trim());
  };

  const dismissNewWorker = (rowId: string) => {
    setScan(s => ({
      ...s,
      rows: s.rows.map(r => r.id !== rowId ? r : { ...r, isNewWorker: false }),
    }));
  };

  const addColumn = () => {
    if (scan.numCols >= 7) return;
    setScan(s => ({
      ...s,
      numCols: s.numCols + 1,
      rows: s.rows.map(r => ({ ...r, kgs: [...r.kgs, ""] })),
    }));
  };

  const removeColumn = () => {
    if (scan.numCols <= 1) return;
    setScan(s => ({
      ...s,
      numCols: s.numCols - 1,
      rows: s.rows.map(r => ({ ...r, kgs: r.kgs.slice(0, s.numCols - 1) })),
    }));
  };

  const handleSaveAttempt = () => {
    if (newWorkerRows.length > 0) {
      setShowNewWorkerDialog(true);
    } else {
      doSave();
    }
  };

  const doSave = async () => {
    setShowNewWorkerDialog(false);
    if (!gardenOwnerId) {
      toast.error("Chưa chọn chủ vườn. Vào trang chủ để chọn.");
      return;
    }
    const validRows = scan.rows.filter(r => r.workerId !== null || r.rawName.trim().length > 0);
    if (validRows.length === 0) {
      toast.error("Chưa có dữ liệu để lưu.");
      return;
    }
    setSaving(true);
    let savedCount = 0;
    try {
      for (const row of validRows) {
        let wid = row.workerId;
        if (!wid && row.rawName.trim()) {
          const w = createDbWorker(row.rawName.trim());
          wid = w.id;
        }
        if (!wid) continue;
        const kgValues = row.kgs.map(k => parseFloat(k) || 0);
        const columns = kgValues.map(v => [v]);
        await createRecord({
          data: {
            workerId: wid,
            gardenOwnerId,
            date: scan.date,
            columns,
            jobType: jobType ?? undefined,
            calcType: calcType ?? undefined,
          },
        });
        savedCount++;
      }
      toast.success(`Đã lưu ${savedCount} dòng thành công!`);
      setStep("done");
      setTimeout(() => navigate("/"), 1200);
    } catch {
      toast.error("Lỗi khi lưu dữ liệu.");
    } finally {
      setSaving(false);
    }
  };

  const bg = CN.canvas;
  const card = CN.surface;
  const well = CN.well;
  const fg = CN.ink;
  const body = CN.text;
  const muted = CN.secondary;
  const subtle = CN.tertiary;

  return (
    <div style={{ minHeight: "100vh", background: bg, color: fg, padding: "0 0 112px", fontFamily: CN.fontBody }}>
      {/* Header */}
      <div style={{
        display: "flex", alignItems: "center", gap: 12,
        padding: "16px 20px 14px",
        background: CN.canvas,
      }}>
        <button
          onClick={() => step === "review" ? setStep("capture") : navigate("/")}
          style={{
            width: 40, height: 40, borderRadius: "50%", border: "none",
            background: card, color: fg, cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
          }}
          aria-label="Quay lại"
        >
          <ChevronLeft size={20} strokeWidth={2.2} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: fg, fontFamily: CN.fontRounded, letterSpacing: "-0.02em", lineHeight: 1.15 }}>
            Quét phiếu
          </h2>
          <p style={{ margin: "2px 0 0", fontSize: 12, fontWeight: 600, color: muted }}>
            {step === "capture" && "Chụp hoặc chọn ảnh phiếu cân"}
            {step === "processing" && "Đang nhận dạng..."}
            {step === "review" && "Kiểm tra và chỉnh sửa"}
            {step === "done" && "Đã lưu thành công"}
          </p>
        </div>
        {step === "review" && (
          <button
            onClick={() => { setStep("capture"); setImageUrl(null); }}
            style={{
              background: card, border: "none", borderRadius: 999, padding: "8px 14px",
              color: fg, cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
              fontFamily: CN.fontRounded, fontSize: 13, fontWeight: 800,
            }}
          >
            <RefreshCw size={14} strokeWidth={2.2} />
            <span>Quét lại</span>
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        {/* ── Capture step ── */}
        {step === "capture" && (
          <motion.div key="capture" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} style={{ padding: "4px 20px 20px" }}>
            <div style={{
              background: card, borderRadius: 30,
              padding: "36px 24px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 20,
              marginBottom: 14,
            }}>
              <div style={{
                width: 76, height: 76, borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center",
                background: CN.accentSoft,
              }}>
                <ScanLine size={34} color={CN.accent} strokeWidth={2.2} />
              </div>
              <div style={{ textAlign: "center" }}>
                <p style={{ margin: 0, fontSize: 20, fontWeight: 900, color: fg, fontFamily: CN.fontRounded, letterSpacing: "-0.015em" }}>Quét phiếu cân</p>
                <p style={{ margin: "6px 0 0", fontSize: 13, color: muted, lineHeight: 1.45 }}>Chụp ảnh phiếu cân hoặc chọn từ thư viện</p>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
                <button
                  onClick={() => handlePickRequest("camera")}
                  style={{
                    background: CN.ink, border: "none", borderRadius: 999,
                    padding: "15px 20px", color: CN.inkInverse, fontSize: 15, fontWeight: 800,
                    fontFamily: CN.fontRounded, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  }}
                >
                  <ScanLine size={18} strokeWidth={2.2} />
                  Chụp ảnh
                </button>
                <button
                  onClick={() => handlePickRequest("gallery")}
                  style={{
                    background: well, border: "none", borderRadius: 999,
                    padding: "14px 20px", color: fg, fontSize: 15, fontWeight: 800,
                    fontFamily: CN.fontRounded, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  }}
                >
                  Chọn từ thư viện
                </button>
              </div>
            </div>

            {/* Network status badge */}
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              background: card, borderRadius: 22, padding: "12px 16px", marginBottom: 14,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 9, height: 9, borderRadius: "50%", flexShrink: 0,
                  background: isChecking ? muted : isOnline ? "#16A34A" : CN.accent,
                }} />
                <span style={{ fontSize: 13, fontWeight: 700, color: body }}>
                  {isChecking ? "Đang kiểm tra mạng..." : isOnline ? "Có mạng — Gemini & DeepSeek khả dụng" : "Không có mạng — không thể quét AI"}
                </span>
              </div>
              {!isChecking && (
                <button
                  onClick={recheck}
                  style={{
                    background: well, border: "none", borderRadius: "50%", width: 30, height: 30,
                    cursor: "pointer", color: fg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                  }}
                  aria-label="Kiểm tra lại mạng"
                >
                  <RefreshCw size={13} strokeWidth={2.2} />
                </button>
              )}
            </div>

            <div style={{ background: card, borderRadius: 26, padding: "18px 20px" }}>
              <p style={{ margin: "0 0 12px", fontSize: 11, fontWeight: 800, color: subtle, textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: CN.fontRounded }}>
                Hướng dẫn
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {[
                  "Đặt phiếu cân trên nền phẳng, đủ sáng",
                  "Chụp thẳng, tránh bóng che khuất chữ số",
                  "Phiếu cần có: ngày (DD/MM), tên và số kg",
                ].map((tip, i) => (
                  <div key={i} style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <span style={{
                      width: 24, height: 24, borderRadius: "50%", background: well, color: fg,
                      fontWeight: 900, fontSize: 12, fontFamily: CN.fontRounded, fontVariantNumeric: "tabular-nums",
                      display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                    }}>
                      {i + 1}
                    </span>
                    <span style={{ fontSize: 13, color: body, lineHeight: 1.4 }}>{tip}</span>
                  </div>
                ))}
              </div>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={e => { const f = e.target.files?.[0]; if (f) handleImagePicked(f); e.target.value = ""; }}
            />

            {/* Method selection dialog */}
            {showMethodDialog && (
              <div
                style={{
                  position: "fixed", inset: 0, zIndex: 999,
                  background: "rgba(21,23,28,0.45)",
                  display: "flex", alignItems: "flex-end", justifyContent: "center",
                }}
                onClick={() => setShowMethodDialog(false)}
              >
                <div
                  onClick={e => e.stopPropagation()}
                  style={{
                    background: card,
                    borderRadius: "30px 30px 0 0",
                    padding: "16px 20px calc(28px + env(safe-area-inset-bottom, 0px))",
                    width: "100%", maxWidth: 480,
                    boxShadow: CN.dockShadow,
                  }}
                >
                  <div style={{ width: 40, height: 4, borderRadius: 999, background: well, margin: "0 auto 18px" }} />
                  <p style={{ margin: "0 0 4px", fontSize: 19, fontWeight: 900, color: fg, textAlign: "center", fontFamily: CN.fontRounded }}>
                    Chọn phương thức nhận dạng
                  </p>
                  <p style={{ margin: "0 0 18px", fontSize: 13, color: muted, textAlign: "center" }}>
                    {pendingCaptureMode === "camera" ? "Chụp ảnh" : "Chọn ảnh"} bằng AI nào?
                  </p>

                  {/* Gemini option */}
                  <button
                    onClick={() => isOnline && !isChecking && handleMethodChosen("gemini")}
                    disabled={!isOnline || isChecking}
                    style={{
                      width: "100%", marginBottom: 10,
                      background: (!isOnline || isChecking) ? well : CN.ink,
                      border: "none", borderRadius: 22,
                      padding: "14px 16px",
                      cursor: (!isOnline || isChecking) ? "not-allowed" : "pointer",
                      display: "flex", alignItems: "center", gap: 14,
                      opacity: (!isOnline || isChecking) ? 0.55 : 1,
                    }}
                  >
                    <div style={{
                      width: 44, height: 44, borderRadius: 14, flexShrink: 0,
                      background: (!isOnline || isChecking) ? card : "rgba(255,255,255,0.14)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 20,
                    }}>✨</div>
                    <div style={{ textAlign: "left", flex: 1 }}>
                      <p style={{ margin: 0, fontSize: 15, fontWeight: 800, fontFamily: CN.fontRounded, color: (!isOnline || isChecking) ? muted : CN.inkInverse }}>Gemini AI</p>
                      <p style={{ margin: "2px 0 0", fontSize: 12, color: (!isOnline || isChecking) ? muted : "rgba(255,255,255,0.72)" }}>
                        {isChecking ? "Đang kiểm tra mạng..." : isOnline ? "Chính xác cao · Cần có mạng" : "Không khả dụng — mất mạng"}
                      </p>
                    </div>
                    {isOnline && !isChecking && (
                      <div style={{
                        fontSize: 11, fontWeight: 800, fontFamily: CN.fontRounded,
                        color: "#FFFFFF", background: CN.accent,
                        padding: "4px 10px", borderRadius: 999,
                      }}>
                        Đề xuất
                      </div>
                    )}
                  </button>

                  {/* DeepSeek option */}
                  <button
                    onClick={() => isOnline && !isChecking && handleMethodChosen("deepseek")}
                    disabled={!isOnline || isChecking}
                    style={{
                      width: "100%", marginBottom: 6,
                      background: well,
                      border: "none",
                      borderRadius: 22,
                      padding: "14px 16px",
                      cursor: (!isOnline || isChecking) ? "not-allowed" : "pointer",
                      display: "flex", alignItems: "center", gap: 14,
                      opacity: (!isOnline || isChecking) ? 0.55 : 1,
                    }}
                  >
                    <div style={{
                      width: 44, height: 44, borderRadius: 14, flexShrink: 0,
                      background: card,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 20,
                    }}>🔮</div>
                    <div style={{ textAlign: "left" }}>
                      <p style={{ margin: 0, fontSize: 15, fontWeight: 800, fontFamily: CN.fontRounded, color: fg }}>DeepSeek</p>
                      <p style={{ margin: "2px 0 0", fontSize: 12, color: muted }}>
                        {isChecking ? "Đang kiểm tra mạng..." : isOnline ? "AI thay thế · Cần có mạng" : "Không khả dụng — mất mạng"}
                      </p>
                    </div>
                  </button>

                  <button
                    onClick={() => setShowMethodDialog(false)}
                    style={{
                      width: "100%", marginTop: 8,
                      background: "transparent", border: "none",
                      padding: "12px", cursor: "pointer",
                      fontSize: 14, color: muted, fontWeight: 700, fontFamily: CN.fontRounded,
                    }}
                  >
                    Huỷ
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* ── Processing step ── */}
        {step === "processing" && (
          <motion.div key="processing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ padding: "20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 20, marginTop: 28 }}>
            <div style={{ width: "100%", background: card, borderRadius: 30, padding: "28px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
              {imageUrl && (
                <div style={{ width: "100%", maxHeight: 200, borderRadius: 20, overflow: "hidden", background: well }}>
                  <img src={imageUrl} alt="scan" style={{ width: "100%", objectFit: "cover", display: "block" }} />
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                <Loader2 size={36} color={CN.accent} style={{ animation: "spin 1s linear infinite" }} />
                <p style={{ margin: 0, fontSize: 17, fontWeight: 900, color: fg, fontFamily: CN.fontRounded, textAlign: "center" }}>
                  {scanMethod === "gemini" ? "Đang nhận dạng bằng Gemini AI..." : "Đang nhận dạng bằng DeepSeek..."}
                </p>
                <p style={{ margin: 0, fontSize: 13, color: muted, fontVariantNumeric: "tabular-nums" }}>
                  {progress < 30 ? "Đang nén & gửi ảnh lên AI..." :
                   progress < 90 ? "AI đang đọc phiếu..." :
                   `Vui lòng chờ (${progress}%)`}
                </p>
                <div style={{ width: 220, height: 8, background: well, borderRadius: 999, overflow: "hidden", marginTop: 4 }}>
                  <div style={{ width: `${progress}%`, height: "100%", background: CN.accent, borderRadius: 999, transition: "width 0.3s" }} />
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Review step ── */}
        {step === "review" && (
          <motion.div key="review" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ padding: "8px 16px 24px" }}>
            {ocrError && (
              <div style={{ background: CN.accentSoft, borderRadius: 20, padding: "12px 14px", marginBottom: 12, display: "flex", gap: 10, alignItems: "flex-start" }}>
                <AlertCircle size={17} color={CN.accent} style={{ marginTop: 1, flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: fg, lineHeight: 1.4 }}>{ocrError}</span>
              </div>
            )}

            {/* New worker banner */}
            {newWorkerRows.length > 0 && (
              <div style={{ background: card, borderRadius: 24, padding: "14px 16px", marginBottom: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <UserPlus size={16} color={CN.accent} strokeWidth={2.2} />
                  <span style={{ fontSize: 13, fontWeight: 800, color: fg, fontFamily: CN.fontRounded }}>
                    Phát hiện {newWorkerRows.length} người chưa có trong app
                  </span>
                </div>
                {newWorkerRows.map(r => (
                  <div key={r.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: well, borderRadius: 16, padding: "8px 10px 8px 12px", marginBottom: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: fg }}>"{r.rawName}"</span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        onClick={() => confirmNewWorker(r.id, r.rawName)}
                        style={{ background: CN.ink, border: "none", borderRadius: 999, padding: "6px 12px", color: CN.inkInverse, fontSize: 12, fontWeight: 800, fontFamily: CN.fontRounded, cursor: "pointer" }}
                      >
                        Thêm vào app
                      </button>
                      <button
                        onClick={() => dismissNewWorker(r.id)}
                        style={{ background: card, border: "none", borderRadius: 999, padding: "6px 10px", color: muted, fontSize: 12, fontWeight: 700, fontFamily: CN.fontRounded, cursor: "pointer" }}
                      >
                        Bỏ qua
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {imageUrl && (
              <div style={{ width: "100%", maxHeight: 120, borderRadius: 22, overflow: "hidden", background: well, marginBottom: 12 }}>
                <img src={imageUrl} alt="scan" style={{ width: "100%", objectFit: "cover", display: "block" }} />
              </div>
            )}

            {/* Date */}
            <div style={{ background: card, borderRadius: 22, padding: "12px 16px", marginBottom: 12, display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: muted, minWidth: 36, fontFamily: CN.fontRounded }}>Ngày</span>
              <input
                type="date"
                value={scan.date}
                onChange={e => setScan(s => ({ ...s, date: e.target.value }))}
                style={{ flex: 1, background: "transparent", border: "none", outline: "none", fontSize: 15, fontWeight: 800, fontFamily: CN.fontRounded, fontVariantNumeric: "tabular-nums", color: fg, cursor: "pointer" }}
              />
            </div>

            {/* Column count controls */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, paddingLeft: 4 }}>
              <span style={{ fontSize: 12, color: muted, fontWeight: 800, fontFamily: CN.fontRounded, fontVariantNumeric: "tabular-nums" }}>Số cột kg: {scan.numCols}</span>
              <button onClick={removeColumn} disabled={scan.numCols <= 1} style={{ background: card, border: "none", borderRadius: "50%", width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", opacity: scan.numCols <= 1 ? 0.4 : 1 }}>
                <span style={{ color: fg, fontSize: 16, lineHeight: 1, fontWeight: 800 }}>−</span>
              </button>
              <button onClick={addColumn} disabled={scan.numCols >= 7} style={{ background: card, border: "none", borderRadius: "50%", width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", opacity: scan.numCols >= 7 ? 0.4 : 1 }}>
                <Plus size={14} color={fg} strokeWidth={2.4} />
              </button>
            </div>

            {/* Table inside clean surface card */}
            <div style={{ background: card, borderRadius: 26, padding: "14px 12px", overflowX: "auto", marginBottom: 12 }}>
              <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0 6px" }}>
                <thead>
                  <tr>
                    <th style={{ fontSize: 11, color: subtle, fontWeight: 800, fontFamily: CN.fontRounded, textAlign: "left", paddingBottom: 4, paddingLeft: 4, minWidth: 96 }}>Tên</th>
                    {Array.from({ length: scan.numCols }, (_, i) => (
                      <th key={i} style={{ fontSize: 11, color: subtle, fontWeight: 800, fontFamily: CN.fontRounded, textAlign: "center", paddingBottom: 4, minWidth: 54 }}>Kg {i + 1}</th>
                    ))}
                    <th style={{ fontSize: 11, color: subtle, fontWeight: 800, fontFamily: CN.fontRounded, textAlign: "center", paddingBottom: 4, minWidth: 50 }}>Tổng</th>
                    <th style={{ width: 28 }} />
                  </tr>
                </thead>
                <tbody>
                  {scan.rows.map((row) => {
                    const total = row.kgs.reduce((s, k) => s + (parseFloat(k) || 0), 0);
                    const selectedWorker = workers.find((w: any) => w.id === row.workerId);
                    return (
                      <tr key={row.id}>
                        <td style={{ paddingRight: 6, minWidth: 96 }}>
                          <select
                            value={row.workerId ?? ""}
                            onChange={e => {
                              if (e.target.value === "") updateWorker(row.id, null);
                              else updateWorker(row.id, Number(e.target.value));
                            }}
                            style={{
                              width: "100%",
                              background: row.isNewWorker ? CN.accentSoft : well,
                              border: "none",
                              borderRadius: 12, padding: "8px 6px", fontSize: 12, color: fg,
                              fontWeight: 700, cursor: "pointer", outline: "none",
                            }}
                          >
                            <option value="">{row.rawName || "— Chọn người —"}</option>
                            {workers.map((w: any) => (
                              <option key={w.id} value={w.id}>{w.name}</option>
                            ))}
                          </select>
                          {!selectedWorker && row.rawName && (
                            <div style={{ fontSize: 10, color: CN.accent, fontWeight: 700, marginTop: 3, paddingLeft: 4 }}>
                              {row.isNewWorker ? "Người mới" : row.rawName}
                            </div>
                          )}
                        </td>

                        {Array.from({ length: scan.numCols }, (_, i) => (
                          <td key={i} style={{ paddingRight: 6 }}>
                            <input
                              type="number"
                              inputMode="decimal"
                              value={row.kgs[i] ?? ""}
                              onChange={e => updateKg(row.id, i, e.target.value)}
                              placeholder="0"
                              style={{
                                width: "100%", minWidth: 48, background: well, border: "none",
                                borderRadius: 12, padding: "8px 4px", fontSize: 13, color: fg,
                                fontWeight: 800, fontFamily: CN.fontRounded, fontVariantNumeric: "tabular-nums",
                                textAlign: "center", outline: "none", boxSizing: "border-box",
                              }}
                            />
                          </td>
                        ))}

                        <td style={{ paddingRight: 4 }}>
                          <div style={{
                            minWidth: 48, background: CN.ink,
                            borderRadius: 12, padding: "8px 6px",
                            fontSize: 13, fontWeight: 900, fontFamily: CN.fontRounded, fontVariantNumeric: "tabular-nums",
                            color: CN.inkInverse, textAlign: "center",
                          }}>
                            {total > 0 ? total.toLocaleString("vi-VN", { maximumFractionDigits: 1 }) : "—"}
                          </div>
                        </td>

                        <td>
                          <button
                            onClick={() => removeRow(row.id)}
                            disabled={scan.rows.length <= 1}
                            style={{ background: "none", border: "none", cursor: "pointer", padding: 4, opacity: scan.rows.length <= 1 ? 0.3 : 1 }}
                            aria-label="Xóa dòng"
                          >
                            <Trash2 size={15} color={CN.accent} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <button
              onClick={addRow}
              style={{
                width: "100%", background: well, border: "none", borderRadius: 999,
                padding: "12px", fontSize: 13, color: fg, fontWeight: 800, fontFamily: CN.fontRounded,
                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 14,
              }}
            >
              <Plus size={15} strokeWidth={2.4} />
              Thêm dòng
            </button>

            <div style={{ background: CN.cardInkBg, borderRadius: 24, padding: "16px 20px", marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: CN.cardInkMuted, fontFamily: CN.fontRounded }}>Tổng tất cả</span>
              <span style={{ fontSize: 24, fontWeight: 900, color: CN.cardInkFg, fontFamily: CN.fontRounded, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
                {scan.rows.reduce((s, r) => s + r.kgs.reduce((rs, k) => rs + (parseFloat(k) || 0), 0), 0).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} kg
              </span>
            </div>

            <button
              onClick={handleSaveAttempt}
              disabled={saving}
              style={{
                width: "100%", background: CN.accent,
                border: "none", borderRadius: 999, padding: "16px", color: "#FFFFFF",
                fontSize: 16, fontWeight: 800, fontFamily: CN.fontRounded,
                cursor: saving ? "not-allowed" : "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                opacity: saving ? 0.7 : 1,
              }}
            >
              {saving ? <Loader2 size={18} style={{ animation: "spin 1s linear infinite" }} /> : <CheckCircle size={18} strokeWidth={2.2} />}
              {saving ? "Đang lưu..." : `Lưu ${scan.rows.filter(r => r.workerId !== null || r.rawName.trim()).length} dòng`}
            </button>
          </motion.div>
        )}

        {step === "done" && (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            style={{ padding: "40px 20px", marginTop: 40 }}>
            <div style={{ background: card, borderRadius: 30, padding: "40px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
              <div style={{ width: 68, height: 68, borderRadius: "50%", background: CN.ink, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <CheckCircle size={32} color={CN.inkInverse} strokeWidth={2.2} />
              </div>
              <p style={{ margin: 0, fontSize: 20, fontWeight: 900, color: fg, fontFamily: CN.fontRounded }}>Đã lưu thành công!</p>
              <p style={{ margin: 0, fontSize: 13, color: muted }}>Đang chuyển về trang chủ...</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New worker confirmation dialog */}
      <AnimatePresence>
        {showNewWorkerDialog && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowNewWorkerDialog(false)}
              style={{ position: "fixed", inset: 0, background: "rgba(21,23,28,0.45)", zIndex: 200 }}
            />
            <motion.div
              initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}
              style={{
                position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)",
                width: "100%", maxWidth: 480, background: card,
                borderRadius: "30px 30px 0 0",
                padding: "16px 20px calc(28px + env(safe-area-inset-bottom, 0px))", zIndex: 201,
                boxShadow: CN.dockShadow,
              }}
            >
              <div style={{ width: 40, height: 4, borderRadius: 999, background: well, margin: "0 auto 18px" }} />
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: "50%", background: CN.accentSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <UserPlus size={18} color={CN.accent} strokeWidth={2.2} />
                </div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: fg, fontFamily: CN.fontRounded }}>
                  Phát hiện người làm mới
                </h3>
              </div>
              <p style={{ margin: "0 0 14px", fontSize: 13, color: muted, lineHeight: 1.5 }}>
                Những người dưới đây chưa có trong danh sách. Bạn muốn thêm vào app không?
              </p>
              {newWorkerRows.map(r => (
                <div key={r.id} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  background: well,
                  borderRadius: 16, padding: "10px 12px 10px 14px", marginBottom: 8,
                }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: fg, fontFamily: CN.fontRounded }}>"{r.rawName}"</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      onClick={() => confirmNewWorker(r.id, r.rawName)}
                      style={{ background: CN.ink, border: "none", borderRadius: 999, padding: "6px 12px", color: CN.inkInverse, fontSize: 12, fontWeight: 800, fontFamily: CN.fontRounded, cursor: "pointer" }}
                    >
                      Thêm
                    </button>
                    <button
                      onClick={() => dismissNewWorker(r.id)}
                      style={{ background: card, border: "none", borderRadius: 999, padding: "6px 10px", color: muted, fontSize: 12, fontWeight: 700, fontFamily: CN.fontRounded, cursor: "pointer" }}
                    >
                      Bỏ
                    </button>
                  </div>
                </div>
              ))}
              <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                <button
                  onClick={() => {
                    newWorkerRows.forEach(r => confirmNewWorker(r.id, r.rawName));
                    doSave();
                  }}
                  style={{
                    flex: 1, background: CN.ink, border: "none", borderRadius: 999, padding: "14px",
                    color: CN.inkInverse, fontSize: 14, fontWeight: 800, fontFamily: CN.fontRounded, cursor: "pointer",
                  }}
                >
                  Thêm tất cả & Lưu
                </button>
                <button
                  onClick={doSave}
                  style={{
                    flex: 1, background: well, border: "none",
                    borderRadius: 999, padding: "14px", color: fg, fontSize: 14, fontWeight: 800, fontFamily: CN.fontRounded, cursor: "pointer",
                  }}
                >
                  Lưu, bỏ qua hết
                </button>
              </div>
              <button
                onClick={() => setShowNewWorkerDialog(false)}
                style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", marginTop: 12, background: "transparent", border: "none", color: muted, fontSize: 13, fontWeight: 700, fontFamily: CN.fontRounded, cursor: "pointer", gap: 4 }}
              >
                <X size={14} /> Huỷ, kiểm tra lại
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
