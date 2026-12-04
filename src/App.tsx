import { useState } from 'react';
import { HeaderBar } from './components/HeaderBar';
import { BottomNav } from './components/BottomNav';
import { BerandaView } from './components/BerandaView';
import { KebunPupukView } from './components/KebunPupukView';
import { DokterSawitView } from './components/DokterSawitView';
import { PanenKasView } from './components/PanenKasView';
import { ResearcherDashboardView } from './components/ResearcherDashboardView';
import { QuickActionModal, type QuickModalMode } from './components/QuickActionModal';
import { useFarmStore } from './store/useFarmStore';

export default function App() {
  const {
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
  } = useFarmStore();

  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [quickModalMode, setQuickModalMode] = useState<QuickModalMode>('menu');

  const activeBlock =
    state.blocks.find((b) => b.id === state.selectedBlockId) ?? state.blocks[0];

  const openQuickModal = (mode: QuickModalMode) => {
    setQuickModalMode(mode);
    setQuickModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col pb-24 md:pb-10">
      <HeaderBar
        role={state.role}
        farmerMode={state.farmerMode}
        activeTab={state.activeTab}
        blocks={state.blocks}
        selectedBlockId={activeBlock.id}
        isOffline={state.isOffline}
        pendingOutboxCount={pendingOutboxCount}
        onChangeRole={setRole}
        onChangeFarmerMode={setFarmerMode}
        onChangeTab={setActiveTab}
        onSelectBlock={setSelectedBlockId}
        onToggleOffline={toggleOfflineMode}
        onSyncNow={syncOutboxNow}
        onOpenQuickHarvest={() => openQuickModal('harvest')}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 py-6">
        {state.activeTab === 'peneliti' && state.role === 'researcher_admin' && (
          <ResearcherDashboardView
            blocks={state.blocks}
            harvests={state.harvests}
            fertilizations={state.fertilizations}
            cashbook={state.cashbook}
            diagnostics={state.diagnostics}
            onInspectBlock={(blockId) => {
              setSelectedBlockId(blockId);
              setActiveTab('beranda');
            }}
          />
        )}

        {state.activeTab === 'beranda' && (
          <BerandaView
            block={activeBlock}
            farmerMode={state.farmerMode}
            weather={state.weather}
            harvests={state.harvests}
            fertilizations={state.fertilizations}
            cashbook={state.cashbook}
            diagnostics={state.diagnostics}
            onChangeWeather={setWeatherCondition}
            onOpenQuickHarvest={() => openQuickModal('harvest')}
            onGoToTab={(tab) => setActiveTab(tab)}
          />
        )}

        {state.activeTab === 'kebun' && (
          <KebunPupukView
            block={activeBlock}
            farmerMode={state.farmerMode}
            fertilizations={state.fertilizations}
            onAddBlock={addBlock}
            onUpdateLab={updateBlockLabCorrection}
            onAddFertilization={addFertilization}
          />
        )}

        {state.activeTab === 'dokter' && (
          <DokterSawitView
            block={activeBlock}
            farmerMode={state.farmerMode}
            fertilizations={state.fertilizations}
            diagnostics={state.diagnostics}
            onChangeFarmerMode={setFarmerMode}
            onSaveDiagnosticReport={addDiagnosticReport}
          />
        )}

        {state.activeTab === 'panen' && (
          <PanenKasView
            block={activeBlock}
            farmerMode={state.farmerMode}
            harvests={state.harvests}
            fertilizations={state.fertilizations}
            cashbook={state.cashbook}
            diagnostics={state.diagnostics}
            onOpenQuickHarvest={() => openQuickModal('harvest')}
            onAddCashEntry={addCashbookEntry}
          />
        )}
      </main>

      <footer className="max-w-7xl w-full mx-auto px-4 md:px-6 pt-4 pb-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
        <div>
          Buku Pintar Sawit · Program Penelitian Agronomi &amp; Pengabdian Masyarakat
        </div>
        <button
          type="button"
          onClick={resetDemoData}
          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-slate-50 font-semibold text-slate-700"
        >
          Pulihkan 4 Data Contoh Awal
        </button>
      </footer>

      <BottomNav
        role={state.role}
        activeTab={state.activeTab}
        onChangeTab={setActiveTab}
        onOpenFabMenu={() => openQuickModal('menu')}
      />

      <QuickActionModal
        isOpen={quickModalOpen}
        initialMode={quickModalMode}
        blocks={state.blocks}
        selectedBlockId={activeBlock.id}
        harvests={state.harvests}
        onClose={() => setQuickModalOpen(false)}
        onSaveHarvest={addHarvest}
        onGoToFertilization={() => setActiveTab('kebun')}
        onGoToDoctor={() => setActiveTab('dokter')}
      />
    </div>
  );
}
