import { useMemo } from "react";
import { useLocalData } from "@/hooks/use-local-data";
import type { LocalWorker, LocalGardenOwner, LocalRecordWithRelations } from "@/lib/local-db";

// ─── Query key helpers (no-op stubs for compatibility) ───────────────────────
export function getGetWorkersQueryKey()      { return ["workers"] as const; }
export function getGetGardenOwnersQueryKey() { return ["gardenOwners"] as const; }
export function getGetRecordsQueryKey()      { return ["records"] as const; }

// ─── Auth stub (no-op — offline mode) ────────────────────────────────────────
export function registerUserIdGetter(_fn: () => string) {}

// ─── Workers ─────────────────────────────────────────────────────────────────
export function useGetWorkers() {
  const { workers } = useLocalData();
  return { data: workers as LocalWorker[], isLoading: false, isFetched: true };
}

export function useCreateWorker() {
  const { createWorker } = useLocalData();
  return {
    mutateAsync: async ({ data }: { data: { name: string } }) => {
      return createWorker(data.name);
    },
    isPending: false,
  };
}

export function useUpdateWorker() {
  const { updateWorker } = useLocalData();
  return {
    mutate: ({ id, name }: { id: number; name: string }) => { updateWorker(id, name); },
  };
}

export function useDeleteWorker() {
  const { deleteWorker } = useLocalData();
  return {
    mutateAsync: async ({ id }: { id: number }) => {
      deleteWorker(id);
    },
  };
}

// ─── Garden Owners ───────────────────────────────────────────────────────────
export function useGetGardenOwners() {
  const { gardenOwners } = useLocalData();
  return { data: gardenOwners as LocalGardenOwner[], isLoading: false, isFetched: true };
}

export function useCreateGardenOwner() {
  const { createGardenOwner } = useLocalData();
  return {
    mutateAsync: async ({ data }: { data: { name: string } }) => {
      return createGardenOwner(data.name);
    },
    isPending: false,
  };
}

export function useUpdateGardenOwner() {
  const { updateGardenOwner } = useLocalData();
  return {
    mutate: ({ id, name }: { id: number; name: string }) => { updateGardenOwner(id, name); },
  };
}

export function useDeleteGardenOwner() {
  const { deleteGardenOwner } = useLocalData();
  return {
    mutateAsync: async ({ id }: { id: number }) => {
      deleteGardenOwner(id);
    },
  };
}

// ─── Records ─────────────────────────────────────────────────────────────────
function normalizeJobType(jt?: string | null): string {
  return jt || "hai_ca_phe";
}

export function useGetRecords(
  params?: { workerId?: number; gardenOwnerId?: number; jobType?: string | null; calcType?: string | null },
  options?: { query?: { enabled?: boolean } }
) {
  const { allRecords, workers, gardenOwners } = useLocalData();
  const enabled = options?.query?.enabled !== false;

  const data = useMemo<LocalRecordWithRelations[]>(() => {
    if (!enabled) return [];
    let filtered = allRecords;
    if (params?.workerId !== undefined) filtered = filtered.filter(r => r.workerId === params.workerId);
    if (params?.gardenOwnerId !== undefined) filtered = filtered.filter(r => r.gardenOwnerId === params.gardenOwnerId);
    if (params?.jobType !== undefined) {
      const jt = normalizeJobType(params.jobType);
      filtered = filtered.filter(r => normalizeJobType(r.jobType) === jt);
    }
    if (params?.calcType !== undefined) {
      const ct = params.calcType ?? null;
      filtered = filtered.filter(r => (r.calcType ?? null) === ct);
    }
    const sorted = [...filtered].sort((a, b) => b.date.localeCompare(a.date));
    return sorted.map(r => ({
      ...r,
      worker: workers.find(w => w.id === r.workerId) ?? null,
      gardenOwner: gardenOwners.find(g => g.id === r.gardenOwnerId) ?? null,
    }));
  }, [allRecords, workers, gardenOwners, enabled, params?.workerId, params?.gardenOwnerId, params?.jobType, params?.calcType]);

  return { data, isLoading: false };
}

export function useCreateRecord() {
  const { upsertRecord } = useLocalData();
  return {
    mutateAsync: async ({ data }: { data: { workerId: number; gardenOwnerId: number; date: string; columns: number[][]; colBags?: number[]; jobType?: string | null; calcType?: string | null } }) => {
      return upsertRecord(data);
    },
    isPending: false,
  };
}

export function useUpdateRecord() {
  const { updateRecord } = useLocalData();
  return {
    mutateAsync: async ({ id, data }: { id: number; data: { workerId: number; gardenOwnerId: number; date: string; columns: number[][]; colBags?: number[]; jobType?: string | null; calcType?: string | null } }) => {
      return updateRecord(id, data);
    },
    isPending: false,
  };
}

export function useDeleteRecord() {
  const { deleteRecord } = useLocalData();
  return {
    mutateAsync: async ({ id }: { id: number }) => {
      deleteRecord(id);
    },
  };
}
