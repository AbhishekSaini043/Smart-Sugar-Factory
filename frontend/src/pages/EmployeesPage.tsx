import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, UserCog } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ErrorAlert, Modal, Spinner, StatusBadge } from '../components/UI';
import type { RoleName, UserProfile } from '../types';
import { formatDateTimeIST } from '../utils/format';

export default function EmployeesPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    roleName: 'EMPLOYEE' as RoleName,
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ data: UserProfile[] }>('/users');
      setUsers(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/users', { method: 'POST', body: JSON.stringify(form) });
      showToast('Factory employee created successfully', 'success');
      setModalOpen(false);
      setForm({ fullName: '', email: '', password: '', phone: '', roleName: 'EMPLOYEE' });
      void loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create employee', 'error');
    }
  };

  if (loading) return <Spinner />;
  if (error) return <ErrorAlert message={error} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-cane-950 flex items-center gap-2">
            <UserCog className="h-6 w-6 text-cane-700" />
            Factory Employees & Roles
          </h1>
          <p className="text-sm text-slate-500">Manage staff accounts and Role-Based Access Control (RBAC)</p>
        </div>
        {hasPermission('users:write') && (
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            Add Employee
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-cane-50/70 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Last Login (IST)</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-cane-50/40">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-cane-800">{u.employeeCode}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{u.fullName}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-md bg-cane-50 border border-cane-200 px-2 py-0.5 text-xs font-medium text-cane-900">
                      {u.roleDisplayName ?? u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDateTimeIST(u.lastLoginAt)}</td>
                  <td className="px-4 py-3"><StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} title="Add Factory Employee" onClose={() => setModalOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label-text">Full Name *</label>
            <input required className="input-field" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Email *</label>
            <input required type="email" className="input-field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Password (min 8, 1 uppercase, 1 number) *</label>
            <input required type="password" minLength={8} className="input-field" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Role *</label>
            <select className="input-field" value={form.roleName} onChange={(e) => setForm({ ...form, roleName: e.target.value as RoleName })}>
              <option value="EMPLOYEE">Employee</option>
              <option value="DATA_ENTRY_OPERATOR">Data Entry Operator</option>
              <option value="ACCOUNTS_MANAGER">Accounts Manager</option>
              <option value="FACTORY_ADMIN">Factory Admin</option>
              <option value="SUPER_ADMIN">Super Admin</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Employee</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
