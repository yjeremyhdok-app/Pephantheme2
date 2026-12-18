export type WorkerSlot = { name: string; hours: number; overtimeHours: number };
const DEFAULT_SLOT: WorkerSlot = { name: "", hours: 8, overtimeHours: 0 };

function getSlotsKey(dateStr: string) {
  try {
    const uid = localStorage.getItem("pephan_current_uid") || "guest";
    const wid = localStorage.getItem(`pephan_workerId_${uid}`) || "none";
    return `pephan_wslots_${uid}_w${wid}_${dateStr}`;
  } catch { return `pephan_wslots_guest_none_${dateStr}`; }
}

export function loadSlots(dateStr: string): WorkerSlot[] {
  try { const s = localStorage.getItem(getSlotsKey(dateStr)); return s ? JSON.parse(s) : []; }
  catch { return []; }
}

export function calcSlotIncome(slot: WorkerSlot, adminSalary: number, overtimeRate: number): number {
  if (slot.hours !== 8) return ((adminSalary / 8) * slot.hours) * 1000;
  return (adminSalary + overtimeRate * slot.overtimeHours) * 1000;
}

export type SlotGroup = { hours: number; overtimeHours: number; count: number; total: number; names: string[] };

export function getSlotBreakdown(
  dateStr: string,
  workerCount: number,
  adminSalary: number,
  overtimeRate: number,
): SlotGroup[] {
  const slots = loadSlots(dateStr);
  const map = new Map<string, SlotGroup>();
  for (let i = 0; i < workerCount; i++) {
    const slot = slots[i] || DEFAULT_SLOT;
    const h = slot.hours || 8;
    const ot = slot.overtimeHours || 0;
    const key = `${h}-${ot}`;
    if (!map.has(key)) map.set(key, { hours: h, overtimeHours: ot, count: 0, total: 0, names: [] });
    const g = map.get(key)!;
    g.count++;
    g.names.push(slot.name || "");
    g.total += calcSlotIncome({ ...slot, hours: h, overtimeHours: ot }, adminSalary, overtimeRate);
  }
  return Array.from(map.values());
}

export function calcSlotsTotalIncome(
  dateStr: string,
  workerCount: number,
  adminSalary: number,
  overtimeRate: number,
): number {
  const slots = loadSlots(dateStr);
  const hasCustomSlots = slots.length > 0 && slots.slice(0, workerCount).some(s => s.hours !== 8 || s.overtimeHours !== 0);
  if (!hasCustomSlots) return 0;
  return Array.from({ length: workerCount }, (_, i) => slots[i] || DEFAULT_SLOT)
    .reduce((sum, slot) => sum + calcSlotIncome(slot, adminSalary, overtimeRate), 0);
}
