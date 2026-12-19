import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Sprout } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ErrorAlert, Modal, Spinner, StatusBadge } from '../components/UI';
import type { CropSeason, Farmer, FarmerLand } from '../types';
import { formatAcres, formatDateIST, formatINR } from '../utils/format';

export default function LandsPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const [lands, setLands] = useState<FarmerLand[]>([]);
  const [seasons, setSeasons] = useState<CropSeason[]>([]);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    farmerId: '',
    surveyNumber: '',
    areaAcres: '',
    soilType: 'Medium Black (Regur)',
    irrigationType: 'Drip Irrigation',
    sugarcaneVariety: 'Co-86032',
    plantationDate: '',
    expectedHarvestDate: '',
    status: 'ACTIVE' as 'ACTIVE' | 'FALLOW' | 'HARVESTED',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [landRes, seasonRes] = await Promise.all([
        apiRequest<{ data: FarmerLand[] }>('/lands'),
        apiRequest<{ data: CropSeason[] }>('/lands/seasons'),
      ]);
      setLands(landRes.data);
      setSeasons(seasonRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load land & crop data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    apiRequest<{ data: Farmer[] }>('/farmers?limit=100')
      .then((r) => setFarmers(r.data))
      .catch(() => undefined);
  }, [loadData]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/lands', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          areaAcres: Number(form.areaAcres),
          plantationDate: form.plantationDate || null,
          expectedHarvestDate: form.expectedHarvestDate || null,
        }),
      });
      showToast('Land plot added successfully', 'success');
      setModalOpen(false);
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save land plot', 'error');
    }
  };

  if (loading) return <Spinner />;
  if (error) return <ErrorAlert message={error} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-cane-950 flex items-center gap-2">
            <Sprout className="h-6 w-6 text-cane-700" />
            Land & Crop Management
          </h1>
          <p className="text-sm text-slate-500">Agricultural plots, soil, irrigation, sugarcane varieties, and crushing seasons</p>
        </div>
        {hasPermission('lands:write') && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            Add Land Plot
          </button>
        )}
      </div>

      {/* Crop Seasons */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {seasons.map((s) => (
          <div key={s.id} className="card p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-cane-800">{s.code}</span>
              <StatusBadge status={s.status} />
            </div>
            <h3 className="font-semibold text-slate-900">{s.name}</h3>
            <p className="text-xs text-slate-500">
              {formatDateIST(s.startDate)} → {formatDateIST(s.endDate)}
            </p>
            <p className="text-sm font-bold text-cane-800">Base Rate: {formatINR(s.baseRatePerTonne)} / MT</p>
          </div>
        ))}
      </div>

      {/* Land Plots Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-cane-50/70 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Farmer</th>
                <th className="px-4 py-3">Survey / Gat #</th>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3">Soil Type</th>
                <th className="px-4 py-3">Irrigation</th>
                <th className="px-4 py-3">Variety</th>
                <th className="px-4 py-3">Season</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lands.map((l) => (
                <tr key={l.id} className="hover:bg-cane-50/40">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{l.farmerName}</p>
                    <p className="text-xs text-slate-500">{l.farmerCode} · {l.villageName}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{l.surveyNumber}</td>
                  <td className="px-4 py-3 font-medium">{formatAcres(l.areaAcres)}</td>
                  <td className="px-4 py-3">{l.soilType}</td>
                  <td className="px-4 py-3">{l.irrigationType}</td>
                  <td className="px-4 py-3">{l.sugarcaneVariety}</td>
                  <td className="px-4 py-3 text-xs">{l.seasonCode ?? '-'}</td>
                  <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} title="Add Farmer Land Plot" onClose={() => setModalOpen(false)}>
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
              <label className="label-text">Survey / Gat Number *</label>
              <input required className="input-field" value={form.surveyNumber} onChange={(e) => setForm({ ...form, surveyNumber: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Area (Acres) *</label>
              <input required type="number" step="0.01" min="0.01" className="input-field" value={form.areaAcres} onChange={(e) => setForm({ ...form, areaAcres: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Soil Type *</label>
              <input required className="input-field" value={form.soilType} onChange={(e) => setForm({ ...form, soilType: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Irrigation Type *</label>
              <input required className="input-field" value={form.irrigationType} onChange={(e) => setForm({ ...form, irrigationType: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Sugarcane Variety *</label>
              <input required className="input-field" value={form.sugarcaneVariety} onChange={(e) => setForm({ ...form, sugarcaneVariety: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Status</label>
              <select className="input-field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'ACTIVE' | 'FALLOW' | 'HARVESTED' })}>
                <option value="ACTIVE">ACTIVE</option>
                <option value="HARVESTED">HARVESTED</option>
                <option value="FALLOW">FALLOW</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Plot</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
