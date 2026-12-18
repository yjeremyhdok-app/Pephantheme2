import { getWorkers, getGardenOwners, getAllRecords, replaceAllData } from "@/lib/local-db";
import type { LocalWorker, LocalGardenOwner, LocalRecord } from "@/lib/local-db";

const APP_NAME = "PEPHAN";
const VERSION = "1.0";

export type PephanBackup = {
  appName: string;
  version: string;
  exportedAt: string;
  data: {
    workers: LocalWorker[];
    gardenOwners: LocalGardenOwner[];
    records: LocalRecord[];
  };
};

export function exportData(): void {
  const backup: PephanBackup = {
    appName: APP_NAME,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      workers: getWorkers(),
      gardenOwners: getGardenOwners(),
      records: getAllRecords(),
    },
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const date = new Date().toISOString().slice(0, 10);
  a.download = `pephan-backup-${date}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type ImportResult =
  | { ok: true }
  | { ok: false; error: string };

export function importData(file: File): Promise<ImportResult> {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const raw = e.target?.result as string;
        const backup = JSON.parse(raw) as PephanBackup;
        if (backup.appName !== APP_NAME) {
          resolve({ ok: false, error: "File không phải backup của PEPHAN" });
          return;
        }
        if (!backup.version || !backup.data) {
          resolve({ ok: false, error: "File backup không hợp lệ (thiếu version hoặc data)" });
          return;
        }
        const { workers, gardenOwners, records } = backup.data;
        if (!Array.isArray(workers) || !Array.isArray(gardenOwners) || !Array.isArray(records)) {
          resolve({ ok: false, error: "Dữ liệu trong file không đúng định dạng" });
          return;
        }
        const validWorkers = workers.filter(w => w && typeof w.id === "number" && typeof w.name === "string");
        const validGardens = gardenOwners.filter(g => g && typeof g.id === "number" && typeof g.name === "string");
        const validRecords = records.filter(r => r && typeof r.id === "number" && typeof r.workerId === "number" && typeof r.gardenOwnerId === "number" && typeof r.date === "string" && Array.isArray(r.columns));
        replaceAllData({ workers: validWorkers, gardenOwners: validGardens, records: validRecords });
        resolve({ ok: true });
      } catch {
        resolve({ ok: false, error: "Không thể đọc file — file có thể bị hỏng" });
      }
    };
    reader.onerror = () => resolve({ ok: false, error: "Lỗi đọc file" });
    reader.readAsText(file);
  });
}
