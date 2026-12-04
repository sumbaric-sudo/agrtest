import { useCallback, useEffect, useState } from 'react';
import {
  SEED_BLOCKS,
  SEED_CASHBOOK,
  SEED_DIAGNOSTICS,
  SEED_FERTILIZATIONS,
  SEED_HARVESTS,
  SEED_OUTBOX,
  SEED_WEATHER,
} from '../data/seedData';
import type {
  ActiveTab,
  BlockProfile,
  CashbookEntry,
  DiagnosticReport,
  FarmerViewMode,
  FertilizationLog,
  HarvestLog,
  LabCorrection,
  OutboxItem,
  UserRole,
  WeatherState,
  WeatherWindowStatus,
} from '../types/agronomy';

const STORAGE_KEY = 'buku_pintar_sawit_dss_v1';

export interface AppPersistedState {
  role: UserRole;
  farmerMode: FarmerViewMode;
  activeTab: ActiveTab;
  selectedBlockId: string;
  isOffline: boolean;
  lastSyncedAt: string;
  weather: WeatherState;
  blocks: BlockProfile[];
  harvests: HarvestLog[];
  fertilizations: FertilizationLog[];
  cashbook: CashbookEntry[];
  diagnostics: DiagnosticReport[];
  outbox: OutboxItem[];
}

function getInitialState(): AppPersistedState {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppPersistedState>;
        if (parsed.blocks && parsed.blocks.length > 0) {
          return {
            role: parsed.role ?? 'farmer_binaan',
            farmerMode: parsed.farmerMode ?? 'sederhana',
            activeTab: parsed.activeTab ?? 'beranda',
            selectedBlockId: parsed.selectedBlockId ?? parsed.blocks[0].id,
            isOffline: parsed.isOffline ?? false,
            lastSyncedAt: parsed.lastSyncedAt ?? new Date().toISOString(),
            weather: parsed.weather ?? SEED_WEATHER,
            blocks: parsed.blocks,
            harvests: parsed.harvests ?? SEED_HARVESTS,
            fertilizations: parsed.fertilizations ?? SEED_FERTILIZATIONS,
            cashbook: parsed.cashbook ?? SEED_CASHBOOK,
            diagnostics: parsed.diagnostics ?? SEED_DIAGNOSTICS,
            outbox: parsed.outbox ?? SEED_OUTBOX,
          };
        }
      }
    } catch {
      // Fallback to clean seed state if localStorage is corrupted
    }
  }

  return {
    role: 'farmer_binaan',
    farmerMode: 'sederhana',
    activeTab: 'beranda',
    selectedBlockId: SEED_BLOCKS[0].id,
    isOffline: false,
    lastSyncedAt: new Date().toISOString(),
    weather: SEED_WEATHER,
    blocks: SEED_BLOCKS,
    harvests: SEED_HARVESTS,
    fertilizations: SEED_FERTILIZATIONS,
    cashbook: SEED_CASHBOOK,
    diagnostics: SEED_DIAGNOSTICS,
    outbox: SEED_OUTBOX,
  };
}

export function useFarmStore() {
  const [state, setState] = useState<AppPersistedState>(getInitialState);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const setRole = useCallback((role: UserRole) => {
    setState((prev) => ({
      ...prev,
      role,
      activeTab: role === 'researcher_admin' ? 'peneliti' : prev.activeTab === 'peneliti' ? 'beranda' : prev.activeTab,
    }));
  }, []);

  const setFarmerMode = useCallback((farmerMode: FarmerViewMode) => {
    setState((prev) => ({ ...prev, farmerMode }));
  }, []);

  const setActiveTab = useCallback((activeTab: ActiveTab) => {
    setState((prev) => ({ ...prev, activeTab }));
  }, []);

  const setSelectedBlockId = useCallback((selectedBlockId: string) => {
    setState((prev) => ({ ...prev, selectedBlockId }));
  }, []);

  const setWeatherCondition = useCallback(
    (status: WeatherWindowStatus, rainfall7d: number, dryDays: number) => {
      setState((prev) => ({
        ...prev,
        weather: {
          status,
          rainfall_7d_mm: rainfall7d,
          dry_days_consecutive: dryDays,
        },
      }));
    },
    []
  );

  const toggleOfflineMode = useCallback(() => {
    setState((prev) => {
      const nextOffline = !prev.isOffline;
      if (!nextOffline && prev.outbox.some((o) => o.status === 'pending')) {
        // When returning online, mark queued items synced
        return {
          ...prev,
          isOffline: false,
          lastSyncedAt: new Date().toISOString(),
          outbox: prev.outbox.map((item) => ({ ...item, status: 'synced' })),
        };
      }
      return { ...prev, isOffline: nextOffline };
    });
  }, []);

  const syncOutboxNow = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isOffline: false,
      lastSyncedAt: new Date().toISOString(),
      outbox: prev.outbox.map((item) => ({ ...item, status: 'synced' })),
    }));
  }, []);

  const addBlock = useCallback((blockInput: Omit<BlockProfile, 'id' | 'created_at'>) => {
    const newId = `blk-${Date.now()}`;
    const newBlock: BlockProfile = {
      ...blockInput,
      id: newId,
      created_at: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => {
      const outboxEntry: OutboxItem = {
        id: `ob-${Date.now()}`,
        entity_type: 'block',
        action: 'create',
        payload_id: newId,
        summary: `Blok baru: ${newBlock.block_name} (${newBlock.farmer_name})`,
        created_at: new Date().toISOString(),
        status: prev.isOffline ? 'pending' : 'synced',
      };
      return {
        ...prev,
        blocks: [newBlock, ...prev.blocks],
        selectedBlockId: newId,
        lastSyncedAt: prev.isOffline ? prev.lastSyncedAt : new Date().toISOString(),
        outbox: [outboxEntry, ...prev.outbox],
      };
    });
    return newId;
  }, []);

  const updateBlockLabCorrection = useCallback((blockId: string, lab: LabCorrection) => {
    setState((prev) => {
      const outboxEntry: OutboxItem = {
        id: `ob-${Date.now()}`,
        entity_type: 'block',
        action: 'update',
        payload_id: blockId,
        summary: `Pembaruan Koreksi Lab LSU/SSU`,
        created_at: new Date().toISOString(),
        status: prev.isOffline ? 'pending' : 'synced',
      };
      return {
        ...prev,
        blocks: prev.blocks.map((b) => (b.id === blockId ? { ...b, lab_correction: lab } : b)),
        lastSyncedAt: prev.isOffline ? prev.lastSyncedAt : new Date().toISOString(),
        outbox: [outboxEntry, ...prev.outbox],
      };
    });
  }, []);

  const addHarvest = useCallback((harvestInput: Omit<HarvestLog, 'id'>) => {
    const harvestId = `hrv-${Date.now()}`;
    const newHarvest: HarvestLog = {
      ...harvestInput,
      id: harvestId,
    };
    const cashEntry: CashbookEntry = {
      id: `csh-${harvestId}`,
      block_id: newHarvest.block_id,
      date: newHarvest.date,
      type: 'income',
      category: 'harvest',
      description: `Penjualan TBS (${newHarvest.total_weight_kg} kg @ Rp ${newHarvest.price_per_kg_idr})`,
      amount_idr: newHarvest.gross_revenue_idr,
      linked_ref_id: harvestId,
    };

    setState((prev) => {
      const outboxEntry: OutboxItem = {
        id: `ob-${Date.now()}`,
        entity_type: 'harvest',
        action: 'create',
        payload_id: harvestId,
        summary: `Panen ${newHarvest.total_weight_kg} kg (BJR ${newHarvest.bjr} kg)`,
        created_at: new Date().toISOString(),
        status: prev.isOffline ? 'pending' : 'synced',
      };
      return {
        ...prev,
        harvests: [newHarvest, ...prev.harvests],
        cashbook: [cashEntry, ...prev.cashbook],
        lastSyncedAt: prev.isOffline ? prev.lastSyncedAt : new Date().toISOString(),
        outbox: [outboxEntry, ...prev.outbox],
      };
    });
  }, []);

  const addFertilization = useCallback((fertInput: Omit<FertilizationLog, 'id'>) => {
    const fertId = `frt-${Date.now()}`;
    const newFert: FertilizationLog = {
      ...fertInput,
      id: fertId,
    };
    const newCashEntries: CashbookEntry[] = [];
    if (newFert.fertilizer_cost_idr > 0) {
      newCashEntries.push({
        id: `csh-f-${fertId}`,
        block_id: newFert.block_id,
        date: newFert.date,
        type: 'expense',
        category: 'fertilizer',
        description: `Pupuk ${newFert.fertilizer_type} (${newFert.sacks_used} sak / ${newFert.total_kg} kg)`,
        amount_idr: newFert.fertilizer_cost_idr,
        linked_ref_id: fertId,
      });
    }
    if (newFert.labor_cost_idr > 0) {
      newCashEntries.push({
        id: `csh-fl-${fertId}`,
        block_id: newFert.block_id,
        date: newFert.date,
        type: 'expense',
        category: 'fertilizer_labor',
        description: `Upah Tabur Pupuk ${newFert.fertilizer_type}`,
        amount_idr: newFert.labor_cost_idr,
        linked_ref_id: fertId,
      });
    }

    setState((prev) => {
      const outboxEntry: OutboxItem = {
        id: `ob-${Date.now()}`,
        entity_type: 'fertilization',
        action: 'create',
        payload_id: fertId,
        summary: `Pemupukan ${newFert.fertilizer_type} (${newFert.sacks_used} sak)`,
        created_at: new Date().toISOString(),
        status: prev.isOffline ? 'pending' : 'synced',
      };
      return {
        ...prev,
        fertilizations: [newFert, ...prev.fertilizations],
        cashbook: [...newCashEntries, ...prev.cashbook],
        lastSyncedAt: prev.isOffline ? prev.lastSyncedAt : new Date().toISOString(),
        outbox: [outboxEntry, ...prev.outbox],
      };
    });
  }, []);

  const addCashbookEntry = useCallback((entryInput: Omit<CashbookEntry, 'id'>) => {
    const entryId = `csh-${Date.now()}`;
    const newEntry: CashbookEntry = {
      ...entryInput,
      id: entryId,
    };
    setState((prev) => {
      const outboxEntry: OutboxItem = {
        id: `ob-${Date.now()}`,
        entity_type: 'cashbook',
        action: 'create',
        payload_id: entryId,
        summary: `${newEntry.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}: ${newEntry.description}`,
        created_at: new Date().toISOString(),
        status: prev.isOffline ? 'pending' : 'synced',
      };
      return {
        ...prev,
        cashbook: [newEntry, ...prev.cashbook],
        lastSyncedAt: prev.isOffline ? prev.lastSyncedAt : new Date().toISOString(),
        outbox: [outboxEntry, ...prev.outbox],
      };
    });
  }, []);

  const addDiagnosticReport = useCallback((reportInput: Omit<DiagnosticReport, 'id'>) => {
    const reportId = `diag-${Date.now()}`;
    const newReport: DiagnosticReport = {
      ...reportInput,
      id: reportId,
    };
    setState((prev) => {
      const outboxEntry: OutboxItem = {
        id: `ob-${Date.now()}`,
        entity_type: 'diagnostic',
        action: 'create',
        payload_id: reportId,
        summary: `Field Log Dokter Sawit (${newReport.evidence_score}% - ${newReport.gate_tier})`,
        created_at: new Date().toISOString(),
        status: prev.isOffline ? 'pending' : 'synced',
      };
      return {
        ...prev,
        diagnostics: [newReport, ...prev.diagnostics],
        lastSyncedAt: prev.isOffline ? prev.lastSyncedAt : new Date().toISOString(),
        outbox: [outboxEntry, ...prev.outbox],
      };
    });
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh: AppPersistedState = {
      role: 'farmer_binaan',
      farmerMode: 'sederhana',
      activeTab: 'beranda',
      selectedBlockId: SEED_BLOCKS[0].id,
      isOffline: false,
      lastSyncedAt: new Date().toISOString(),
      weather: SEED_WEATHER,
      blocks: SEED_BLOCKS,
      harvests: SEED_HARVESTS,
      fertilizations: SEED_FERTILIZATIONS,
      cashbook: SEED_CASHBOOK,
      diagnostics: SEED_DIAGNOSTICS,
      outbox: SEED_OUTBOX,
    };
    setState(fresh);
  }, []);

  const pendingOutboxCount = state.outbox.filter((o) => o.status === 'pending').length;

  return {
    state,
    pendingOutboxCount,
    setRole,
    setFarmerMode,
    setActiveTab,
    setSelectedBlockId,
    setWeatherCondition,
    toggleOfflineMode,
    syncOutboxNow,
    addBlock,
    updateBlockLabCorrection,
    addHarvest,
    addFertilization,
    addCashbookEntry,
    addDiagnosticReport,
    resetDemoData,
  };
}
