import { KEYS as STORAGE_KEYS } from "./storage-keys";

const KEYS = {
  workers: STORAGE_KEYS.dbWorkers,
  gardens: STORAGE_KEYS.dbGardens,
  records: STORAGE_KEYS.dbRecords,
  nextId:  STORAGE_KEYS.dbNextId,
};

function nextId(entity: string): number {
  let ids: Record<string, number> = {};
  try { ids = JSON.parse(localStorage.getItem(KEYS.nextId) || "{}"); } catch {}
  const id = (ids[entity] ?? 0) + 1;
  ids[entity] = id;
  localStorage.setItem(KEYS.nextId, JSON.stringify(ids));
  return id;
}

function load<T>(key: string): T[] {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; }
}

function save<T>(key: string, data: T[]) {
  localStorage.setItem(key, JSON.stringify(data));
}

export type LocalWorker = { id: number; name: string; createdAt: string };
export type LocalGardenOwner = { id: number; name: string; createdAt: string };
export type LocalRecord = {
  id: number;
  workerId: number;
  gardenOwnerId: number;
  date: string;
  columns: number[][];
  colBags?: number[];
  totalKg: number;
  totalBags?: number;
  jobType?: string | null;
  calcType?: string | null;
  createdAt: string;
  updatedAt: string;
};

function normalizeJobType(jt?: string | null): string {
  return jt || "hai_ca_phe";
}

export type LocalRecordWithRelations = LocalRecord & {
  worker: LocalWorker | null;
  gardenOwner: LocalGardenOwner | null;
};

function computeTotal(columns: number[][]): number {
  return columns.reduce((sum, col) => sum + col.reduce((s, v) => s + (v || 0), 0), 0);
}

export function normalizeColBags(colCount: number, colBags?: number[]): number[] {
  return Array.from({ length: colCount }, (_, i) => Math.max(0, Math.floor(Number(colBags?.[i]) || 0)));
}

export function computeTotalBags(colBags?: number[]): number {
  if (!Array.isArray(colBags)) return 0;
  return colBags.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v) || 0)), 0);
}

export function getRecordTotalBags(record?: { colBags?: number[]; totalBags?: number } | null): number {
  if (!record) return 0;
  if (Array.isArray(record.colBags)) return computeTotalBags(record.colBags);
  return Math.max(0, Math.floor(Number(record.totalBags) || 0));
}

export function getWorkers(): LocalWorker[] {
  return load<LocalWorker>(KEYS.workers);
}

export function createWorker(name: string): LocalWorker {
  const w: LocalWorker = { id: nextId("workers"), name, createdAt: new Date().toISOString() };
  save(KEYS.workers, [...getWorkers(), w]);
  return w;
}

export function updateWorker(id: number, name: string) {
  const list = getWorkers().map(w => w.id === id ? { ...w, name } : w);
  save(KEYS.workers, list);
}

export function deleteWorker(id: number) {
  save(KEYS.workers, getWorkers().filter(w => w.id !== id));
  // Cascade: xóa records của worker này để tránh orphaned data
  save(KEYS.records, getAllRecords().filter(r => r.workerId !== id));
}

export function getGardenOwners(): LocalGardenOwner[] {
  return load<LocalGardenOwner>(KEYS.gardens);
}

export function createGardenOwner(name: string): LocalGardenOwner {
  const g: LocalGardenOwner = { id: nextId("gardens"), name, createdAt: new Date().toISOString() };
  save(KEYS.gardens, [...getGardenOwners(), g]);
  return g;
}

export function updateGardenOwner(id: number, name: string) {
  const list = getGardenOwners().map(g => g.id === id ? { ...g, name } : g);
  save(KEYS.gardens, list);
}

export function deleteGardenOwner(id: number) {
  save(KEYS.gardens, getGardenOwners().filter(g => g.id !== id));
  // Cascade: xóa records của vườn này để tránh orphaned data
  save(KEYS.records, getAllRecords().filter(r => r.gardenOwnerId !== id));
}

export function getAllRecords(): LocalRecord[] {
  return load<LocalRecord>(KEYS.records);
}

function attachRelations(r: LocalRecord, workers: LocalWorker[], gardens: LocalGardenOwner[]): LocalRecordWithRelations {
  return {
    ...r,
    worker: workers.find(w => w.id === r.workerId) ?? null,
    gardenOwner: gardens.find(g => g.id === r.gardenOwnerId) ?? null,
  };
}

export function getRecords(params?: { workerId?: number; gardenOwnerId?: number; jobType?: string | null; calcType?: string | null }): LocalRecordWithRelations[] {
  const workers = getWorkers();
  const gardens = getGardenOwners();
  let records = getAllRecords();
  if (params?.workerId !== undefined) records = records.filter(r => r.workerId === params.workerId);
  if (params?.gardenOwnerId !== undefined) records = records.filter(r => r.gardenOwnerId === params.gardenOwnerId);
  if (params?.jobType !== undefined) {
    const jt = normalizeJobType(params.jobType);
    records = records.filter(r => normalizeJobType(r.jobType) === jt);
  }
  if (params?.calcType !== undefined) {
    const ct = params.calcType ?? null;
    records = records.filter(r => (r.calcType ?? null) === ct);
  }
  records.sort((a, b) => b.date.localeCompare(a.date));
  return records.map(r => attachRelations(r, workers, gardens));
}

export function upsertRecord(input: { workerId: number; gardenOwnerId: number; date: string; columns: number[][]; colBags?: number[]; jobType?: string | null; calcType?: string | null }): LocalRecordWithRelations {
  const records = getAllRecords();
  const totalKg = computeTotal(input.columns);
  const jt = normalizeJobType(input.jobType);
  const ct = input.calcType ?? null;
  const idx = records.findIndex(r =>
    r.workerId === input.workerId &&
    r.gardenOwnerId === input.gardenOwnerId &&
    r.date === input.date &&
    normalizeJobType(r.jobType) === jt &&
    (r.calcType ?? null) === ct
  );
  if (idx >= 0) {
    const nextColBags = input.colBags !== undefined
      ? normalizeColBags(input.columns.length, input.colBags)
      : records[idx].colBags;
    const totalBags = computeTotalBags(nextColBags);
    records[idx] = { ...records[idx], ...input, colBags: nextColBags, jobType: jt, calcType: ct, totalKg, totalBags, updatedAt: new Date().toISOString() };
    save(KEYS.records, records);
    return attachRelations(records[idx], getWorkers(), getGardenOwners());
  }
  const nextColBags = input.colBags !== undefined
    ? normalizeColBags(input.columns.length, input.colBags)
    : undefined;
  const totalBags = computeTotalBags(nextColBags);
  const r: LocalRecord = {
    id: nextId("records"),
    ...input,
    colBags: nextColBags,
    jobType: jt,
    calcType: ct,
    totalKg,
    totalBags,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  save(KEYS.records, [...records, r]);
  return attachRelations(r, getWorkers(), getGardenOwners());
}

export function updateRecord(id: number, input: { workerId: number; gardenOwnerId: number; date: string; columns: number[][]; colBags?: number[]; jobType?: string | null; calcType?: string | null }): LocalRecordWithRelations | null {
  const records = getAllRecords();
  const idx = records.findIndex(r => r.id === id);
  if (idx === -1) return null;
  const totalKg = computeTotal(input.columns);
  const nextColBags = input.colBags !== undefined
    ? normalizeColBags(input.columns.length, input.colBags)
    : records[idx].colBags;
  const totalBags = computeTotalBags(nextColBags);
  const jt = input.jobType !== undefined ? normalizeJobType(input.jobType) : records[idx].jobType;
  records[idx] = { ...records[idx], ...input, colBags: nextColBags, jobType: jt, totalKg, totalBags, updatedAt: new Date().toISOString() };
  save(KEYS.records, records);
  return attachRelations(records[idx], getWorkers(), getGardenOwners());
}

export function deleteRecord(id: number) {
  save(KEYS.records, getAllRecords().filter(r => r.id !== id));
}

export function replaceAllData(data: { workers: LocalWorker[]; gardenOwners: LocalGardenOwner[]; records: LocalRecord[] }) {
  save(KEYS.workers, data.workers);
  save(KEYS.gardens, data.gardenOwners);
  save(KEYS.records, data.records);
  const maxId = (arr: { id: number }[]) => arr.reduce((m, x) => Math.max(m, x.id), 0);
  const ids = {
    workers: maxId(data.workers),
    gardens: maxId(data.gardenOwners),
    records: maxId(data.records),
  };
  localStorage.setItem(KEYS.nextId, JSON.stringify(ids));
}
