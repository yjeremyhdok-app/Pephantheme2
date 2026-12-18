import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, X, ChevronRight } from "lucide-react";
import { useT } from "@/hooks/use-language";
import type { TranslationKey } from "@/i18n/translations";
import { CN } from "@/theme/cornerNook";

const PERSISTENT_IDS = new Set(["no_worker", "no_garden"]);

// ── Types ────────────────────────────────────────────────────────────────────
export type AppEvent = {
  id: string;
  message: string;
  icon?: React.ReactNode;
  timestamp: number;
  type?: "info" | "reminder";
  action?: () => void;
  actionLabel?: string;
};

interface NotificationContextType {
  events: AppEvent[];
  addEvent: (message: string, icon?: React.ReactNode) => void;
  removeEvent: (id: string) => void;
  clearAll: () => void;
  isOpen: boolean;
  setIsOpen: (o: boolean) => void;
  reminders: AppEvent[];
  setReminders: (r: AppEvent[]) => void;
  removeReminder: (id: string) => void;
}

const NotificationContext = createContext<NotificationContextType | null>(null);

// ── Smart reminder checks ────────────────────────────────────────────────────
type Reminder = { id: string; message: string; type: "reminder"; action?: () => void; actionLabel?: string; };

export function getSmartReminders(
  navigate: (path: string) => void,
  t: (key: TranslationKey) => string,
): Reminder[] {
  const reminders: Reminder[] = [];
  try {
    const tourDone = localStorage.getItem("pephan_tour_done") === "true";
    if (!tourDone) return reminders;

    const workers: any[] = JSON.parse(localStorage.getItem("pephan_local_workers") || "[]");
    const gardens: any[] = JSON.parse(localStorage.getItem("pephan_local_garden_owners") || "[]");

    if (workers.length === 0) {
      reminders.push({
        id: "no_worker",
        message: t("notif_no_worker_empty"),
        type: "reminder",
        action: () => navigate("/settings"),
        actionLabel: t("notif_setup"),
      });
    }

    if (gardens.length === 0) {
      reminders.push({
        id: "no_garden",
        message: t("notif_no_garden_empty"),
        type: "reminder",
        action: () => navigate("/settings"),
        actionLabel: t("notif_setup"),
      });
    }

    if (workers.length > 0 && gardens.length > 0) {
      const today = new Date().toISOString().split("T")[0];
      const records: any[] = JSON.parse(localStorage.getItem("pephan_local_records") || "[]");
      const hasRecordToday = records.some((r: any) => r.date === today);
      if (!hasRecordToday) {
        reminders.push({
          id: "no_record_today",
          message: t("notif_no_record_today"),
          type: "reminder",
          action: () => navigate("/"),
          actionLabel: t("notif_add_now"),
        });
      }
    }
  } catch { /* ignore */ }
  return reminders;
}

// ── Provider ─────────────────────────────────────────────────────────────────
export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [reminders, setReminders] = useState<AppEvent[]>([]);

  const addEvent = useCallback((message: string, icon?: React.ReactNode) => {
    const id = Math.random().toString(36).substring(7);
    setEvents(prev => {
      const newEvent: AppEvent = { id, message, icon, timestamp: Date.now() };
      return [newEvent, ...prev].slice(0, 10);
    });
    setTimeout(() => {
      setEvents(prev => prev.filter(e => e.id !== id));
    }, 5000);
  }, []);

  const removeEvent = useCallback((id: string) => {
    setEvents(prev => prev.filter(e => e.id !== id));
  }, []);

  const removeReminder = useCallback((id: string) => {
    setReminders(prev => prev.filter(r => r.id !== id));
  }, []);

  const clearAll = useCallback(() => setEvents([]), []);

  return (
    <NotificationContext.Provider value={{ events, addEvent, removeEvent, clearAll, isOpen, setIsOpen, reminders, setReminders, removeReminder }}>
      {children}
      <NotificationCenter />
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotification must be used within NotificationProvider");
  return ctx;
}

// ── Main panel ────────────────────────────────────────────────────────────────
function NotificationCenter() {
  const { events, isOpen, setIsOpen, removeEvent, clearAll, reminders, removeReminder } = useNotification();
  const t = useT();

  const totalCount = events.length + reminders.length;

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 z-[200]"
              style={{ background: "rgba(21,23,28,0.42)" }}
            />
            <motion.div
              initial={{ y: "-100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "-100%", opacity: 0 }}
              transition={{ type: "spring", damping: 30, stiffness: 340 }}
              className="fixed top-0 left-0 right-0 z-[201] rounded-b-[30px] flex flex-col max-w-lg mx-auto"
              style={{
                maxHeight: "82vh",
                background: CN.surface,
                boxShadow: CN.dockShadow,
                fontFamily: CN.fontBody,
              }}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center"
                    style={{ background: CN.well }}
                  >
                    <Bell className="w-4 h-4" color={CN.ink} strokeWidth={2.2} />
                  </div>
                  <h3
                    className="text-xl font-black tracking-tight"
                    style={{ color: CN.ink, fontFamily: CN.fontRounded }}
                  >
                    {t("notif_title")}
                  </h3>
                  {totalCount > 0 && (
                    <span
                      className="text-xs font-extrabold text-white px-2 py-0.5 rounded-full tabular-nums"
                      style={{ background: CN.accent, fontFamily: CN.fontRounded }}
                    >
                      {totalCount}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {events.length > 0 && (
                    <button
                      onClick={clearAll}
                      className="text-xs font-extrabold px-3 py-1.5 rounded-full"
                      style={{ background: CN.well, color: CN.ink, fontFamily: CN.fontRounded }}
                    >
                      {t("notif_clear_all")}
                    </button>
                  )}
                  <button
                    onClick={() => setIsOpen(false)}
                    className="w-8 h-8 rounded-full flex items-center justify-center"
                    style={{ background: CN.well }}
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" color={CN.ink} strokeWidth={2.2} />
                  </button>
                </div>
              </div>

              {/* Content */}
              <div className="flex-1 overflow-y-auto px-4 pb-3 space-y-3">
                {totalCount === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-3">
                    <div
                      className="w-14 h-14 rounded-full flex items-center justify-center"
                      style={{ background: CN.well }}
                    >
                      <Bell className="w-6 h-6" color={CN.tertiary} strokeWidth={2} />
                    </div>
                    <p className="text-sm font-medium text-center" style={{ color: CN.secondary }}>
                      {t("notif_empty")}
                    </p>
                  </div>
                ) : (
                  <>
                    {reminders.length > 0 && (
                      <div>
                        <p
                          className="text-[11px] font-extrabold uppercase tracking-[0.08em] mb-2 px-1"
                          style={{ color: CN.tertiary, fontFamily: CN.fontRounded }}
                        >
                          {t("notif_section_reminders")}
                        </p>
                        {reminders.map(item => (
                          <NotifItem key={item.id} item={item} onRemove={removeReminder} onClose={() => setIsOpen(false)} />
                        ))}
                      </div>
                    )}
                    {events.length > 0 && (
                      <div>
                        <p
                          className="text-[11px] font-extrabold uppercase tracking-[0.08em] mb-2 px-1"
                          style={{ color: CN.tertiary, fontFamily: CN.fontRounded }}
                        >
                          {t("notif_section_activity")}
                        </p>
                        {events.map(item => (
                          <NotifItem key={item.id} item={item} onRemove={removeEvent} onClose={() => setIsOpen(false)} />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Drag handle */}
              <div className="flex justify-center py-3 shrink-0 cursor-pointer" onClick={() => setIsOpen(false)}>
                <div className="w-10 h-1 rounded-full" style={{ background: CN.well }} />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

function NotifItem({ item, onRemove, onClose }: {
  item: AppEvent;
  onRemove: (id: string) => void;
  onClose: () => void;
}) {
  const isPersistent = PERSISTENT_IDS.has(item.id);

  useEffect(() => {
    if (isPersistent) return;
    const timer = setTimeout(() => onRemove(item.id), 5000);
    return () => clearTimeout(timer);
  }, [item.id, isPersistent, onRemove]);

  const isReminder = item.type === "reminder";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      className="p-3.5 rounded-[20px] flex items-start gap-3 mb-2"
      style={{ background: isReminder ? CN.accentSoft : CN.canvas }}
    >
      {item.icon && <div className="mt-0.5 shrink-0">{item.icon}</div>}
      <div className="flex-1 min-w-0">
        <p className="text-sm leading-relaxed font-medium" style={{ color: CN.ink }}>
          {item.message}
        </p>
        {item.action && item.actionLabel && (
          <button
            onClick={() => { onClose(); item.action!(); }}
            className="mt-1.5 inline-flex items-center gap-1 text-xs font-extrabold"
            style={{ color: isReminder ? CN.accent : CN.ink, fontFamily: CN.fontRounded }}
          >
            {item.actionLabel}
            <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.4} />
          </button>
        )}
        {!item.action && item.timestamp && (
          <p className="text-[11px] font-semibold mt-1 tabular-nums" style={{ color: CN.tertiary }}>
            {new Date(item.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
        )}
      </div>
      <button onClick={() => onRemove(item.id)} className="p-1 shrink-0" aria-label="Dismiss">
        <X className="w-4 h-4" color={CN.secondary} strokeWidth={2.2} />
      </button>
    </motion.div>
  );
}
