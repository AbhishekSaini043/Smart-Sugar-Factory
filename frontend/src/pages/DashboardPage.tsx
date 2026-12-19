import { useEffect, useState } from 'react';
import {
  Users,
  Truck,
  Scale,
  IndianRupee,
  CheckCircle2,
  Clock,
  UserCheck,
  UserPlus,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
} from 'recharts';
import { apiRequest } from '../services/api';
import { ErrorAlert, Spinner, StatCard } from '../components/UI';
import { formatINR, formatTonnes } from '../utils/format';

interface DashboardStatsResponse {
  activeSeason: string;
  currency: string;
  location: string;
  stats: {
    totalRegisteredFarmers: number;
    activeFarmers: number;
    newFarmerRegistrations: number;
    totalSugarcaneSupplied: number;
    totalSugarcaneThisSeason: number;
    totalDeliveries: number;
    totalAmountPayable: number;
    totalAdvancePaid: number;
    totalAmountPaid: number;
    totalPendingPayments: number;
  };
}

interface DashboardChartsResponse {
  monthlySupply: Array<{ month: string; tonnes: number }>;
  farmerWiseSupply: Array<{ farmer: string; tonnes: number }>;
  monthlyPayments: Array<{ month: string; paid: number; pending: number }>;
  paidVsPending: Array<{ name: string; value: number }>;
  villageDistribution: Array<{ village: string; count: number }>;
}

const PIE_COLORS = ['#15803d', '#f59e0b'];

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [charts, setCharts] = useState<DashboardChartsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, chartsRes] = await Promise.all([
        apiRequest<DashboardStatsResponse>('/dashboard/stats'),
        apiRequest<DashboardChartsResponse>('/dashboard/charts'),
      ]);
      setStats(statsRes);
      setCharts(chartsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  if (loading) return <Spinner label="Loading real-time factory metrics from PostgreSQL..." />;
  if (error) return <ErrorAlert message={error} />;
  if (!stats || !charts) return null;

  const s = stats.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-cane-950">Factory Operations Dashboard</h1>
          <p className="text-sm text-slate-500">
            {stats.location} · Active Season: <strong className="text-cane-800">{stats.activeSeason}</strong>
          </p>
        </div>
        <button onClick={loadData} className="btn-secondary">
          <RefreshCw className="h-4 w-4" />
          Refresh Data
        </button>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Total Registered Farmers" value={s.totalRegisteredFarmers} icon={<Users className="h-5 w-5" />} tone="dark" />
        <StatCard label="Total Sugarcane Supplied" value={formatTonnes(s.totalSugarcaneSupplied)} subtext={`${s.totalDeliveries} deliveries`} icon={<Truck className="h-5 w-5" />} tone="green" />
        <StatCard label="Received This Season" value={formatTonnes(s.totalSugarcaneThisSeason)} subtext={`Season ${stats.activeSeason}`} icon={<Scale className="h-5 w-5" />} tone="green" />
        <StatCard label="Total Amount Payable" value={formatINR(s.totalAmountPayable)} icon={<IndianRupee className="h-5 w-5" />} tone="dark" />
        <StatCard label="Total Amount Paid" value={formatINR(s.totalAmountPaid)} subtext={`Advance: ${formatINR(s.totalAdvancePaid)}`} icon={<CheckCircle2 className="h-5 w-5" />} tone="green" />
        <StatCard label="Total Pending Payments" value={formatINR(s.totalPendingPayments)} icon={<Clock className="h-5 w-5" />} tone="amber" />
        <StatCard label="Active Farmers" value={s.activeFarmers} icon={<UserCheck className="h-5 w-5" />} tone="green" />
        <StatCard label="New Registrations (Month)" value={s.newFarmerRegistrations} icon={<UserPlus className="h-5 w-5" />} tone="green" />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="card p-5">
          <h3 className="text-base font-semibold text-cane-950 mb-4">Monthly Sugarcane Supply (MT)</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.monthlySupply}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v: number) => [`${v.toFixed(3)} MT`, 'Supply']} />
                <Line type="monotone" dataKey="tonnes" stroke="#15803d" strokeWidth={3} dot={{ r: 5, fill: '#14532d' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-base font-semibold text-cane-950 mb-4">Farmer-wise Sugarcane Supply (Top 10)</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.farmerWiseSupply} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 12 }} />
                <YAxis dataKey="farmer" type="category" width={115} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => [`${v.toFixed(3)} MT`, 'Supplied']} />
                <Bar dataKey="tonnes" fill="#166534" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-5">
          <h3 className="text-base font-semibold text-cane-950 mb-4">Monthly Payments (INR)</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlyPayments}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Legend />
                <Bar dataKey="paid" name="Paid & Advance" fill="#15803d" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-base font-semibold text-cane-950 mb-4">Paid vs Pending Payments</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.paidVsPending} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={58} outerRadius={92} paddingAngle={3}>
                  {charts.paidVsPending.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-base font-semibold text-cane-950 mb-4">Village-wise Farmer Distribution</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.villageDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="village" tick={{ fontSize: 10 }} angle={-25} textAnchor="end" height={55} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Farmers" fill="#22c55e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
