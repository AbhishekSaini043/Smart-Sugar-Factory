import { useEffect, useState, type FormEvent } from 'react';
import { Settings, MapPin, Plus, Save } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Spinner } from '../components/UI';
import type { FactorySettings, Village } from '../types';

export default function SettingsPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const canEdit = hasPermission('settings:write');

  const [settings, setSettings] = useState<FactorySettings | null>(null);
  const [villages, setVillages] = useState<Village[]>([]);
  const [newVillage, setNewVillage] = useState({ name: '', pinCode: '423601' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest<{ data: FactorySettings }>('/settings'),
      apiRequest<{ data: Village[] }>('/settings/villages'),
    ])
      .then(([sRes, vRes]) => {
        setSettings(sRes.data);
        setVillages(vRes.data);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ data: FactorySettings }>('/settings', {
        method: 'PUT',
        body: JSON.stringify({
          factoryName: settings.factoryName,
          defaultTaluka: settings.defaultTaluka,
          defaultDistrict: settings.defaultDistrict,
          defaultState: settings.defaultState,
          defaultPinCode: settings.defaultPinCode,
          country: settings.country,
          currency: settings.currency,
          timezone: settings.timezone,
          defaultRatePerTonne: Number(settings.defaultRatePerTonne),
          contactPhone: settings.contactPhone ?? '',
          contactEmail: settings.contactEmail ?? '',
        }),
      });
      setSettings(res.data);
      showToast('Factory settings updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddVillage = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ data: Village }>('/settings/villages', {
        method: 'POST',
        body: JSON.stringify(newVillage),
      });
      setVillages((prev) => [...prev, res.data].sort((a, b) => a.name.localeCompare(b.name)));
      setNewVillage({ name: '', pinCode: settings?.defaultPinCode ?? '423601' });
      showToast('Village added', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add village', 'error');
    }
  };

  if (loading || !settings) return <Spinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-cane-950 flex items-center gap-2">
          <Settings className="h-6 w-6 text-cane-700" />
          Administration Settings
        </h1>
        <p className="text-sm text-slate-500">Configure default geographical region, currency, timezone, and sugarcane rate</p>
      </div>

      <form onSubmit={handleSave} className="card p-6 space-y-4">
        <h2 className="text-base font-semibold text-cane-950">Factory & Regional Configuration</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="label-text">Factory Name</label>
            <input disabled={!canEdit} className="input-field" value={settings.factoryName} onChange={(e) => setSettings({ ...settings, factoryName: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Default Rate per Tonne (INR)</label>
            <input disabled={!canEdit} type="number" step="0.01" className="input-field" value={settings.defaultRatePerTonne} onChange={(e) => setSettings({ ...settings, defaultRatePerTonne: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label-text">Default Taluka</label>
            <input disabled={!canEdit} className="input-field" value={settings.defaultTaluka} onChange={(e) => setSettings({ ...settings, defaultTaluka: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Default District</label>
            <input disabled={!canEdit} className="input-field" value={settings.defaultDistrict} onChange={(e) => setSettings({ ...settings, defaultDistrict: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Default State</label>
            <input disabled={!canEdit} className="input-field" value={settings.defaultState} onChange={(e) => setSettings({ ...settings, defaultState: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Default PIN Code</label>
            <input disabled={!canEdit} pattern="\d{6}" className="input-field" value={settings.defaultPinCode} onChange={(e) => setSettings({ ...settings, defaultPinCode: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Currency</label>
            <input disabled={!canEdit} className="input-field" value={settings.currency} onChange={(e) => setSettings({ ...settings, currency: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Timezone</label>
            <input disabled={!canEdit} className="input-field" value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} />
          </div>
        </div>
        {canEdit && (
          <div className="pt-3 border-t border-slate-100 flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        )}
      </form>

      <div className="card p-6 space-y-4">
        <h2 className="text-base font-semibold text-cane-950 flex items-center gap-2">
          <MapPin className="h-4 w-4 text-cane-700" />
          Configured Villages ({villages.length})
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {villages.map((v) => (
            <div key={v.id} className="rounded-lg border border-cane-200/70 bg-cane-50/50 px-3 py-2 text-xs">
              <p className="font-semibold text-cane-950">{v.name}</p>
              <p className="text-slate-500">{v.taluka} · {v.pinCode}</p>
            </div>
          ))}
        </div>
        {canEdit && (
          <form onSubmit={handleAddVillage} className="flex flex-wrap gap-3 pt-3 border-t border-slate-100">
            <input required placeholder="Village name" className="input-field max-w-xs" value={newVillage.name} onChange={(e) => setNewVillage({ ...newVillage, name: e.target.value })} />
            <input required pattern="\d{6}" placeholder="PIN code" className="input-field max-w-[140px]" value={newVillage.pinCode} onChange={(e) => setNewVillage({ ...newVillage, pinCode: e.target.value })} />
            <button type="submit" className="btn-secondary">
              <Plus className="h-4 w-4" /> Add Village
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
