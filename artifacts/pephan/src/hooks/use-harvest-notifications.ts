import { useEffect, useCallback } from "react";
import { useDynamicIsland } from "@/components/ui/DynamicIsland";
import { KEYS } from "@/lib/storage-keys";

const MIN_INTERVAL_MS = 3 * 60 * 1000;
const MAX_INTERVAL_MS = 8 * 60 * 1000;

function getRandomInterval() {
  return Math.random() * (MAX_INTERVAL_MS - MIN_INTERVAL_MS) + MIN_INTERVAL_MS;
}

function getTodayStats(): { id: number; name: string; totalKg: number }[] {
  try {
    const today = new Date().toISOString().split("T")[0];
    const workers: any[] = JSON.parse(localStorage.getItem(KEYS.dbWorkers) || "[]");
    const records: any[] = JSON.parse(localStorage.getItem(KEYS.dbRecords) || "[]");
    const todayRecs = records.filter((r: any) => r.date === today);
    const stats = workers.map((w: any) => ({ id: w.id, name: w.name, totalKg: 0 }));
    todayRecs.forEach((r: any) => {
      const ws = stats.find(s => s.id === r.workerId);
      if (ws && r.totalKg) ws.totalKg += r.totalKg;
    });
    return stats.filter(s => s.totalKg > 0).sort((a, b) => b.totalKg - a.totalKg);
  } catch {
    return [];
  }
}

function getLang(): string {
  try { return localStorage.getItem("pephan_language") || "vi"; } catch { return "vi"; }
}

function fKg(n: number): string {
  return n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

function buildMessage(stats: { name: string; totalKg: number }[]): string | null {
  if (stats.length === 0) return null;
  const isVi = getLang() === "vi";
  const rankEmojis = ["🏆", "🥈", "🥉"];

  const options: (() => string)[] = [];

  stats.slice(0, 3).forEach((w, i) => {
    options.push(() => `${rankEmojis[i]} Top ${i + 1}: ${w.name} — ${fKg(w.totalKg)} kg`);
  });

  stats.forEach(w => {
    options.push(() =>
      isVi
        ? `👷 ${w.name} hôm nay: ${fKg(w.totalKg)} kg`
        : `👷 ${w.name} hruê anei: ${fKg(w.totalKg)} kg`
    );
  });

  const total = stats.reduce((s, w) => s + w.totalKg, 0);
  options.push(() =>
    isVi
      ? `📊 Tổng hôm nay: ${fKg(total)} kg`
      : `📊 Jih hruê anei: ${fKg(total)} kg`
  );

  return options[Math.floor(Math.random() * options.length)]();
}

async function fireCapacitorNotif(title: string, body: string) {
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display === "granted") {
      await LocalNotifications.schedule({
        notifications: [{
          title,
          body,
          id: Math.floor(Math.random() * 1_000_000),
          schedule: { at: new Date(Date.now() + 200) },
          smallIcon: "ic_stat_icon_config_sample",
          iconColor: "#3B82F6",
        }],
      });
    }
  } catch {
    // Not running on native — silently ignore
  }
}

export function useHarvestNotifications(isActive: boolean) {
  const { show } = useDynamicIsland();

  const fireNotification = useCallback(() => {
    const stats = getTodayStats();
    const message = buildMessage(stats);
    if (!message) return;

    show(message, undefined, 5500);

    const isVi = getLang() === "vi";
    const title = isVi ? "PEPHAN – Cập nhật hôm nay" : "PEPHAN – Hlư̆ hruê anei";
    fireCapacitorNotif(title, message);
  }, [show]);

  useEffect(() => {
    if (!isActive) return;

    let timer: ReturnType<typeof setTimeout>;

    const scheduleNext = () => {
      const interval = getRandomInterval();
      timer = setTimeout(() => {
        fireNotification();
        scheduleNext();
      }, interval);
    };

    scheduleNext();
    return () => clearTimeout(timer);
  }, [isActive, fireNotification]);
}
