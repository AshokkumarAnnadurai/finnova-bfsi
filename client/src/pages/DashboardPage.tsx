import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  ArrowLeftRight,
  Bot,
  CheckCircle2,
  Clock,
  DollarSign,
  Landmark,
  Percent,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '../components/ui/Badge';
import { KpiCard } from '../components/ui/KpiCard';
import { PageHeader } from '../components/ui/PageHeader';
import { LoadingState } from '../components/ui/States';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatCurrency, formatDate, formatNumber } from '../lib/format';
import { Customer, LoanApplication, NotificationItem, Transaction } from '../types';

interface DashboardResponse {
  range: string;
  kpis: {
    totalCustomers: number;
    totalDeposits: number;
    totalLoans: number;
    activeAccounts: number;
    totalTransactions: number;
    loanApprovalRate: number;
    pendingLoanApplications: number;
    activeInsurancePolicies: number;
    totalRevenue: number;
    npaAmount: number;
    npaRatio: number;
    npaCount: number;
  };
  charts: {
    monthlyRevenue: { month: string; revenue: number }[];
    depositVsWithdrawal: { month: string; deposits: number; withdrawals: number }[];
    loanByCategory: { category: string; count: number; amount: number }[];
    customerAcquisition: { month: string; customers: number }[];
    loanStatusDistribution: { status: string; count: number }[];
    insuranceDistribution: { category: string; count: number; coverage: number }[];
    transactionVolume: { month: string; volume: number; count: number }[];
  };
  lists: {
    recentTransactions: Transaction[];
    pendingApprovals: LoanApplication[];
    recentRegistrations: Customer[];
    recentAlerts: NotificationItem[];
  };
}

const PIE_COLORS = ['#10243A', '#13B8A6', '#0EA5E9', '#F59E0B', '#EF4444', '#6366F1'];

export function DashboardPage() {
  const { dateRange } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DashboardResponse>(`/api/dashboard?range=${dateRange}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [dateRange]);

  if (loading && !data) {
    return <LoadingState label="Calculating executive BFSI metrics..." />;
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        Unable to load dashboard analytics. Please verify server connection.
      </div>
    );
  }

  const { kpis, charts, lists } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive BFSI Dashboard"
        description="Unified banking, lending, insurance, and risk performance computed from live demo records."
        breadcrumbs={[{ label: 'FinNova' }, { label: 'Executive Dashboard' }]}
        actions={
          <>
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => navigate('/ai-assistant')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
            >
              <Bot className="h-4 w-4" />
              Ask FinNova AI
            </button>
          </>
        }
      />

      {/* 10 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <KpiCard label="Total Customers" value={formatNumber(kpis.totalCustomers)} sublabel="Retail, HNI, SME & Corp" icon={Users} accent="navy" />
        <KpiCard label="Total Deposits" value={formatCurrency(kpis.totalDeposits, true)} sublabel="Across active accounts" icon={Wallet} accent="teal" />
        <KpiCard label="Total Loans" value={formatCurrency(kpis.totalLoans, true)} sublabel="Approved & disbursed book" icon={Landmark} accent="navy" />
        <KpiCard label="Active Accounts" value={formatNumber(kpis.activeAccounts)} sublabel="Savings, Current, FD, RD" icon={Activity} accent="emerald" />
        <KpiCard label="Total Transactions" value={formatNumber(kpis.totalTransactions)} sublabel={`Range: ${dateRange.toUpperCase()}`} icon={ArrowLeftRight} accent="teal" />
        <KpiCard label="Loan Approval Rate" value={`${kpis.loanApprovalRate}%`} sublabel="Of decided applications" icon={Percent} accent="emerald" />
        <KpiCard label="Pending Loan Apps" value={formatNumber(kpis.pendingLoanApplications)} sublabel="Awaiting review/docs" icon={Clock} accent="amber" />
        <KpiCard label="Active Insurance Policies" value={formatNumber(kpis.activeInsurancePolicies)} sublabel="In-force policies" icon={ShieldCheck} accent="teal" />
        <KpiCard label="Total Revenue" value={formatCurrency(kpis.totalRevenue, true)} sublabel="Interest, premiums & fees" icon={DollarSign} accent="emerald" />
        <KpiCard label="Non-Performing Assets" value={`${kpis.npaRatio}%`} sublabel={`${kpis.npaCount} loans • ${formatCurrency(kpis.npaAmount, true)}`} icon={AlertOctagon} accent="rose" />
      </div>

      {/* Financial Performance Overview Banner */}
      <div className="rounded-xl bg-[#10243A] text-white p-5 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#13B8A6] text-xs font-semibold uppercase tracking-wider">
            <TrendingUp className="h-4 w-4" />
            Financial Performance Overview
          </div>
          <p className="mt-1.5 text-sm text-slate-200 max-w-3xl">
            Total deposit base stands at <strong className="text-white">{formatCurrency(kpis.totalDeposits)}</strong> against a
            sanctioned loan portfolio of <strong className="text-white">{formatCurrency(kpis.totalLoans)}</strong>, with{' '}
            <strong className="text-[#13B8A6]">{kpis.loanApprovalRate}%</strong> credit approval efficiency and{' '}
            <strong className="text-white">{kpis.activeInsurancePolicies}</strong> active bancassurance policies.
          </p>
        </div>
        <Link
          to="/reports"
          className="shrink-0 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 px-4 py-2 text-xs font-semibold text-white transition-colors"
        >
          Open MIS Reports &rarr;
        </Link>
      </div>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Revenue Trends */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#10243A]">Monthly Revenue Trends</h3>
          <p className="text-xs text-slate-500 mb-4">Estimated fee, premium, and interest yield across periods</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlyRevenue}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#13B8A6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#13B8A6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val: number) => formatCurrency(val)} />
                <Area type="monotone" dataKey="revenue" stroke="#13B8A6" strokeWidth={2.5} fill="url(#revGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Deposit vs Withdrawal Trends */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#10243A]">Deposit vs Withdrawal Trends</h3>
          <p className="text-xs text-slate-500 mb-4">Monthly settled credit inflows vs debit outflows</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.depositVsWithdrawal}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val: number) => formatCurrency(val)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="deposits" name="Deposits" fill="#10243A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="withdrawals" name="Withdrawals" fill="#13B8A6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Loan Distribution by Category */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#10243A]">Loan Distribution by Category</h3>
          <p className="text-xs text-slate-500 mb-4">Portfolio exposure across credit product lines</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.loanByCategory} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                <YAxis dataKey="category" type="category" width={85} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(val: number) => formatCurrency(val)} />
                <Bar dataKey="amount" name="Portfolio Amount" fill="#10243A" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Customer Acquisition Trends */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#10243A]">Customer Acquisition Trends</h3>
          <p className="text-xs text-slate-500 mb-4">Monthly onboarding cadence across segments</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.customerAcquisition}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="customers" name="New Customers" stroke="#13B8A6" strokeWidth={2.5} dot={{ r: 4, fill: '#10243A' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Secondary Charts Grid (3 columns) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Loan Status Distribution */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#10243A]">Loan Application Status</h3>
          <p className="text-xs text-slate-500 mb-3">Pipeline stage distribution</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.loanStatusDistribution}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={3}
                >
                  {charts.loanStatusDistribution.map((entry, idx) => (
                    <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Insurance Policy Distribution */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#10243A]">Insurance Policy Distribution</h3>
          <p className="text-xs text-slate-500 mb-3">Policy count by coverage type</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.insuranceDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Policies" fill="#13B8A6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Transaction Volume Trends */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#10243A]">Transaction Volume Trends</h3>
          <p className="text-xs text-slate-500 mb-3">Combined monthly settled volume</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.transactionVolume}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val: number) => formatCurrency(val)} />
                <Area type="monotone" dataKey="volume" stroke="#10243A" fill="#10243A" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Operational Queues & Activity Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Transactions */}
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[#10243A]">Recent Transactions</h3>
            <Link to="/transactions" className="text-xs font-semibold text-[#13B8A6] hover:underline">
              View all &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {lists.recentTransactions.map((t) => (
              <div key={t.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#10243A] truncate">{t.customerName}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {t.id} &bull; {t.type} &bull; {formatDate(t.transactionDate)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-sm font-bold ${t.direction === 'Credit' ? 'text-emerald-600' : 'text-[#10243A]'}`}>
                    {t.direction === 'Credit' ? '+' : '-'}{formatCurrency(t.amount)}
                  </p>
                  <Badge label={t.status} className="mt-0.5" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Pending Loan Approvals */}
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[#10243A]">Pending Loan Approvals</h3>
            <Link to="/loans" className="text-xs font-semibold text-[#13B8A6] hover:underline">
              Manage queue &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {lists.pendingApprovals.map((l) => (
              <div key={l.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#10243A] truncate">{l.customerName}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {l.id} &bull; {l.loanType} &bull; Credit Score: {l.creditScore}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-[#10243A]">{formatCurrency(l.requestedAmount)}</p>
                  <Badge label={l.status} className="mt-0.5" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Customer Registrations */}
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[#10243A]">Recent Customer Registrations</h3>
            <Link to="/customers" className="text-xs font-semibold text-[#13B8A6] hover:underline">
              Customer 360 &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {lists.recentRegistrations.map((c) => (
              <Link
                key={c.id}
                to={`/customers/${c.id}`}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#10243A] truncate">{c.fullName}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {c.id} &bull; {c.customerType} &bull; RM: {c.relationshipManagerName}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge label={c.kycStatus} />
                  <span className="text-xs text-slate-400">{formatDate(c.registrationDate)}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Alerts and Notifications */}
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[#10243A]">Alerts &amp; Notifications</h3>
            <Link to="/notifications" className="text-xs font-semibold text-[#13B8A6] hover:underline">
              Notification center &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {lists.recentAlerts.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500 flex flex-col items-center">
                <CheckCircle2 className="h-6 w-6 text-emerald-500 mb-2" />
                All alerts have been reviewed.
              </div>
            ) : (
              lists.recentAlerts.map((a) => (
                <Link
                  key={a.id}
                  to={a.link || '/notifications'}
                  className="px-5 py-3 block hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#10243A]">{a.title}</p>
                    <Badge
                      label={a.category}
                      tone={a.severity === 'critical' ? 'danger' : a.severity === 'warning' ? 'warning' : 'info'}
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-1">{a.message}</p>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
