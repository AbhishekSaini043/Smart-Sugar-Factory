import { useEffect, useState } from 'react';
import { Download, FileBarChart2, ShieldCheck } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ErrorAlert, Spinner } from '../components/UI';
import { formatAcres, formatDateTimeIST, formatINR, formatTonnes } from '../utils/format';

interface FarmerSupplyRow {
  farmerId: string;
  farmerCode: string;
  fullName: string;
  villageName: string;
  landAreaAcres: number;
  variety: string;
  deliveryCount: number;
  totalTonnes: number;
  totalPayable: number;
  totalPaid: number;
  pendingBalance: number;
}

interface AuditLogRow {
  id: string;
  userEmail: string | null;
  userRole: string | null;
  actorType: string;
  action: string;
  entityType: string;
  createdAt: string;
}

export default function ReportsPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'summary' | 'audit'>('summary');
  const [rows, setRows] = useState<FarmerSupplyRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    if (tab === 'summary') {
      apiRequest<{ data: FarmerSupplyRow[] }>('/reports/farmer-supply')
        .then((r) => setRows(r.data))
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load report'))
        .finally(() => setLoading(false));
    } else {
      apiRequest<{ data: AuditLogRow[] }>('/reports/audit-logs')
        .then((r) => setLogs(r.data))
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load audit logs'))
        .finally(() => setLoading(false));
    }
  }, [tab]);

  const handleExport = async (type: 'farmers' | 'supply' | 'payments') => {
    try {
      await downloadProtectedFile(`/reports/export?type=${type}`, `${type}-report.csv`);
      showToast(`Exported ${type}-report.csv`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-cane-950 flex items-center gap-2">
            <FileBarChart2 className="h-6 w-6 text-cane-700" />
            Reports & Audit Logs
          </h1>
          <p className="text-sm text-slate-500">Formula-safe CSV exports and real-time farmer supply/payment summaries</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => handleExport('farmers')} className="btn-secondary">
            <Download className="h-4 w-4" /> Farmers CSV
          </button>
          <button onClick={() => handleExport('supply')} className="btn-secondary">
            <Download className="h-4 w-4" /> Supply CSV
          </button>
          <button onClick={() => handleExport('payments')} className="btn-secondary">
            <Download className="h-4 w-4" /> Payments CSV
          </button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('summary')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition ${
            tab === 'summary' ? 'border-cane-700 text-cane-900' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Farmer-wise Supply & Payments
        </button>
        {hasPermission('audit:read') && (
          <button
            onClick={() => setTab('audit')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition flex items-center gap-1.5 ${
              tab === 'audit' ? 'border-cane-700 text-cane-900' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ShieldCheck className="h-4 w-4" /> Security & AI Audit Logs
          </button>
        )}
      </div>

      {error && <ErrorAlert message={error} />}

      <div className="card overflow-hidden">
        {loading ? <Spinner /> : tab === 'summary' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-cane-50/70 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Farmer</th>
                  <th className="px-4 py-3">Village</th>
                  <th className="px-4 py-3">Land</th>
                  <th className="px-4 py-3">Deliveries</th>
                  <th className="px-4 py-3">Total Supplied</th>
                  <th className="px-4 py-3">Payable</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.farmerId} className="hover:bg-cane-50/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.fullName}</p>
                      <p className="text-xs font-mono text-cane-800">{r.farmerCode}</p>
                    </td>
                    <td className="px-4 py-3">{r.villageName}</td>
                    <td className="px-4 py-3">{formatAcres(r.landAreaAcres)}</td>
                    <td className="px-4 py-3">{r.deliveryCount}</td>
                    <td className="px-4 py-3 font-semibold text-cane-800">{formatTonnes(r.totalTonnes)}</td>
                    <td className="px-4 py-3">{formatINR(r.totalPayable)}</td>
                    <td className="px-4 py-3 text-cane-800">{formatINR(r.totalPaid)}</td>
                    <td className="px-4 py-3 font-semibold text-amber-800">{formatINR(r.pendingBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-cane-50/70 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Timestamp (IST)</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{formatDateTimeIST(l.createdAt)}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{l.actorType}</td>
                    <td className="px-4 py-2.5 text-xs">{l.userEmail ?? '-'}</td>
                    <td className="px-4 py-2.5 text-xs">{l.userRole ?? '-'}</td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-cane-900">{l.action}</td>
                    <td className="px-4 py-2.5 text-xs">{l.entityType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
