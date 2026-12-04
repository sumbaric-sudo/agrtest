import React, { useMemo, useState } from 'react';
import { Plus, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import type {
  BlockProfile,
  CashbookCategory,
  CashbookEntry,
  DiagnosticReport,
  FarmerViewMode,
  FertilizationLog,
  HarvestLog,
} from '../types/agronomy';
import { calculateBlockMetrics, formatIdr } from '../utils/farmMetrics';

interface PanenKasViewProps {
  block: BlockProfile;
  farmerMode: FarmerViewMode;
  harvests: HarvestLog[];
  fertilizations: FertilizationLog[];
  cashbook: CashbookEntry[];
  diagnostics: DiagnosticReport[];
  onOpenQuickHarvest: () => void;
  onAddCashEntry: (entry: Omit<CashbookEntry, 'id'>) => void;
}

const EXPENSE_CATEGORY_LABELS: Record<Exclude<CashbookCategory, 'harvest'>, string> = {
  fertilizer: 'Pembelian Pupuk',
  fertilizer_labor: 'Upah Tabur Pupuk',
  pesticide: 'Pestisida / Pengendalian OPT',
  harvest_labor: 'Upah Panen',
  maintenance: 'Perawatan Piringan / Pruning',
  transport: 'Langsir / Angkut TBS',
};

export const PanenKasView: React.FC<PanenKasViewProps> = ({
  block,
  farmerMode,
  harvests,
  fertilizations,
  cashbook,
  diagnostics,
  onOpenQuickHarvest,
  onAddCashEntry,
}) => {
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [expDate, setExpDate] = useState('2026-12-04');
  const [expCategory, setExpCategory] = useState<Exclude<CashbookCategory, 'harvest'>>('harvest_labor');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expError, setExpError] = useState('');

  const blockHarvests = useMemo(
    () =>
      harvests
        .filter((h) => h.block_id === block.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [harvests, block.id]
  );

  const blockCash = useMemo(
    () =>
      cashbook
        .filter((c) => c.block_id === block.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [cashbook, block.id]
  );

  const metrics = useMemo(
    () =>
      calculateBlockMetrics(block, harvests, fertilizations, cashbook, diagnostics, {
        applyLabCorrection: farmerMode === 'profesional',
      }),
    [block, harvests, fertilizations, cashbook, diagnostics, farmerMode]
  );

  const hppBreakdown = useMemo(() => {
    const fertCost = blockCash
      .filter((c) => c.type === 'expense' && (c.category === 'fertilizer' || c.category === 'fertilizer_labor'))
      .reduce((s, c) => s + c.amount_idr, 0);
    const harvestOpCost = blockCash
      .filter((c) => c.type === 'expense' && (c.category === 'harvest_labor' || c.category === 'transport'))
      .reduce((s, c) => s + c.amount_idr, 0);
    const otherCost = blockCash
      .filter((c) => c.type === 'expense' && (c.category === 'pesticide' || c.category === 'maintenance'))
      .reduce((s, c) => s + c.amount_idr, 0);
    const kg = Math.max(1, metrics.totalHarvestWeightKg);
    return {
      fertPerKg: Math.round(fertCost / kg),
      harvestOpPerKg: Math.round(harvestOpCost / kg),
      otherPerKg: Math.round(otherCost / kg),
    };
  }, [blockCash, metrics.totalHarvestWeightKg]);

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(expAmount);
    if (!expDesc.trim()) {
      setExpError('Isi keterangan pengeluaran terlebih dahulu.');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setExpError('Nominal pengeluaran harus lebih dari Rp 0.');
      return;
    }
    onAddCashEntry({
      block_id: block.id,
      date: expDate,
      type: 'expense',
      category: expCategory,
      description: expDesc.trim(),
      amount_idr: Math.round(amountNum),
    });
    setExpDesc('');
    setExpAmount('');
    setExpError('');
    setShowExpenseForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F172A]">Panen &amp; Buku Kas</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {block.farmer_name} · {block.block_name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowExpenseForm((v) => !v)}
            className="min-h-[48px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-[#0F172A] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Catat Pengeluaran</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickHarvest}
            className="min-h-[48px] px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Catat Panen Cepat</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-bold text-slate-600 uppercase">Total Berat TBS</div>
          <div className="text-2xl font-extrabold text-[#0F172A] mt-1 tabular-nums">
            {metrics.totalHarvestWeightKg.toLocaleString('id-ID')} kg
          </div>
          <div className="text-xs text-slate-600 mt-1 tabular-nums">
            BJR rata-rata: <span className="font-bold">{metrics.weightedAvgBjr.toFixed(2)} kg/jjg</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-bold text-slate-600 uppercase">Total Pemasukan</div>
          <div className="text-2xl font-extrabold text-[#2D6A4F] mt-1 tabular-nums">
            {formatIdr(metrics.totalIncomeIdr)}
          </div>
          <div className="text-xs text-slate-600 mt-1 tabular-nums">
            {blockHarvests.length} kali transaksi panen
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-bold text-slate-600 uppercase">Total Pengeluaran</div>
          <div className="text-2xl font-extrabold text-[#9B2226] mt-1 tabular-nums">
            {formatIdr(metrics.totalExpenseIdr)}
          </div>
          <div className="text-xs text-slate-600 mt-1 tabular-nums">
            Pupuk, upah, perawatan &amp; langsir
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-bold text-slate-600 uppercase">HPP per kg TBS</div>
          <div className="text-2xl font-extrabold text-[#1B4332] mt-1 tabular-nums">
            {formatIdr(metrics.hppPerKgTbsIdr)}/kg
          </div>
          <div className="text-xs text-slate-600 mt-1 tabular-nums">
            Arus Kas Bersih: <span className="font-bold">{formatIdr(metrics.netCashflowIdr)}</span>
          </div>
        </div>
      </section>

      {/* Mode Profesional: Rincian HPP per kg TBS */}
      {farmerMode === 'profesional' && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-base font-bold text-[#0F172A]">
            Rincian Struktur HPP per kg TBS (Mode Profesional)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
            <div className="p-3.5 rounded-xl bg-[#F8FAFC]">
              <div className="text-xs text-slate-600">Komponen Pupuk &amp; Tabur</div>
              <div className="text-lg font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatIdr(hppBreakdown.fertPerKg)} / kg TBS
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC]">
              <div className="text-xs text-slate-600">Upah Panen &amp; Langsir</div>
              <div className="text-lg font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatIdr(hppBreakdown.harvestOpPerKg)} / kg TBS
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC]">
              <div className="text-xs text-slate-600">Perawatan &amp; Pengendalian OPT</div>
              <div className="text-lg font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatIdr(hppBreakdown.otherPerKg)} / kg TBS
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Manual Expense Form */}
      {showExpenseForm && (
        <form
          onSubmit={handleSaveExpense}
          className="bg-white rounded-2xl border-[1.5px] border-[#1B4332] p-5 space-y-4"
        >
          <h2 className="text-base font-bold text-[#0F172A]">Tambah Pengeluaran Manual Kebun</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="exp-date" className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal
              </label>
              <input
                id="exp-date"
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                required
                className="w-full min-h-[48px] px-3 py-2 rounded-xl border-[1.5px] border-[#CBD5E1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="exp-category" className="block text-xs font-bold text-slate-700 mb-1">
                Kategori Biaya
              </label>
              <select
                id="exp-category"
                value={expCategory}
                onChange={(e) =>
                  setExpCategory(e.target.value as Exclude<CashbookCategory, 'harvest'>)
                }
                className="w-full min-h-[48px] px-3 py-2 rounded-xl border-[1.5px] border-[#CBD5E1] text-sm font-medium bg-white"
              >
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exp-desc" className="block text-xs font-bold text-slate-700 mb-1">
                Keterangan
              </label>
              <input
                id="exp-desc"
                type="text"
                placeholder="Mis. Upah panen & langsir"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                required
                className="w-full min-h-[48px] px-3 py-2 rounded-xl border-[1.5px] border-[#CBD5E1] text-sm"
              />
            </div>
            <div>
              <label htmlFor="exp-amount" className="block text-xs font-bold text-slate-700 mb-1">
                Nominal (Rp)
              </label>
              <input
                id="exp-amount"
                type="number"
                min={1000}
                step={1000}
                placeholder="500000"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                required
                className="w-full min-h-[48px] px-3 py-2 rounded-xl border-[1.5px] border-[#CBD5E1] text-sm font-semibold tabular-nums"
              />
            </div>
          </div>

          {expError && (
            <div role="alert" className="p-3 rounded-xl bg-[#FDECEC] text-[#9B2226] text-sm font-semibold">
              {expError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowExpenseForm(false)}
              className="min-h-[48px] px-4 py-2 rounded-xl border-[1.5px] border-[#CBD5E1] text-sm font-semibold text-slate-700"
            >
              Tutup
            </button>
            <button
              type="submit"
              className="min-h-[48px] px-5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-bold"
            >
              Simpan Pengeluaran
            </button>
          </div>
        </form>
      )}

      {/* Two-Column Split: Harvest History & Cashbook */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Harvest History */}
        <section className="bg-white rounded-2xl border-[1.5px] border-[#CBD5E1] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F172A]">Riwayat Panen TBS</h2>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {blockHarvests.length} catatan
            </span>
          </div>
          {blockHarvests.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-600">
              Belum ada riwayat panen. Tekan &ldquo;Catat Panen Cepat&rdquo; untuk memulai.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {blockHarvests.map((h) => (
                <div key={h.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                      {h.total_weight_kg.toLocaleString('id-ID')} kg · {h.bunches_count} janjang
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      {h.date} · BJR {h.bjr.toFixed(2)} kg ·{' '}
                      {h.rotation_days !== null ? `Rotasi ${h.rotation_days} hr` : 'Panen awal'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-extrabold text-[#2D6A4F] tabular-nums">
                      {formatIdr(h.gross_revenue_idr)}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      @ {formatIdr(h.price_per_kg_idr)}/kg
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Cashbook Ledger */}
        <section className="bg-white rounded-2xl border-[1.5px] border-[#CBD5E1] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F172A]">Buku Kas Terstruktur</h2>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {blockCash.length} transaksi
            </span>
          </div>
          {blockCash.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-600">
              Belum ada transaksi kas pada blok ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[480px] overflow-y-auto">
              {blockCash.map((c) => (
                <div key={c.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {c.type === 'income' ? (
                      <ArrowUpRight className="w-5 h-5 text-[#2D6A4F] mt-0.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="w-5 h-5 text-[#9B2226] mt-0.5 shrink-0" aria-hidden="true" />
                    )}
                    <div>
                      <div className="text-sm font-semibold text-[#0F172A]">{c.description}</div>
                      <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                        {c.date} · {c.category === 'harvest' ? 'Panen TBS' : EXPENSE_CATEGORY_LABELS[c.category]}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`text-sm font-extrabold tabular-nums shrink-0 ${
                      c.type === 'income' ? 'text-[#2D6A4F]' : 'text-[#9B2226]'
                    }`}
                  >
                    {c.type === 'income' ? '+' : '-'} {formatIdr(c.amount_idr)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
