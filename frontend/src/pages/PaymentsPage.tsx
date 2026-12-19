import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { IndianRupee, Plus, Search, Banknote } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ErrorAlert, Modal, Pagination, Spinner, StatCard, StatusBadge } from '../components/UI';
import type { Farmer, PaginationMeta, PaymentRecord } from '../types';
import { formatDateIST, formatINR, formatTonnes } from '../utils/format';

export default function PaymentsPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [totals, setTotals] = useState({ totalPayable: 0, totalAdvance: 0, totalPaid: 0, totalPending: 0 });
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    farmerId: '',
    sugarcaneQuantity: '',
    ratePerTonne: '3150',
    previousOutstanding: '0',
    advancePayment: '0',
    amountPaid: '0',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMode: 'NEFT',
    notes: '',
  });

  const [txnModal, setTxnModal] = useState<PaymentRecord | null>(null);
  const [txnForm, setTxnForm] = useState({
    transactionType: 'INSTALLMENT',
    amount: '',
    paymentMode: 'NEFT',
    referenceNumber: '',
    remarks: '',
  });

  const qty = Number(form.sugarcaneQuantity || 0);
  const rate = Number(form.ratePerTonne || 0);
  const prevOut = Number(form.previousOutstanding || 0);
  const adv = Number(form.advancePayment || 0);
  const paid = Number(form.amountPaid || 0);
  const previewTotal = qty * rate;
  const previewBalance = previewTotal + prevOut - adv - paid;

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '20',
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await apiRequest<{
        data: PaymentRecord[];
        totals: { totalPayable: number; totalAdvance: number; totalPaid: number; totalPending: number };
        pagination: PaginationMeta;
      }>(`/payments?${qs.toString()}`);
      setPayments(res.data);
      setTotals(res.totals);
      setMeta(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payments');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    apiRequest<{ data: Farmer[] }>('/farmers?limit=100')
      .then((r) => setFarmers(r.data))
      .catch(() => undefined);
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          farmerId: form.farmerId,
          sugarcaneQuantity: qty,
          ratePerTonne: rate,
          previousOutstanding: prevOut,
          advancePayment: adv,
          amountPaid: paid,
          paymentDate: form.paymentDate,
          paymentMode: form.paymentMode,
          notes: form.notes,
        }),
      });
      showToast('Payment bill created & calculated securely', 'success');
      setCreateOpen(false);
      void loadPayments();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create payment', 'error');
    }
  };

  const handleAddTxn = async (e: FormEvent) => {
    e.preventDefault();
    if (!txnModal) return;
    try {
      await apiRequest(`/payments/${txnModal.id}/transactions`, {
        method: 'POST',
        body: JSON.stringify({ ...txnForm, amount: Number(txnForm.amount) }),
      });
      showToast('Transaction recorded and balance updated', 'success');
      setTxnModal(null);
      void loadPayments();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add transaction', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-cane-950 flex items-center gap-2">
            <IndianRupee className="h-6 w-6 text-cane-700" />
            Payment Management
          </h1>
          <p className="text-sm text-slate-500">Exact Decimal INR arithmetic validated transactionally on the backend</p>
        </div>
        {hasPermission('payments:write') && (
          <button onClick={() => setCreateOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            New Payment Bill
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Payable" value={formatINR(totals.totalPayable)} icon={<IndianRupee className="h-5 w-5" />} tone="dark" />
        <StatCard label="Total Advances" value={formatINR(totals.totalAdvance)} icon={<Banknote className="h-5 w-5" />} tone="green" />
        <StatCard label="Total Paid" value={formatINR(totals.totalPaid)} icon={<IndianRupee className="h-5 w-5" />} tone="green" />
        <StatCard label="Remaining Pending" value={formatINR(totals.totalPending)} icon={<IndianRupee className="h-5 w-5" />} tone="amber" />
      </div>

      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search payment code, ref, farmer..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
            className="input-field pl-9"
          />
        </div>
        <select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }} className="input-field">
          <option value="">All Payment Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="PARTIAL">Partial</option>
          <option value="PAID">Paid</option>
          <option value="OVERDUE">Overdue</option>
        </select>
      </div>

      {error && <ErrorAlert message={error} />}

      <div className="card overflow-hidden">
        {loading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-cane-50/70 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Payment ID</th>
                  <th className="px-4 py-3">Farmer</th>
                  <th className="px-4 py-3">Qty / Rate</th>
                  <th className="px-4 py-3">Total Payable</th>
                  <th className="px-4 py-3">Prev Due</th>
                  <th className="px-4 py-3">Advance</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Remaining</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-cane-50/40">
                    <td className="px-4 py-3 font-mono text-xs text-cane-800">{p.paymentCode}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.farmerName}</p>
                      <p className="text-xs text-slate-500">{p.farmerCode} · {formatDateIST(p.paymentDate)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium">{formatTonnes(p.sugarcaneQuantity)}</p>
                      <p className="text-slate-500">@ {formatINR(p.ratePerTonne)}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold">{formatINR(p.totalPayable)}</td>
                    <td className="px-4 py-3 text-slate-600">{formatINR(p.previousOutstanding)}</td>
                    <td className="px-4 py-3 text-slate-600">{formatINR(p.advancePayment)}</td>
                    <td className="px-4 py-3 text-cane-800 font-medium">{formatINR(p.amountPaid)}</td>
                    <td className="px-4 py-3 font-bold text-amber-800">{formatINR(p.remainingBalance)}</td>
                    <td className="px-4 py-3"><StatusBadge status={p.paymentStatus} /></td>
                    <td className="px-4 py-3 text-right">
                      {hasPermission('payments:write') && p.remainingBalance > 0 && (
                        <button
                          onClick={() => {
                            setTxnModal(p);
                            setTxnForm({
                              transactionType: 'INSTALLMENT',
                              amount: String(p.remainingBalance),
                              paymentMode: 'NEFT',
                              referenceNumber: `UTR-${Date.now().toString().slice(-6)}`,
                              remarks: '',
                            });
                          }}
                          className="btn-secondary !py-1 !px-2.5 !text-xs"
                        >
                          Record Payout
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPageChange={setPage} />
      </div>

      {/* Create Payment Modal */}
      <Modal open={createOpen} title="Create Farmer Payment Bill" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label-text">Farmer *</label>
              <select required className="input-field" value={form.farmerId} onChange={(e) => setForm({ ...form, farmerId: e.target.value })}>
                <option value="">Select farmer...</option>
                {farmers.map((f) => <option key={f.id} value={f.id}>{f.fullName} ({f.farmerCode})</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Sugarcane Qty (MT) *</label>
              <input required type="number" step="0.001" min="0.001" className="input-field" value={form.sugarcaneQuantity} onChange={(e) => setForm({ ...form, sugarcaneQuantity: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Rate per Tonne (INR) *</label>
              <input required type="number" step="0.01" min="0" className="input-field" value={form.ratePerTonne} onChange={(e) => setForm({ ...form, ratePerTonne: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Previous Outstanding (INR)</label>
              <input type="number" step="0.01" min="0" className="input-field" value={form.previousOutstanding} onChange={(e) => setForm({ ...form, previousOutstanding: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Advance Payment (INR)</label>
              <input type="number" step="0.01" min="0" className="input-field" value={form.advancePayment} onChange={(e) => setForm({ ...form, advancePayment: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Amount Paid Now (INR)</label>
              <input type="number" step="0.01" min="0" className="input-field" value={form.amountPaid} onChange={(e) => setForm({ ...form, amountPaid: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Payment Date *</label>
              <input required type="date" className="input-field" value={form.paymentDate} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} />
            </div>
          </div>

          <div className="rounded-xl bg-cane-50 border border-cane-200 p-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-600">Total Payable (Qty × Rate)</p>
              <p className="text-lg font-bold text-cane-900">{formatINR(previewTotal)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-600">Remaining Balance</p>
              <p className="text-lg font-bold text-amber-800">{formatINR(previewBalance)}</p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Payment</button>
          </div>
        </form>
      </Modal>

      {/* Add Transaction Modal */}
      <Modal
        open={Boolean(txnModal)}
        title={`Record Payout — ${txnModal?.paymentCode ?? ''}`}
        onClose={() => setTxnModal(null)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleAddTxn} className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <p className="font-semibold text-slate-900">{txnModal?.farmerName}</p>
            <p className="text-xs text-slate-600">Pending Balance: <strong className="text-amber-800">{formatINR(txnModal?.remainingBalance)}</strong></p>
          </div>
          <div>
            <label className="label-text">Transaction Type</label>
            <select className="input-field" value={txnForm.transactionType} onChange={(e) => setTxnForm({ ...txnForm, transactionType: e.target.value })}>
              <option value="INSTALLMENT">INSTALLMENT</option>
              <option value="FINAL_SETTLEMENT">FINAL_SETTLEMENT</option>
              <option value="ADVANCE">ADVANCE</option>
              <option value="ADJUSTMENT">ADJUSTMENT</option>
            </select>
          </div>
          <div>
            <label className="label-text">Amount (INR) *</label>
            <input required type="number" step="0.01" min="0.01" className="input-field" value={txnForm.amount} onChange={(e) => setTxnForm({ ...txnForm, amount: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Payment Mode</label>
            <select className="input-field" value={txnForm.paymentMode} onChange={(e) => setTxnForm({ ...txnForm, paymentMode: e.target.value })}>
              <option value="NEFT">NEFT</option>
              <option value="RTGS">RTGS</option>
              <option value="IMPS">IMPS</option>
              <option value="UPI">UPI</option>
              <option value="CHEQUE">CHEQUE</option>
              <option value="CASH">CASH</option>
            </select>
          </div>
          <div>
            <label className="label-text">Reference / UTR Number *</label>
            <input required className="input-field" value={txnForm.referenceNumber} onChange={(e) => setTxnForm({ ...txnForm, referenceNumber: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setTxnModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Confirm Transaction</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
