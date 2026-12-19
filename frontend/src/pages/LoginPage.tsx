import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sprout, Lock, Mail, Loader2, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState('');
  const { login, loginAsGuest } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      showToast('Signed in successfully', 'success');
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestLogin = async () => {
    setError('');
    setGuestLoading(true);
    try {
      await loginAsGuest();
      showToast('Signed in as Guest (Read-Only access)', 'info');
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start guest session');
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#f4f8f5]">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-gradient-to-br from-cane-950 via-cane-900 to-cane-800 p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cane-600/90 shadow-lg">
            <Sprout className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold">Kopargaon Sahakari</h1>
            <p className="text-xs text-cane-200">Smart Sugar Factory Management System</p>
          </div>
        </div>

        <div className="max-w-md space-y-5">
          <h2 className="text-3xl font-bold leading-tight">
            AI-Powered Farmer, Weighment & Payment Operations
          </h2>
          <p className="text-sm text-cane-100/85 leading-relaxed">
            Manage registered sugarcane growers, weighbridge records, crushing deliveries, INR
            ledgers, and real-time analytics backed by PostgreSQL and an authorized Model Context
            Protocol (MCP) AI assistant.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
            <div className="rounded-lg bg-white/10 p-3 backdrop-blur-sm">
              <p className="font-semibold text-white">Region</p>
              <p className="text-cane-200 mt-0.5">Kopargaon, Ahilyanagar, MH</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 backdrop-blur-sm">
              <p className="font-semibold text-white">Standards</p>
              <p className="text-cane-200 mt-0.5">INR (₹) · Metric Tonnes · IST</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-cane-200">
          <ShieldCheck className="h-4 w-4 text-cane-400" />
          <span>Role-Based Access Control · Encrypted PII · MCP Tool Guardrails</span>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cane-800 text-white">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-cane-950">Smart Sugar Factory</h1>
              <p className="text-xs text-slate-500">Kopargaon Taluka, Ahilyanagar</p>
            </div>
          </div>

          <div className="card p-8">
            <h2 className="text-2xl font-bold text-cane-950">Factory Staff Sign In</h2>
            <p className="mt-1 text-sm text-slate-500">
              Sign in with your authorized factory employee credentials.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="label-text">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@kopargaonsugar.example"
                    className="input-field pl-9"
                  />
                </div>
              </div>

              <div>
                <label className="label-text">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="input-field pl-9"
                  />
                </div>
              </div>

              <button type="submit" disabled={submitting || guestLoading} className="btn-primary w-full py-2.5">
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
              <div className="h-px flex-1 bg-slate-200" />
              <span>OR</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <button
              type="button"
              onClick={handleGuestLogin}
              disabled={submitting || guestLoading}
              className="btn-secondary w-full py-2.5"
            >
              {guestLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserCheck className="h-4 w-4 text-cane-700" />
              )}
              {guestLoading ? 'Starting Guest Session...' : 'Continue as Guest (Read-Only)'}
            </button>
            <p className="mt-2 text-center text-[11px] text-slate-500">
              Explore dashboard, farmers, supply, weighments & read-only AI queries without editing records.
            </p>

            <div className="mt-5 rounded-lg bg-cane-50 border border-cane-200/70 p-3 text-xs text-cane-900">
              <p className="font-semibold">Admin Setup</p>
              <p className="mt-1 text-cane-800/90">
                After running <code className="font-mono bg-white px-1 rounded">npm run db:seed</code>,
                sign in using the <code className="font-mono bg-white px-1 rounded">SEED_ADMIN_EMAIL</code> and{' '}
                <code className="font-mono bg-white px-1 rounded">SEED_ADMIN_PASSWORD</code> values from your{' '}
                <code className="font-mono bg-white px-1 rounded">.env</code> file.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
