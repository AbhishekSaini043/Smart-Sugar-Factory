import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Search, Truck } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ErrorAlert, Modal, Pagination, Spinner, StatusBadge } from '../components/UI';
import type { Farmer, PaginationMeta, SupplyRecord, Village } from '../types';
import { formatDateIST, formatTonnes } from '../utils/format';

export default function SupplyPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const [records, setRecords] = useState<SupplyRecord[]>([]);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [villages, setVillages] = useState<Village[]>([]);
  const [totals, setTotals] = useState({ totalWeightTonnes: 0, deliveryCount: 0 });
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [village, setVillage] = useState('');
  const [season, setSeason] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    farmerId: '',
    deliveryDate: new Date().toISOString().slice(0, 10),
    vehicleNumber: '',
    sugarcaneVariety: 'Co-86032',
    netWeightTonnes: '',
    qualityGrade: 'A' as 'A' | 'B' | 'C',
    brixPercent: '',
    seasonLabel: '2026-27',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '20',
        ...(search ? { search } : {}),
        ...(village ? { village } : {}),
        ...(season ? { season } : {}),
      });
      const res = await apiRequest<{
        data: SupplyRecord[];
        totals: { totalWeightTonnes: number; deliveryCount: number };
        pagination: PaginationMeta;
      }>(`/supply?${qs.toString()}`);
      setRecords(res.data);
      setTotals(res.totals);
      setMeta(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load deliveries');
    } finally {
      setLoading(false);
    }
  }, [page, search, village, season]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    apiRequest<{ data: Farmer[] }>('/farmers?limit=100')
      .then((r) => setFarmers(r.data))
      .catch(() => undefined);
    apiRequest<{ data: Village[] }>('/settings/villages')
      .then((r) => setVillages(r.data))
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/supply', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          netWeightTonnes: Number(form.netWeightTonnes),
          brixPercent: form.brixPercent ? Number(form.brixPercent) : null,
        }),
      });
      showToast('Sugarcane delivery recorded', 'success');
      setModalOpen(false);
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save delivery', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-cane-950 flex items-center gap-2">
            <Truck className="h-6 w-6 text-cane-700" />
            Sugarcane Supply Management
          </h1>
          <p className="text-sm text-slate-500">
            Total Supplied: <strong className="text-cane-800">{formatTonnes(totals.totalWeightTonnes)}</strong> across{' '}
            <strong>{totals.deliveryCount}</strong> deliveries
          </p>
        </div>
        {hasPermission('supply:write') && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            Record Delivery
          </button>
        )}
      </div>

      <div className="card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search farmer, receipt, vehicle..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
            className="input-field pl-9"
          />
        </div>
        <select value={village} onChange={(e) => { setPage(1); setVillage(e.target.value); }} className="input-field">
          <option value="">All Villages</option>
          {villages.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
        </select>
        <select value={season} onChange={(e) => { setPage(1); setSeason(e.target.value); }} className="input-field">
          <option value="">All Seasons</option>
          <option value="2026-27">2026-27</option>
          <option value="2025-26">2025-26</option>
        </select>
      </div>

      {error && <ErrorAlert message={error} />}

      <div className="card overflow-hidden">
        {loading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-cane-50/70 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Supply ID</th>
                  <th className="px-4 py-3">Farmer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Variety</th>
                  <th className="px-4 py-3">Net Weight</th>
                  <th className="px-4 py-3">Grade / Brix</th>
                  <th className="px-4 py-3">Season</th>
                  <th className="px-4 py-3">Receipt #</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-cane-50/40">
                    <td className="px-4 py-3 font-mono text-xs text-cane-800">{r.supplyCode}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.farmerName}</p>
                      <p className="text-xs text-slate-500">{r.farmerCode} · {r.villageName}</p>
                    </td>
                    <td className="px-4 py-3">{formatDateIST(r.deliveryDate)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{r.vehicleNumber}</td>
                    <td className="px-4 py-3">{r.sugarcaneVariety}</td>
                    <td className="px-4 py-3 font-bold text-cane-800">{formatTonnes(r.netWeightTonnes)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={r.qualityGrade} />
                        {r.brixPercent && <span className="text-xs text-slate-500">{r.brixPercent}%</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">{r.seasonLabel}</td>
                    <td className="px-4 py-3 font-mono text-xs">{r.receiptNumber}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPageChange={setPage} />
      </div>

      <Modal open={modalOpen} title="Record Sugarcane Delivery" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label-text">Farmer *</label>
              <select
                required
                className="input-field"
                value={form.farmerId}
                onChange={(e) => {
                  const selected = farmers.find((f) => f.id === e.target.value);
                  setForm({
                    ...form,
                    farmerId: e.target.value,
                    sugarcaneVariety: selected?.sugarcaneVariety ?? form.sugarcaneVariety,
                  });
                }}
              >
                <option value="">Select farmer...</option>
                {farmers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.fullName} ({f.farmerCode} · {f.villageName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Delivery Date *</label>
              <input required type="date" className="input-field" value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Vehicle Number *</label>
              <input required placeholder="MH-17-T-1234" className="input-field" value={form.vehicleNumber} onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Net Weight (Tonnes) *</label>
              <input required type="number" step="0.001" min="0.001" className="input-field" value={form.netWeightTonnes} onChange={(e) => setForm({ ...form, netWeightTonnes: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Sugarcane Variety *</label>
              <input required className="input-field" value={form.sugarcaneVariety} onChange={(e) => setForm({ ...form, sugarcaneVariety: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Quality Grade</label>
              <select className="input-field" value={form.qualityGrade} onChange={(e) => setForm({ ...form, qualityGrade: e.target.value as 'A' | 'B' | 'C' })}>
                <option value="A">Grade A (High Sugar)</option>
                <option value="B">Grade B (Standard)</option>
                <option value="C">Grade C (Low)</option>
              </select>
            </div>
            <div>
              <label className="label-text">Brix %</label>
              <input type="number" step="0.1" min="0" max="100" className="input-field" value={form.brixPercent} onChange={(e) => setForm({ ...form, brixPercent: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Delivery</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
