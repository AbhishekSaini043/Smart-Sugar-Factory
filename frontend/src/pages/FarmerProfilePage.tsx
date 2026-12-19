import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  Sprout,
  Truck,
  Scale,
  IndianRupee,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { ErrorAlert, Spinner, StatCard, StatusBadge } from '../components/UI';
import type { Farmer, FarmerLand, PaymentRecord, SupplyRecord, WeighmentRecord } from '../types';
import { formatAcres, formatDateIST, formatDateTimeIST, formatINR, formatTonnes } from '../utils/format';

interface FarmerProfilePayload {
  farmer: Farmer;
  summary: {
    totalDeliveries: number;
    totalSugarcaneTonnes: number;
    totalPayable: number;
    totalPaid: number;
    outstandingBalance: number;
  };
  lands: FarmerLand[];
  deliveries: SupplyRecord[];
  weighments: WeighmentRecord[];
  payments: PaymentRecord[];
  documents: Array<{ id: string; docType: string; docName: string; storageKey: string; notes?: string | null; createdAt: string }>;
}

export default function FarmerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<FarmerProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiRequest<FarmerProfilePayload>(`/farmers/${id}/profile`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load farmer profile'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <Spinner label="Loading farmer profile..." />;
  if (error) return <ErrorAlert message={error} />;
  if (!data) return null;

  const { farmer, summary, lands, deliveries, weighments, payments, documents } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/farmers" className="btn-secondary !px-3">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-cane-950">{farmer.fullName}</h1>
              <StatusBadge status={farmer.status} />
            </div>
            <p className="text-sm text-slate-500">
              <span className="font-mono font-semibold text-cane-800">{farmer.farmerCode}</span> · S/o {farmer.fatherName} · {farmer.villageName}, {farmer.taluka}
            </p>
          </div>
        </div>
      </div>

      {/* Outstanding Balance & Key KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Supplied" value={formatTonnes(summary.totalSugarcaneTonnes)} subtext={`${summary.totalDeliveries} deliveries`} icon={<Truck className="h-5 w-5" />} tone="green" />
        <StatCard label="Total Payable" value={formatINR(summary.totalPayable)} icon={<IndianRupee className="h-5 w-5" />} tone="dark" />
        <StatCard label="Total Paid & Advance" value={formatINR(summary.totalPaid)} icon={<ShieldCheck className="h-5 w-5" />} tone="green" />
        <StatCard label="Outstanding Balance" value={formatINR(summary.outstandingBalance)} icon={<IndianRupee className="h-5 w-5" />} tone={summary.outstandingBalance > 0 ? 'amber' : 'green'} />
      </div>

      {/* 1. Personal & 7. Crop Information */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-cane-950 flex items-center gap-2">
            <User className="h-4 w-4 text-cane-700" />
            1. Personal Information
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-slate-500">Mobile</dt><dd className="font-medium">{farmer.mobileNumber}</dd></div>
            <div><dt className="text-xs text-slate-500">Registration Date</dt><dd className="font-medium">{formatDateIST(farmer.registrationDate)}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-slate-500">Address</dt><dd className="font-medium">{farmer.address}, {farmer.villageName}, {farmer.taluka}, {farmer.district}, {farmer.state} - {farmer.pinCode}</dd></div>
            <div><dt className="text-xs text-slate-500">Aadhaar (Masked)</dt><dd className="font-mono text-xs">{farmer.aadhaarMasked ?? 'Not provided'}</dd></div>
            <div><dt className="text-xs text-slate-500">Bank Account (Masked)</dt><dd className="font-mono text-xs">{farmer.bankAccountMasked ?? 'Not provided'}</dd></div>
            <div><dt className="text-xs text-slate-500">Bank Name</dt><dd>{farmer.bankName ?? '-'}</dd></div>
            <div><dt className="text-xs text-slate-500">IFSC</dt><dd className="font-mono text-xs">{farmer.bankIfsc ?? '-'}</dd></div>
          </dl>
        </div>

        <div className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-cane-950 flex items-center gap-2">
            <Sprout className="h-4 w-4 text-cane-700" />
            2 & 7. Land & Crop Information
          </h2>
          <div className="grid grid-cols-3 gap-3 text-sm mb-3">
            <div className="rounded-lg bg-cane-50 p-3"><p className="text-xs text-slate-500">Total Land</p><p className="font-bold text-cane-900">{formatAcres(farmer.landAreaAcres)}</p></div>
            <div className="rounded-lg bg-cane-50 p-3"><p className="text-xs text-slate-500">Variety</p><p className="font-bold text-cane-900">{farmer.sugarcaneVariety}</p></div>
            <div className="rounded-lg bg-cane-50 p-3"><p className="text-xs text-slate-500">Season</p><p className="font-bold text-cane-900">{farmer.cropSeasonLabel}</p></div>
          </div>
          {lands.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="px-2 py-2">Survey #</th>
                    <th className="px-2 py-2">Area</th>
                    <th className="px-2 py-2">Soil</th>
                    <th className="px-2 py-2">Irrigation</th>
                    <th className="px-2 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lands.map((l) => (
                    <tr key={l.id}>
                      <td className="px-2 py-2 font-mono">{l.surveyNumber}</td>
                      <td className="px-2 py-2">{formatAcres(l.areaAcres)}</td>
                      <td className="px-2 py-2">{l.soilType}</td>
                      <td className="px-2 py-2">{l.irrigationType}</td>
                      <td className="px-2 py-2"><StatusBadge status={l.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No land plots added yet.</p>
          )}
        </div>
      </div>

      {/* 3. Sugarcane Supply History */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Truck className="h-4 w-4 text-cane-700" />
          <h2 className="text-base font-semibold text-cane-950">3. Sugarcane Supply History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-cane-50/70 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Supply ID</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Vehicle</th>
                <th className="px-4 py-2.5">Variety</th>
                <th className="px-4 py-2.5">Net Weight</th>
                <th className="px-4 py-2.5">Grade</th>
                <th className="px-4 py-2.5">Receipt #</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-2.5 font-mono text-xs">{d.supplyCode}</td>
                  <td className="px-4 py-2.5">{formatDateIST(d.deliveryDate)}</td>
                  <td className="px-4 py-2.5">{d.vehicleNumber}</td>
                  <td className="px-4 py-2.5">{d.sugarcaneVariety}</td>
                  <td className="px-4 py-2.5 font-semibold text-cane-800">{formatTonnes(d.netWeightTonnes)}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={d.qualityGrade} /></td>
                  <td className="px-4 py-2.5 font-mono text-xs">{d.receiptNumber}</td>
                </tr>
              ))}
              {deliveries.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No deliveries recorded.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Weighment History */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Scale className="h-4 w-4 text-cane-700" />
          <h2 className="text-base font-semibold text-cane-950">4. Weighment History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-cane-50/70 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Weighment ID</th>
                <th className="px-4 py-2.5">Date & Time</th>
                <th className="px-4 py-2.5">Vehicle</th>
                <th className="px-4 py-2.5">Gross</th>
                <th className="px-4 py-2.5">Tare</th>
                <th className="px-4 py-2.5">Net</th>
                <th className="px-4 py-2.5">Weighbridge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {weighments.map((w) => (
                <tr key={w.id}>
                  <td className="px-4 py-2.5 font-mono text-xs">{w.weighmentCode}</td>
                  <td className="px-4 py-2.5 text-xs">{formatDateTimeIST(w.weighmentDate)}</td>
                  <td className="px-4 py-2.5">{w.vehicleNumber}</td>
                  <td className="px-4 py-2.5">{formatTonnes(w.grossWeightTonnes)}</td>
                  <td className="px-4 py-2.5">{formatTonnes(w.tareWeightTonnes)}</td>
                  <td className="px-4 py-2.5 font-semibold text-cane-800">{formatTonnes(w.netWeightTonnes)}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{w.weighbridgeRef}</td>
                </tr>
              ))}
              {weighments.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No weighment records.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Payment History */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <IndianRupee className="h-4 w-4 text-cane-700" />
          <h2 className="text-base font-semibold text-cane-950">5 & 6. Payment History & Balance</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-cane-50/70 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Payment ID</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Qty</th>
                <th className="px-4 py-2.5">Rate</th>
                <th className="px-4 py-2.5">Payable</th>
                <th className="px-4 py-2.5">Advance</th>
                <th className="px-4 py-2.5">Paid</th>
                <th className="px-4 py-2.5">Remaining</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-mono text-xs">{p.paymentCode}</td>
                  <td className="px-4 py-2.5">{formatDateIST(p.paymentDate)}</td>
                  <td className="px-4 py-2.5">{formatTonnes(p.sugarcaneQuantity)}</td>
                  <td className="px-4 py-2.5">{formatINR(p.ratePerTonne)}</td>
                  <td className="px-4 py-2.5 font-medium">{formatINR(p.totalPayable)}</td>
                  <td className="px-4 py-2.5">{formatINR(p.advancePayment)}</td>
                  <td className="px-4 py-2.5 text-cane-800 font-medium">{formatINR(p.amountPaid)}</td>
                  <td className="px-4 py-2.5 font-semibold text-amber-800">{formatINR(p.remainingBalance)}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={p.paymentStatus} /></td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-6 text-center text-slate-500">No payments recorded.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 8. Related Documents */}
      <div className="card p-5">
        <h2 className="text-base font-semibold text-cane-950 flex items-center gap-2 mb-3">
          <FileText className="h-4 w-4 text-cane-700" />
          8. Related Documents
        </h2>
        {documents.length > 0 ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {documents.map((doc) => (
              <li key={doc.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-900">{doc.docName}</p>
                  <p className="text-xs text-slate-500">{doc.docType} · {formatDateIST(doc.createdAt)}</p>
                </div>
                <span className="font-mono text-xs text-slate-400">{doc.storageKey}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No documents attached yet.</p>
        )}
      </div>
    </div>
  );
}
