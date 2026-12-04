import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  ArrowLeftRight,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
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
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { LoadingState } from '../components/ui/States';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../lib/format';
import { Customer, LoanApplication, NotificationItem, Transaction } from '../types';

interface DashboardResponse {
  range: string;
  window: {
    startDate: string;
    endDate: string;
    granularity: 'weekly' | 'monthly';
    filteredLoanCount: number;
  };
  kpis: {
    totalCustomers: number;
    newCustomersInPeriod: number;
    customerGrowthDeltaPct: number | null;
    totalDeposits: number;
    netDepositFlow: number;
    totalLoans: number;
    loansInPeriodCount: number;
    activeAccounts: number;
    totalAccounts: number;
    totalTransactions: number;
    txnVolumeInPeriod: number;
    txnVolumeDeltaPct: number | null;
    txnSuccessRate: number;
    loanApprovalRate: number;
    pendingLoanApplications: number;
    pendingLoanAmount: number;
    activeInsurancePolicies: number;
    expiringSoonCount: number;
    totalRevenue: number;
    revenueBreakdown: {
      interestIncome: number;
      premiumIncome: number;
      feeIncome: number;
    };
    revenueDeltaPct: number | null;
    npaAmount: number;
    npaRatio: number;
    npaCount: number;
  };
  charts: {
    monthlyRevenue: {
      month: string;
      revenue: number;
      interestIncome: number;
      premiumIncome: number;
      feeIncome: number;
    }[];
    depositVsWithdrawal: { month: string; deposits: number; withdrawals: number; netFlow: number }[];
    loanByCategory: { category: string; loanType: string; count: number; amount: number }[];
    customerAcquisition: { month: string; customers: number; cumulative: number }[];
    loanStatusDistribution: { status: string; count: number; amount: number }[];
    insuranceDistribution: {
      category: string;
      insuranceType: string;
      count: number;
      coverage: number;
      premium: number;
    }[];
    transactionVolume: { month: string; volume: number; count: number; flaggedCount: number }[];
  };
  lists: {
    recentTransactions: Transaction[];
    pendingApprovals: LoanApplication[];
    recentRegistrations: Customer[];
    recentAlerts: NotificationItem[];
    unreadAlertsCount: number;
  };
}

const PIE_COLORS = ['#10243A', '#13B8A6', '#0EA5E9', '#F59E0B', '#EF4444', '#6366F1'];

function formatDeltaBadge(pct: number | null): { text?: string; tone: 'positive' | 'negative' | 'neutral' } {
  if (pct === null) return { tone: 'neutral' };
  const sign = pct > 0 ? '+' : '';
  return {
    text: `${sign}${pct}% vs prior`,
    tone: pct > 0 ? 'positive' : pct < 0 ? 'negative' : 'neutral',
  };
}

export function DashboardPage() {
  const { dateRange, setDateRange, hasPermission } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Interactive chart toggles
  const [revenueMode, setRevenueMode] = useState<'total' | 'breakdown'>('total');
  const [loanCatMetric, setLoanCatMetric] = useState<'amount' | 'count'>('amount');
  const [acqMode, setAcqMode] = useState<'new' | 'cumulative'>('new');
  const [insMetric, setInsMetric] = useState<'count' | 'coverage'>('count');

  // Interactive operational list states
  const [txnFilter, setTxnFilter] = useState<'all' | 'flagged'>('all');
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);
  const [selectedLoan, setSelectedLoan] = useState<LoanApplication | null>(null);
  const [loanNotes, setLoanNotes] = useState('');
  const [loanActing, setLoanActing] = useState(false);

  const canApproveLoans = hasPermission('loans:approve');

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range: dateRange });
      if (customFrom) params.set('dateFrom', customFrom);
      if (customTo) params.set('dateTo', customTo);
      const res = await apiRequest<DashboardResponse>(`/api/dashboard?${params.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [dateRange, customFrom, customTo]);

  const handleMarkNotificationRead = async (n: NotificationItem, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await apiRequest(`/api/notifications/${n.id}/read`, {
        method: 'PATCH',
        body: JSON.stringify({ read: true }),
      });
      toast('Alert Acknowledged', `${n.title} marked as read.`, 'info');
      await loadDashboard();
    } catch {
      toast('Error', 'Unable to update notification.', 'error');
    }
  };

  const handleQuickLoanAction = async (action: 'approve' | 'reject') => {
    if (!selectedLoan) return;
    setLoanActing(true);
    try {
      await apiRequest(`/api/loans/${selectedLoan.id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, notes: loanNotes || undefined }),
      });
      toast('Decision Recorded', `${selectedLoan.id} marked ${action === 'approve' ? 'Approved' : 'Rejected'}.`, 'success');
      setSelectedLoan(null);
      setLoanNotes('');
      await loadDashboard();
    } catch (err) {
      toast('Action Failed', err instanceof Error ? err.message : 'Unable to update loan.', 'error');
    } finally {
      setLoanActing(false);
    }
  };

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

  const { kpis, charts, lists, window: win } = data;
  const revDelta = formatDeltaBadge(kpis.revenueDeltaPct);
  const custDelta = formatDeltaBadge(kpis.customerGrowthDeltaPct);
  const txnDelta = formatDeltaBadge(kpis.txnVolumeDeltaPct);

  const visibleTxns =
    txnFilter === 'flagged'
      ? lists.recentTransactions.filter((t) => t.flagged || t.status === 'Under Review')
      : lists.recentTransactions;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive BFSI Dashboard"
        description="Real-time banking, lending, insurance, and compliance analytics dynamically calculated from live demo data."
        breadcrumbs={[{ label: 'FinNova' }, { label: 'Executive Dashboard' }]}
        actions={
          <>
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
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

      {/* Interactive Date Filter Bar */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10243A] mr-1">
            <Calendar className="h-4 w-4 text-[#13B8A6]" />
            Analysis Period:
          </div>
          {[
            { id: '30d', label: '30D' },
            { id: '90d', label: '90D' },
            { id: '6m', label: '6M' },
            { id: '12m', label: '12M' },
            { id: 'all', label: 'All Time' },
          ].map((preset) => {
            const active = !customFrom && !customTo && dateRange === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setCustomFrom('');
                  setCustomTo('');
                  setDateRange(preset.id);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#10243A] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          <span className="rounded-md bg-teal-50 border border-teal-200 px-2.5 py-1 text-[11px] font-medium text-[#0F9D8D]">
            {formatDate(win.startDate)} &ndash; {formatDate(win.endDate)} ({win.granularity})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">Custom Range:</span>
          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            aria-label="Custom start date"
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            aria-label="Custom end date"
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
          />
          {(customFrom || customTo) && (
            <button
              type="button"
              onClick={() => {
                setCustomFrom('');
                setCustomTo('');
              }}
              className="text-xs font-semibold text-[#13B8A6] hover:underline ml-1"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* 10 Dynamic Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <KpiCard
          label="Total Customers"
          value={formatNumber(kpis.totalCustomers)}
          delta={custDelta.text}
          deltaTone={custDelta.tone}
          sublabel={`${kpis.newCustomersInPeriod} added in period`}
          icon={Users}
          accent="navy"
          onClick={() => navigate('/customers')}
        />
        <KpiCard
          label="Total Deposits"
          value={formatCurrency(kpis.totalDeposits, true)}
          delta={`${kpis.netDepositFlow >= 0 ? '+' : ''}${formatCurrency(kpis.netDepositFlow, true)} net`}
          deltaTone={kpis.netDepositFlow >= 0 ? 'positive' : 'negative'}
          sublabel="Across active accounts"
          icon={Wallet}
          accent="teal"
          onClick={() => navigate('/accounts')}
        />
        <KpiCard
          label="Total Loans"
          value={formatCurrency(kpis.totalLoans, true)}
          sublabel={`${kpis.loansInPeriodCount} apps in period`}
          icon={Landmark}
          accent="navy"
          onClick={() => navigate('/loans')}
        />
        <KpiCard
          label="Active Accounts"
          value={formatNumber(kpis.activeAccounts)}
          sublabel={`of ${formatNumber(kpis.totalAccounts)} total accounts`}
          icon={Activity}
          accent="emerald"
          onClick={() => navigate('/accounts')}
        />
        <KpiCard
          label="Total Transactions"
          value={formatNumber(kpis.totalTransactions)}
          delta={txnDelta.text}
          deltaTone={txnDelta.tone}
          sublabel={`${kpis.txnSuccessRate}% settled • ${formatCurrency(kpis.txnVolumeInPeriod, true)}`}
          icon={ArrowLeftRight}
          accent="teal"
          onClick={() => navigate('/transactions')}
        />
        <KpiCard
          label="Loan Approval Rate"
          value={`${kpis.loanApprovalRate}%`}
          delta={kpis.loanApprovalRate >= 75 ? 'Healthy' : 'Review'}
          deltaTone={kpis.loanApprovalRate >= 75 ? 'positive' : 'neutral'}
          sublabel="Of decided applications"
          icon={Percent}
          accent="emerald"
          onClick={() => navigate('/loans')}
        />
        <KpiCard
          label="Pending Loan Applications"
          value={formatNumber(kpis.pendingLoanApplications)}
          sublabel={`${formatCurrency(kpis.pendingLoanAmount, true)} requested`}
          icon={Clock}
          accent="amber"
          onClick={() => navigate('/loans')}
        />
        <KpiCard
          label="Active Insurance Policies"
          value={formatNumber(kpis.activeInsurancePolicies)}
          delta={kpis.expiringSoonCount > 0 ? `${kpis.expiringSoonCount} renewing` : 'Stable'}
          deltaTone={kpis.expiringSoonCount > 0 ? 'neutral' : 'positive'}
          sublabel="In-force policies"
          icon={ShieldCheck}
          accent="teal"
          onClick={() => navigate('/insurance')}
        />
        <KpiCard
          label="Total Revenue (Period)"
          value={formatCurrency(kpis.totalRevenue, true)}
          delta={revDelta.text}
          deltaTone={revDelta.tone}
          sublabel="Interest, premiums & fees"
          icon={DollarSign}
          accent="emerald"
          onClick={() => navigate('/reports')}
        />
        <KpiCard
          label="Non-Performing Assets"
          value={`${kpis.npaRatio}%`}
          delta={`${kpis.npaCount} loan(s)`}
          deltaTone={kpis.npaRatio > 5 ? 'negative' : 'neutral'}
          sublabel={`${formatCurrency(kpis.npaAmount)} exposure`}
          icon={AlertOctagon}
          accent="rose"
          onClick={() => navigate('/compliance')}
        />
      </div>

      {/* Financial Performance Overview Banner with Revenue Breakdown */}
      <div className="rounded-xl bg-[#10243A] text-white p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[#13B8A6] text-xs font-semibold uppercase tracking-wider">
            <TrendingUp className="h-4 w-4" />
            Financial Performance Overview ({formatDate(win.startDate)} &ndash; {formatDate(win.endDate)})
          </div>
          <p className="text-sm text-slate-200 max-w-4xl">
            Period revenue of <strong className="text-white">{formatCurrency(kpis.totalRevenue)}</strong> comprises{' '}
            <strong className="text-[#13B8A6]">{formatCurrency(kpis.revenueBreakdown.interestIncome)}</strong> loan interest,{' '}
            <strong className="text-white">{formatCurrency(kpis.revenueBreakdown.premiumIncome)}</strong> insurance premiums, and{' '}
            <strong className="text-white">{formatCurrency(kpis.revenueBreakdown.feeIncome)}</strong> transaction fees.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/reports"
            className="rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            Open MIS Reports &rarr;
          </Link>
        </div>
      </div>

      {/* Primary Interactive Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Monthly Revenue Trends */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#10243A]">Revenue Trends</h3>
              <p className="text-xs text-slate-500">Loan interest, bancassurance premiums &amp; transaction fees</p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setRevenueMode('total')}
                className={`rounded-md px-2.5 py-1 ${revenueMode === 'total' ? 'bg-white text-[#10243A] shadow-2xs' : 'text-slate-500'}`}
              >
                Total
              </button>
              <button
                type="button"
                onClick={() => setRevenueMode('breakdown')}
                className={`rounded-md px-2.5 py-1 ${revenueMode === 'breakdown' ? 'bg-white text-[#10243A] shadow-2xs' : 'text-slate-500'}`}
              >
                Breakdown
              </button>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              {revenueMode === 'total' ? (
                <AreaChart data={charts.monthlyRevenue}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#13B8A6" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#13B8A6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(val: number) => formatCurrency(val)} />
                  <Area type="monotone" dataKey="revenue" name="Total Revenue" stroke="#13B8A6" strokeWidth={2.5} fill="url(#revGrad)" />
                </AreaChart>
              ) : (
                <BarChart data={charts.monthlyRevenue}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(val: number) => formatCurrency(val)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="interestIncome" stackId="rev" name="Loan Interest" fill="#10243A" />
                  <Bar dataKey="premiumIncome" stackId="rev" name="Insurance Premiums" fill="#13B8A6" />
                  <Bar dataKey="feeIncome" stackId="rev" name="Txn Fees" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Deposit vs Withdrawal Trends */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-[#10243A]">Deposit vs Withdrawal Trends</h3>
            <p className="text-xs text-slate-500">Settled credit inflows vs debit outflows</p>
          </div>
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

        {/* 3. Loan Distribution by Category */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#10243A]">Loan Distribution by Category</h3>
              <p className="text-xs text-slate-500">Exposure across credit product lines (click to open Loans)</p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setLoanCatMetric('amount')}
                className={`rounded-md px-2.5 py-1 ${loanCatMetric === 'amount' ? 'bg-white text-[#10243A] shadow-2xs' : 'text-slate-500'}`}
              >
                Amount
              </button>
              <button
                type="button"
                onClick={() => setLoanCatMetric('count')}
                className={`rounded-md px-2.5 py-1 ${loanCatMetric === 'count' ? 'bg-white text-[#10243A] shadow-2xs' : 'text-slate-500'}`}
              >
                Count
              </button>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.loanByCategory} layout="vertical" onClick={() => navigate('/loans')}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => (loanCatMetric === 'amount' ? `$${Math.round(v / 1000)}k` : String(v))}
                />
                <YAxis dataKey="category" type="category" width={85} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(val: number) => (loanCatMetric === 'amount' ? formatCurrency(val) : `${val} applications`)} />
                <Bar
                  dataKey={loanCatMetric}
                  name={loanCatMetric === 'amount' ? 'Portfolio Amount' : 'Applications'}
                  fill="#10243A"
                  radius={[0, 4, 4, 0]}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Customer Acquisition Trends */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#10243A]">Customer Acquisition Trends</h3>
              <p className="text-xs text-slate-500">Onboarding cadence and cumulative customer base</p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setAcqMode('new')}
                className={`rounded-md px-2.5 py-1 ${acqMode === 'new' ? 'bg-white text-[#10243A] shadow-2xs' : 'text-slate-500'}`}
              >
                New
              </button>
              <button
                type="button"
                onClick={() => setAcqMode('cumulative')}
                className={`rounded-md px-2.5 py-1 ${acqMode === 'cumulative' ? 'bg-white text-[#10243A] shadow-2xs' : 'text-slate-500'}`}
              >
                Cumulative
              </button>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              {acqMode === 'new' ? (
                <LineChart data={charts.customerAcquisition}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="customers" name="New Customers" stroke="#13B8A6" strokeWidth={2.5} dot={{ r: 4, fill: '#10243A' }} />
                </LineChart>
              ) : (
                <AreaChart data={charts.customerAcquisition}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="cumulative" name="Total Customers" stroke="#10243A" fill="#10243A" fillOpacity={0.14} strokeWidth={2.5} />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Secondary Interactive Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 5. Loan Status Distribution */}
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
                <Tooltip formatter={(val: number, name: string) => [`${val} applications`, name]} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Insurance Policy Distribution */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#10243A]">Insurance Distribution</h3>
              <p className="text-xs text-slate-500">By product category</p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setInsMetric('count')}
                className={`rounded-md px-2 py-0.5 ${insMetric === 'count' ? 'bg-white text-[#10243A] shadow-2xs' : 'text-slate-500'}`}
              >
                Policies
              </button>
              <button
                type="button"
                onClick={() => setInsMetric('coverage')}
                className={`rounded-md px-2 py-0.5 ${insMetric === 'coverage' ? 'bg-white text-[#10243A] shadow-2xs' : 'text-slate-500'}`}
              >
                Coverage
              </button>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.insuranceDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  allowDecimals={insMetric === 'coverage'}
                  tickFormatter={(v) => (insMetric === 'coverage' ? `$${Math.round(v / 1000000)}M` : String(v))}
                />
                <Tooltip formatter={(val: number) => (insMetric === 'coverage' ? formatCurrency(val) : `${val} policies`)} />
                <Bar dataKey={insMetric} name={insMetric === 'coverage' ? 'Total Coverage' : 'Policies'} fill="#13B8A6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 7. Transaction Volume Trends */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#10243A]">Transaction Volume Trends</h3>
          <p className="text-xs text-slate-500 mb-3">Combined settled volume in selected window</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.transactionVolume}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val: number) => formatCurrency(val)} />
                <Area type="monotone" dataKey="volume" name="Settled Volume" stroke="#10243A" fill="#10243A" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Interactive Operational Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Transactions */}
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#10243A]">Recent Transactions</h3>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setTxnFilter('all')}
                  className={`rounded px-2 py-0.5 ${txnFilter === 'all' ? 'bg-white text-[#10243A]' : 'text-slate-500'}`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setTxnFilter('flagged')}
                  className={`rounded px-2 py-0.5 ${txnFilter === 'flagged' ? 'bg-white text-rose-600' : 'text-slate-500'}`}
                >
                  Flagged
                </button>
              </div>
            </div>
            <Link to="/transactions" className="text-xs font-semibold text-[#13B8A6] hover:underline">
              View all &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {visibleTxns.slice(0, 7).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTxn(t)}
                className="w-full text-left px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
              >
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
              </button>
            ))}
            {visibleTxns.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-slate-500">No transactions match the selected filter.</p>
            )}
          </div>
        </div>

        {/* Pending Approvals */}
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[#10243A]">
              Pending Approvals ({kpis.pendingLoanApplications})
            </h3>
            <Link to="/loans" className="text-xs font-semibold text-[#13B8A6] hover:underline">
              Manage queue &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {lists.pendingApprovals.map((l) => (
              <div key={l.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#10243A] truncate">{l.customerName}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {l.id} &bull; {l.loanType} &bull; Credit: {l.creditScore} ({l.eligibilityStatus})
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#10243A]">{formatCurrency(l.requestedAmount)}</p>
                    <Badge label={l.status} className="mt-0.5" />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLoan(l);
                      setLoanNotes('');
                    }}
                    className="rounded-lg border border-slate-200 bg-white hover:border-[#13B8A6] p-1.5 text-slate-600 hover:text-[#0F9D8D]"
                    title="Quick Review"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
            {lists.pendingApprovals.length === 0 && (
              <div className="px-5 py-8 text-center text-xs text-slate-500">No pending loan approvals.</div>
            )}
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

        {/* Alerts & Notifications */}
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#10243A]">Alerts &amp; Notifications</h3>
              {lists.unreadAlertsCount > 0 && (
                <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                  {lists.unreadAlertsCount} unread
                </span>
              )}
            </div>
            <Link to="/notifications" className="text-xs font-semibold text-[#13B8A6] hover:underline">
              Notification center &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {lists.recentAlerts.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500 flex flex-col items-center">
                <CheckCircle2 className="h-6 w-6 text-emerald-500 mb-2" />
                All alerts have been reviewed.
              </div>
            ) : (
              lists.recentAlerts.map((a) => (
                <div
                  key={a.id}
                  onClick={() => navigate(a.link || '/notifications')}
                  className={`px-5 py-3 cursor-pointer hover:bg-slate-50/70 transition-colors flex items-start justify-between gap-3 ${
                    !a.read ? 'bg-teal-50/25' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-[#10243A] truncate">{a.title}</p>
                      <Badge
                        label={a.category}
                        tone={a.severity === 'critical' ? 'danger' : a.severity === 'warning' ? 'warning' : 'info'}
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-1">{a.message}</p>
                  </div>
                  {!a.read && (
                    <button
                      type="button"
                      onClick={(e) => handleMarkNotificationRead(a, e)}
                      title="Acknowledge & mark read"
                      className="shrink-0 rounded-md border border-slate-200 bg-white hover:border-[#13B8A6] px-2 py-1 text-[10px] font-semibold text-slate-600 hover:text-[#0F9D8D] inline-flex items-center gap-1"
                    >
                      <Check className="h-3 w-3" />
                      Read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Inline Transaction Details Modal */}
      <Modal
        open={Boolean(selectedTxn)}
        onClose={() => setSelectedTxn(null)}
        title={`Transaction Details — ${selectedTxn?.id}`}
        subtitle={`Reference: ${selectedTxn?.referenceNumber}`}
      >
        {selectedTxn && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100">
              <div><span className="text-slate-400 block">Customer</span><strong>{selectedTxn.customerName}</strong></div>
              <div><span className="text-slate-400 block">Account</span><strong className="font-mono">{selectedTxn.accountNumber}</strong></div>
              <div><span className="text-slate-400 block">Amount</span><strong>{formatCurrency(selectedTxn.amount)} ({selectedTxn.direction})</strong></div>
              <div><span className="text-slate-400 block">Method</span><strong>{selectedTxn.type}</strong></div>
              <div><span className="text-slate-400 block">Branch</span><strong>{selectedTxn.branch}</strong></div>
              <div><span className="text-slate-400 block">Status</span><Badge label={selectedTxn.status} /></div>
            </div>
            <div className="space-y-2">
              {selectedTxn.timeline.map((s, idx) => (
                <div key={idx} className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div>
                    <p className="font-semibold text-[#10243A]">{s.stage}</p>
                    <p className="text-slate-500">{s.note}</p>
                  </div>
                  <span className="text-slate-400">{formatDateTime(s.timestamp)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Inline Quick Loan Approval Modal */}
      <Modal
        open={Boolean(selectedLoan)}
        onClose={() => setSelectedLoan(null)}
        title={`Pending Loan Review — ${selectedLoan?.id}`}
        subtitle={`${selectedLoan?.customerName} • ${selectedLoan?.loanType}`}
      >
        {selectedLoan && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100">
              <div><span className="text-slate-400 block">Requested</span><strong className="text-sm">{formatCurrency(selectedLoan.requestedAmount)}</strong></div>
              <div><span className="text-slate-400 block">Rate / Tenure</span><strong>{selectedLoan.interestRate}% / {selectedLoan.tenureMonths}m</strong></div>
              <div><span className="text-slate-400 block">Credit Score</span><strong>{selectedLoan.creditScore}</strong></div>
              <div><span className="text-slate-400 block">Eligibility</span><Badge label={selectedLoan.eligibilityStatus} /></div>
            </div>
            <p className="text-slate-600"><strong>Purpose:</strong> {selectedLoan.purpose}</p>
            {canApproveLoans ? (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <textarea
                  rows={2}
                  value={loanNotes}
                  onChange={(e) => setLoanNotes(e.target.value)}
                  placeholder="Optional underwriting decision note..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={loanActing}
                    onClick={() => handleQuickLoanAction('reject')}
                    className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-2 font-semibold text-white"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={loanActing}
                    onClick={() => handleQuickLoanAction('approve')}
                    className="rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] px-4 py-2 font-semibold text-white"
                  >
                    Approve Loan
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLoan(null);
                    navigate('/loans');
                  }}
                  className="rounded-lg bg-[#10243A] px-4 py-2 font-semibold text-white"
                >
                  Open in Loan Management &rarr;
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
