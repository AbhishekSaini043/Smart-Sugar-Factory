import type { ReactNode } from 'react';
import { AlertCircle, Loader2, X, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PaginationMeta } from '../types';

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    ACTIVE: 'bg-cane-100 text-cane-800 border-cane-200',
    PAID: 'bg-cane-100 text-cane-800 border-cane-200',
    PARTIAL: 'bg-amber-50 text-amber-800 border-amber-200',
    PENDING: 'bg-orange-50 text-orange-800 border-orange-200',
    OVERDUE: 'bg-red-50 text-red-800 border-red-200',
    INACTIVE: 'bg-slate-100 text-slate-600 border-slate-200',
    SUSPENDED: 'bg-red-50 text-red-700 border-red-200',
    CLOSED: 'bg-slate-100 text-slate-600 border-slate-200',
    UPCOMING: 'bg-blue-50 text-blue-700 border-blue-200',
    HARVESTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    FALLOW: 'bg-amber-50 text-amber-700 border-amber-200',
    A: 'bg-cane-100 text-cane-800 border-cane-200',
    B: 'bg-amber-50 text-amber-800 border-amber-200',
    C: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        styles[status] ?? 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {status}
    </span>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  icon,
  tone = 'green',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: ReactNode;
  tone?: 'green' | 'dark' | 'amber' | 'red';
}) {
  const iconTone = {
    green: 'bg-cane-100 text-cane-800',
    dark: 'bg-cane-900 text-white',
    amber: 'bg-amber-100 text-amber-800',
    red: 'bg-red-100 text-red-700',
  }[tone];

  return (
    <div className="card p-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1.5 text-2xl font-bold text-slate-900 truncate">{value}</p>
        {subtext && <p className="mt-1 text-xs text-slate-500">{subtext}</p>}
      </div>
      <div className={`rounded-xl p-2.5 shrink-0 ${iconTone}`}>{icon}</div>
    </div>
  );
}

export function Spinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin text-cane-700" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorAlert({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" />
      <span>{message}</span>
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <h3 className="text-lg font-semibold text-cane-950">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function Pagination({
  meta,
  onPageChange,
}: {
  meta: PaginationMeta;
  onPageChange: (page: number) => void;
}) {
  if (meta.totalPages <= 1 && meta.total <= meta.limit) return null;
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-600">
      <span>
        Showing page <strong className="text-slate-900">{meta.page}</strong> of{' '}
        <strong className="text-slate-900">{meta.totalPages}</strong> ({meta.total} records)
      </span>
      <div className="flex items-center gap-2">
        <button
          disabled={meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
          className="btn-secondary !px-2.5 !py-1.5"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPageChange(meta.page + 1)}
          className="btn-secondary !px-2.5 !py-1.5"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
