import { KEYS, secondaryJobKeys } from "./storage-keys";

function getUid(): string {
  try { return localStorage.getItem(KEYS.currentUid) || "guest"; } catch { return "guest"; }
}

export type SecondaryJobData = {
  jobType: string;
  columns: number[][];
  price: number | null;
  name?: string;
};

export function getSecondaryJob(workerId: number, gardenOwnerId: number, date: string, mainJobType: string): SecondaryJobData | null {
  const uid = getUid();
  const key = secondaryJobKeys.entry(uid, workerId, gardenOwnerId, mainJobType, date);
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function setSecondaryJob(workerId: number, gardenOwnerId: number, date: string, mainJobType: string, data: SecondaryJobData): void {
  const uid = getUid();
  const key = secondaryJobKeys.entry(uid, workerId, gardenOwnerId, mainJobType, date);
  try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
}

export function clearSecondaryJob(workerId: number, gardenOwnerId: number, date: string, mainJobType: string): void {
  const uid = getUid();
  const key = secondaryJobKeys.entry(uid, workerId, gardenOwnerId, mainJobType, date);
  try { localStorage.removeItem(key); } catch {}
}

export function calcSecondaryTotal(columns: number[][]): number {
  return columns.reduce((s, col) => s + col.reduce((cs, v) => cs + (v || 0), 0), 0);
}

export function getLatestSecondaryJob(workerId: number, gardenOwnerId: number, mainJobType: string): SecondaryJobData | null {
  const uid = getUid();
  const prefix = secondaryJobKeys.prefix(uid, workerId, gardenOwnerId, mainJobType);
  try {
    const entries: { date: string; data: SecondaryJobData }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        const date = k.slice(prefix.length);
        const raw = localStorage.getItem(k);
        if (raw) entries.push({ date, data: JSON.parse(raw) });
      }
    }
    if (!entries.length) return null;
    entries.sort((a, b) => b.date.localeCompare(a.date));
    return entries[0].data;
  } catch { return null; }
}

export function getAllSecondaryJobs(workerId: number, gardenOwnerId: number, mainJobType: string): { date: string; data: SecondaryJobData }[] {
  const uid = getUid();
  const prefix = secondaryJobKeys.prefix(uid, workerId, gardenOwnerId, mainJobType);
  try {
    const entries: { date: string; data: SecondaryJobData }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        const date = k.slice(prefix.length);
        const raw = localStorage.getItem(k);
        if (raw) entries.push({ date, data: JSON.parse(raw) });
      }
    }
    entries.sort((a, b) => b.date.localeCompare(a.date));
    return entries;
  } catch { return []; }
}
