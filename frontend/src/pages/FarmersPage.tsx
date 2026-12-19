import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Eye, Pencil, Trash2, ArrowUpDown } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ErrorAlert, Modal, Pagination, Spinner, StatusBadge } from '../components/UI';
import type { Farmer, PaginationMeta, Village } from '../types';
import { formatAcres, formatDateIST } from '../utils/format';

const EMPTY_FORM = {
  fullName: '',
  fatherName: '',
  mobileNumber: '',
  address: '',
  villageName: 'Kopargaon',
  taluka: 'Kopargaon',
  district: 'Ahilyanagar',
  state: 'Maharashtra',
  pinCode: '423601',
  aadhaarNumber: '',
  bankAccountNumber: '',
  bankName: '',
  bankIfsc: '',
  landAreaAcres: '',
  sugarcaneVariety: 'Co-86032',
  status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED',
  notes: '',
};

export default function FarmersPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [villages, setVillages] = useState<Village[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [villageFilter, setVillageFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('fullName');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Farmer | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadFarmers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '20',
        sortBy,
        sortOrder,
        ...(search ? { search } : {}),
        ...(villageFilter ? { village: villageFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await apiRequest<{ data: Farmer[]; pagination: PaginationMeta }>(`/farmers?${qs.toString()}`);
      setFarmers(res.data);
      setMeta(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load farmers');
    } finally {
      setLoading(false);
    }
  }, [page, search, villageFilter, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    void loadFarmers();
  }, [loadFarmers]);

  useEffect(() => {
    apiRequest<{ data: Village[] }>('/settings/villages')
      .then((r) => setVillages(r.data))
      .catch(() => undefined);
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (f: Farmer) => {
    setEditing(f);
    setForm({
      fullName: f.fullName,
      fatherName: f.fatherName,
      mobileNumber: f.mobileNumber,
      address: f.address,
      villageName: f.villageName,
      taluka: f.taluka,
      district: f.district,
      state: f.state,
      pinCode: f.pinCode,
      aadhaarNumber: '',
      bankAccountNumber: '',
      bankName: f.bankName ?? '',
      bankIfsc: f.bankIfsc ?? '',
      landAreaAcres: String(f.landAreaAcres),
      sugarcaneVariety: f.sugarcaneVariety,
      status: f.status,
      notes: f.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        landAreaAcres: Number(form.landAreaAcres),
        ...(form.aadhaarNumber ? { aadhaarNumber: form.aadhaarNumber } : {}),
        ...(form.bankAccountNumber ? { bankAccountNumber: form.bankAccountNumber } : {}),
      };
      if (editing) {
        await apiRequest(`/farmers/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Farmer record updated', 'success');
      } else {
        await apiRequest('/farmers', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Farmer registered successfully', 'success');
      }
      setModalOpen(false);
      void loadFarmers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (f: Farmer) => {
    if (!window.confirm(`Soft-delete farmer ${f.fullName} (${f.farmerCode})? Financial history will be preserved.`)) {
      return;
    }
    try {
      await apiRequest(`/farmers/${f.id}`, { method: 'DELETE' });
      showToast('Farmer soft-deleted (history preserved)', 'success');
      void loadFarmers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const toggleSort = (field: string) => {
    if (sortBy === field) setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-cane-950">Farmer Management</h1>
          <p className="text-sm text-slate-500">Registered sugarcane growers sorted alphabetically by default</p>
        </div>
        {hasPermission('farmers:write') && (
          <button onClick={openCreate} className="btn-primary">
            <Plus className="h-4 w-4" />
            Register Farmer
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search name, code, mobile, village..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="input-field pl-9"
          />
        </div>
        <select
          value={villageFilter}
          onChange={(e) => {
            setPage(1);
            setVillageFilter(e.target.value);
          }}
          className="input-field"
        >
          <option value="">All Villages</option>
          {villages.map((v) => (
            <option key={v.id} value={v.name}>
              {v.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="input-field"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
        <select
          value={`${sortBy}:${sortOrder}`}
          onChange={(e) => {
            const [f, o] = e.target.value.split(':');
            setSortBy(f);
            setSortOrder(o as 'asc' | 'desc');
          }}
          className="input-field"
        >
          <option value="fullName:asc">Name (A → Z)</option>
          <option value="fullName:desc">Name (Z → A)</option>
          <option value="landAreaAcres:desc">Land Area (High → Low)</option>
          <option value="villageName:asc">Village (A → Z)</option>
          <option value="registrationDate:desc">Newest Registered</option>
        </select>
      </div>

      {error && <ErrorAlert message={error} />}

      <div className="card overflow-hidden">
        {loading ? (
          <Spinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-cane-50/70 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('fullName')}>
                    <span className="inline-flex items-center gap-1">Farmer Name <ArrowUpDown className="h-3 w-3" /></span>
                  </th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Village</th>
                  <th className="px-4 py-3">Land</th>
                  <th className="px-4 py-3">Variety</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {farmers.map((f) => (
                  <tr key={f.id} className="hover:bg-cane-50/40 transition">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-cane-800">{f.farmerCode}</td>
                    <td className="px-4 py-3">
                      <Link to={`/farmers/${f.id}`} className="font-semibold text-slate-900 hover:text-cane-800">
                        {f.fullName}
                      </Link>
                      <p className="text-xs text-slate-500">S/o {f.fatherName}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{f.mobileNumber}</td>
                    <td className="px-4 py-3 text-slate-700">{f.villageName}</td>
                    <td className="px-4 py-3 font-medium">{formatAcres(f.landAreaAcres)}</td>
                    <td className="px-4 py-3 text-slate-600">{f.sugarcaneVariety}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{formatDateIST(f.registrationDate)}</td>
                    <td className="px-4 py-3"><StatusBadge status={f.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link to={`/farmers/${f.id}`} className="rounded-lg p-1.5 text-cane-800 hover:bg-cane-100" title="View Profile">
                          <Eye className="h-4 w-4" />
                        </Link>
                        {hasPermission('farmers:write') && (
                          <button onClick={() => openEdit(f)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" title="Edit">
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {hasPermission('farmers:delete') && (
                          <button onClick={() => handleDelete(f)} className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" title="Soft Delete">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {farmers.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                      No farmers found matching your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPageChange={setPage} />
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? `Edit Farmer (${editing.farmerCode})` : 'Register New Farmer'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label-text">Full Name *</label>
              <input required className="input-field" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Father&apos;s Name *</label>
              <input required className="input-field" value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Mobile Number *</label>
              <input required className="input-field" value={form.mobileNumber} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Village *</label>
              <input required className="input-field" list="village-options" value={form.villageName} onChange={(e) => setForm({ ...form, villageName: e.target.value })} />
              <datalist id="village-options">
                {villages.map((v) => <option key={v.id} value={v.name} />)}
              </datalist>
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Address *</label>
              <input required className="input-field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Taluka</label>
              <input className="input-field" value={form.taluka} onChange={(e) => setForm({ ...form, taluka: e.target.value })} />
            </div>
            <div>
              <label className="label-text">District</label>
              <input className="input-field" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} />
            </div>
            <div>
              <label className="label-text">State</label>
              <input className="input-field" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </div>
            <div>
              <label className="label-text">PIN Code *</label>
              <input required pattern="\d{6}" className="input-field" value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Land Area (Acres) *</label>
              <input required type="number" step="0.01" min="0.01" className="input-field" value={form.landAreaAcres} onChange={(e) => setForm({ ...form, landAreaAcres: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Sugarcane Variety *</label>
              <input required className="input-field" value={form.sugarcaneVariety} onChange={(e) => setForm({ ...form, sugarcaneVariety: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Aadhaar (Optional · Encrypted)</label>
              <input pattern="\d{12}" placeholder="12 synthetic digits" className="input-field" value={form.aadhaarNumber} onChange={(e) => setForm({ ...form, aadhaarNumber: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Bank Account (Optional · Encrypted)</label>
              <input placeholder="Account number" className="input-field" value={form.bankAccountNumber} onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Bank Name</label>
              <input className="input-field" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Status</label>
              <select className="input-field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' })}>
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Farmer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
