import { useState, createContext, useContext, useEffect } from "react";
import { format } from "date-fns";
import { KEYS, userKeys } from "@/lib/storage-keys";

type AppState = {
  workerId: number | null;
  setWorkerId: (id: number | null) => void;
  gardenOwnerId: number | null;
  setGardenOwnerId: (id: number | null) => void;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  jobType: string | null;
  setJobType: (type: string | null) => void;
  selectedPrice: number | null;
  setSelectedPrice: (price: number) => void;
  historyHighlight: string | null;
  setHistoryHighlight: (date: string | null) => void;
  workerCount: number;
  setWorkerCount: (count: number) => void;
};

export const AppContext = createContext<AppState | null>(null);

function getUid(): string {
  try { return localStorage.getItem(KEYS.currentUid) || "guest"; }
  catch { return "guest"; }
}

function loadPriceForWorker(uid: string, id: number | null): number | null {
  if (!id) return null;
  const saved = localStorage.getItem(userKeys.price(uid, id));
  return saved ? parseFloat(saved) : null;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const uid = getUid();

  const [workerId, setWorkerIdState] = useState<number | null>(() => {
    const saved = localStorage.getItem(userKeys.workerId(uid));
    return saved ? parseInt(saved, 10) : null;
  });

  const [gardenOwnerId, setGardenOwnerIdState] = useState<number | null>(() => {
    const saved = localStorage.getItem(userKeys.gardenId(uid));
    return saved ? parseInt(saved, 10) : null;
  });

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    format(new Date(), "yyyy-MM-dd")
  );

  const [jobType, setJobTypeState] = useState<string | null>(() =>
    localStorage.getItem(userKeys.jobType(uid)) || null
  );

  const [selectedPrice, setSelectedPriceState] = useState<number | null>(() => {
    const savedWorker = localStorage.getItem(userKeys.workerId(uid));
    const wId = savedWorker ? parseInt(savedWorker, 10) : null;
    return loadPriceForWorker(uid, wId);
  });

  const [historyHighlight, setHistoryHighlight] = useState<string | null>(null);

  const [workerCount, setWorkerCountState] = useState<number>(() => {
    const saved = localStorage.getItem(userKeys.workerCount(uid));
    return saved ? parseInt(saved, 10) : 1;
  });

  // Dùng getUid() lúc action fire (không capture uid từ closure render)
  // để đảm bảo luôn ghi đúng tài khoản hiện tại.
  const setWorkerId = (id: number | null) => {
    const u = getUid();
    setWorkerIdState(id);
    if (id) localStorage.setItem(userKeys.workerId(u), id.toString());
    else localStorage.removeItem(userKeys.workerId(u));
    setSelectedPriceState(loadPriceForWorker(u, id));
    window.dispatchEvent(new Event("pephan:worker-changed"));
  };

  const setGardenOwnerId = (id: number | null) => {
    const u = getUid();
    setGardenOwnerIdState(id);
    if (id) localStorage.setItem(userKeys.gardenId(u), id.toString());
    else localStorage.removeItem(userKeys.gardenId(u));
    window.dispatchEvent(new Event("pephan:garden-changed"));
  };

  const setJobType = (type: string | null) => {
    const u = getUid();
    setJobTypeState(type);
    if (type) localStorage.setItem(userKeys.jobType(u), type);
    else localStorage.removeItem(userKeys.jobType(u));
  };

  const setSelectedPrice = (price: number) => {
    const u = getUid();
    setSelectedPriceState(price);
    if (workerId) localStorage.setItem(userKeys.price(u, workerId), price.toString());
  };

  const setWorkerCount = (count: number) => {
    const u = getUid();
    const clamped = Math.min(15, Math.max(1, count));
    setWorkerCountState(clamped);
    localStorage.setItem(userKeys.workerCount(u), clamped.toString());
  };

  useEffect(() => {
    const handleUidChanged = () => {
      const newUid = getUid();
      const savedWorkerRaw = localStorage.getItem(userKeys.workerId(newUid));
      const wId = savedWorkerRaw ? parseInt(savedWorkerRaw, 10) : null;
      setWorkerIdState(wId);
      const savedGarden = localStorage.getItem(userKeys.gardenId(newUid));
      setGardenOwnerIdState(savedGarden ? parseInt(savedGarden, 10) : null);
      const savedJobType = localStorage.getItem(userKeys.jobType(newUid));
      setJobTypeState(savedJobType || null);
      setSelectedPriceState(loadPriceForWorker(newUid, wId));
      setSelectedDate(format(new Date(), "yyyy-MM-dd"));
      const savedCount = localStorage.getItem(userKeys.workerCount(newUid));
      setWorkerCountState(savedCount ? parseInt(savedCount, 10) : 1);
    };
    window.addEventListener("pephan:uid-changed", handleUidChanged);
    return () => window.removeEventListener("pephan:uid-changed", handleUidChanged);
  }, []);

  return (
    <AppContext.Provider
      value={{
        workerId, setWorkerId,
        gardenOwnerId, setGardenOwnerId,
        selectedDate, setSelectedDate,
        jobType, setJobType,
        selectedPrice, setSelectedPrice,
        historyHighlight, setHistoryHighlight,
        workerCount, setWorkerCount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppState() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useAppState must be used within AppProvider");
  return context;
}
