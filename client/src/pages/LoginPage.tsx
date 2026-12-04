import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { DemoAccountOption } from '../types';

export function LoginPage() {
  const { loginWithCredentials, loginWithDemoAccount } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [demoAccounts, setDemoAccounts] = useState<DemoAccountOption[]>([]);
  const [selectedDemoId, setSelectedDemoId] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMsg, setForgotMsg] = useState('');

  useEffect(() => {
    apiRequest<{ accounts: DemoAccountOption[] }>('/api/auth/demo-accounts')
      .then((res) => {
        setDemoAccounts(res.accounts);
        if (res.accounts.length > 0) setSelectedDemoId(res.accounts[0].id);
      })
      .catch(() => {
        // Server might still be booting; ignore silently
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || password.length < 6) {
      setError('Enter a valid email address and password (at least 6 characters).');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithCredentials(email.trim(), password, rememberMe);
      toast('Welcome to FinNova', 'Signed in to the BFSI enterprise workspace.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (userId: string) => {
    if (!userId) return;
    setError('');
    setDemoLoading(true);
    try {
      await loginWithDemoAccount(userId, rememberMe);
      const acct = demoAccounts.find((a) => a.id === userId);
      toast('Demo Session Active', `Signed in as ${acct?.name || 'Demo User'} (${acct?.role || 'Role'}).`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotMsg('');
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setForgotMsg(res.message);
    } catch (err) {
      setForgotMsg(err instanceof Error ? err.message : 'Unable to process request.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col lg:flex-row">
      {/* Left Brand & Executive Showcase Panel */}
      <div className="lg:w-[46%] bg-[#10243A] text-white p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#13B8A6]/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-20 bottom-10 h-72 w-72 rounded-full bg-[#13B8A6]/10 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-[#13B8A6] flex items-center justify-center shadow-lg shadow-[#13B8A6]/25">
              <Building2 className="h-6 w-6 text-[#10243A]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold tracking-tight">FinNova</span>
                <span className="rounded-md bg-[#13B8A6]/20 border border-[#13B8A6]/40 px-2 py-0.5 text-[10px] font-bold tracking-widest text-[#13B8A6]">
                  DEMO
                </span>
              </div>
              <p className="text-xs text-slate-300">Unified AI-Powered BFSI Operations Platform</p>
            </div>
          </div>

          <div className="mt-12 max-w-md">
            <h1 className="text-3xl sm:text-4xl font-bold leading-tight tracking-tight">
              Intelligent Banking, Lending, Insurance &amp; Compliance in One Console.
            </h1>
            <p className="mt-4 text-sm text-slate-300 leading-relaxed">
              Designed for banking executives, relationship managers, underwriters, and compliance teams to
              manage Customer 360 profiles, credit workflows, policies, and AI-grounded portfolio insights.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-lg">
            {[
              { icon: ShieldCheck, title: 'Role-Based Access', desc: '7 enterprise BFSI roles with scoped permissions' },
              { icon: Sparkles, title: 'FinNova AI Assistant', desc: 'Grounded Gemini insights on live portfolio data' },
              { icon: UserCheck, title: 'Customer 360°', desc: 'Consolidated accounts, loans, policies & KYC' },
              { icon: Building2, title: 'Simulated Workflows', desc: 'Safe stakeholder demonstration environment' },
            ].map((item) => (
              <div key={item.title} className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                <item.icon className="h-4 w-4 text-[#13B8A6]" />
                <p className="mt-2 text-xs font-semibold text-white">{item.title}</p>
                <p className="mt-0.5 text-[11px] text-slate-300">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 mt-10 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3.5 text-xs text-amber-100">
          <strong className="font-semibold text-amber-200">Stakeholder Demonstration Prototype:</strong> All customer
          profiles, balances, transactions, loans, and insurance claims use simulated fictional data. No real
          banking networks are connected.
        </div>
      </div>

      {/* Right Authentication & Demo Role Selector */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="rounded-2xl bg-white p-7 shadow-sm border border-slate-200/80">
            <h2 className="text-xl font-bold text-[#10243A]">Sign in to FinNova</h2>
            <p className="mt-1 text-xs text-slate-500">
              Authenticate with your enterprise credentials or select a stakeholder demo role below.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Work Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@finnova.demo"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm text-[#10243A] placeholder:text-slate-400 focus:border-[#13B8A6] focus:outline-none focus:ring-2 focus:ring-[#13B8A6]/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-10 py-2.5 text-sm text-[#10243A] placeholder:text-slate-400 focus:border-[#13B8A6] focus:outline-none focus:ring-2 focus:ring-[#13B8A6]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-[#13B8A6] focus:ring-[#13B8A6]"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotEmail(email);
                    setForgotMsg('');
                    setForgotOpen(true);
                  }}
                  className="font-medium text-[#0F9D8D] hover:underline"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#10243A] hover:bg-[#163250] text-white py-2.5 text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Stakeholder Demo Selector */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-teal-200/80">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#10243A]">Stakeholder Demo Role Selector</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Instant simulated sign-in to demonstrate RBAC permissions
                </p>
              </div>
              <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[10px] font-bold text-teal-700">
                7 ROLES
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              <select
                value={selectedDemoId}
                onChange={(e) => setSelectedDemoId(e.target.value)}
                aria-label="Select demo account role"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-[#10243A] focus:border-[#13B8A6] focus:outline-none"
              >
                {demoAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.role} — {acc.name} ({acc.email})
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={!selectedDemoId || demoLoading}
                onClick={() => handleDemoLogin(selectedDemoId)}
                className="w-full rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] text-white py-2.5 text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <UserCheck className="h-4 w-4" />
                {demoLoading ? 'Launching Demo Workspace...' : 'Enter Demo Workspace'}
              </button>

              <div className="pt-2 flex flex-wrap gap-1.5">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={demoLoading}
                    onClick={() => handleDemoLogin(acc.id)}
                    className="rounded-md border border-slate-200 bg-slate-50 hover:border-[#13B8A6] hover:bg-teal-50/50 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors"
                  >
                    {acc.role}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Password"
        subtitle="Simulated password recovery for FinNova stakeholder demo"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Registered Email</label>
            <input
              type="email"
              required
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="name@finnova.demo"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
            />
          </div>
          {forgotMsg && (
            <div className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-800">
              {forgotMsg}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Close
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#10243A] px-4 py-2 text-sm font-medium text-white hover:bg-[#163250]"
            >
              Send Reset Link
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
