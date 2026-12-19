import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Scale, Search } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ErrorAlert, Modal, Pagination, Spinner } from '../components/UI';
import type { Farmer, PaginationMeta, WeighmentRecord } from '../types';
import { formatDateTimeIST, formatTonnes } from '../utils/format';

export default function WeighmentsPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const [records, setRecords] = useState<WeighmentRecord[]>([]);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    farmerId: '',
    vehicleNumber: '',
    grossWeightTonnes: '',
    tareWeightTonnes: '',
    weighmentDate: new Date().toISOString().slice(0, 10),
    weighbridgeRef: 'WB-KPG-01',
    notes: '',
  });

  const gross = Number(form.grossWeightTonnes || 0);
  const tare = Number(form.tareWeightTonnes || 0);
  const computedNet = gross - tare;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '20', ...(search ? { search } : {}) });
      const res = await apiRequest<{ data: WeighmentRecord[]; pagination: PaginationMeta }>(`/weighments?${qs.toString()}`);
      setRecords(res.data);
      setMeta(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load weighments');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    apiRequest<{ data: Farmer[] }>('/farmers?limit=100')
      .then((r) => setFarmers(r.data))
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (computedNet < 0) {
      showToast('Net weight cannot be negative. Gross weight must be >= Tare weight.', 'error');
      return;
    }
    try {
      await apiRequest('/weighments', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          grossWeightTonnes: gross,
          tareWeightTonnes: tare,
        }),
      });
      showToast('Weighment record saved', 'success');
      setModalOpen(false);
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save weighment', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-cane-950 flex items-center gap-2">
            <Scale className="h-6 w-6 text-cane-700" />
            Weighment Records
          </h1>
          <p className="text-sm text-slate-500">Formula validated server-side: Net Weight = Gross Weight − Tare Weight</p>
        </div>
        {hasPermission('weighment:write') && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            New Weighment
          </button>
        )}
      </div>

      <div className="card p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search weighment code, vehicle, farmer, bridge..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
            className="input-field pl-9"
          />
        </div>
      </div>

      {error && <ErrorAlert message={error} />}

      <div className="card overflow-hidden">
        {loading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-cane-50/70 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Weighment ID</th>
                  <th className="px-4 py-3">Farmer</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Gross Weight</th>
                  <th className="px-4 py-3">Tare Weight</th>
                  <th className="px-4 py-3">Net Weight</th>
                  <th className="px-4 py-3">Date & Time (IST)</th>
                  <th className="px-4 py-3">Weighbridge Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-cane-50/40">
                    <td className="px-4 py-3 font-mono text-xs text-cane-800">{r.weighmentCode}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.farmerName}</p>
                      <p className="text-xs text-slate-500">{r.farmerCode} · {r.villageName}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{r.vehicleNumber}</td>
                    <td className="px-4 py-3">{formatTonnes(r.grossWeightTonnes)}</td>
                    <td className="px-4 py-3">{formatTonnes(r.tareWeightTonnes)}</td>
                    <td className="px-4 py-3 font-bold text-cane-800">{formatTonnes(r.netWeightTonnes)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatDateTimeIST(r.weighmentDate)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{r.weighbridgeRef}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPageChange={setPage} />
      </div>

      <Modal open={modalOpen} title="Add Weighment Record" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label-text">Farmer *</label>
              <select required className="input-field" value={form.farmerId} onChange={(e) => setForm({ ...form, farmerId: e.target.value })}>
                <option value="">Select farmer...</option>
                {farmers.map((f) => <option key={f.id} value={f.id}>{f.fullName} ({f.farmerCode})</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Vehicle Number *</label>
              <input required placeholder="MH-17-T-1234" className="input-field" value={form.vehicleNumber} onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Weighbridge Reference *</label>
              <input required className="input-field" value={form.weighbridgeRef} onChange={(e) => setForm({ ...form, weighbridgeRef: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Gross Weight (MT) *</label>
              <input required type="number" step="0.001" min="0.001" className="input-field" value={form.grossWeightTonnes} onChange={(e) => setForm({ ...form, grossWeightTonnes: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Tare Weight (MT) *</label>
              <input required type="number" step="0.001" min="0" className="input-field" value={form.tareWeightTonnes} onChange={(e) => setForm({ ...form, tareWeightTonnes: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Weighment Date *</label>
              <input required type="date" className="input-field" value={form.weighmentDate} onChange={(e) => setForm({ ...form, weighmentDate: e.target.value })} />
            </div>
            <div className={`rounded-lg border p-3 ${computedNet < 0 ? 'bg-red-50 border-red-200 text-red-800' : 'bg-cane-50 border-cane-200 text-cane-900'}`}>
              <p className="text-[11px] font-semibold uppercase">Calculated Net Weight</p>
              <p className="text-lg font-bold">{formatTonnes(computedNet)}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={computedNet < 0} className="btn-primary">Save Weighment</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
