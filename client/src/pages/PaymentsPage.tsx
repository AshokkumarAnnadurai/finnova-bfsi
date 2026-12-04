import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, CreditCard, Plus, RefreshCw, Repeat, Search, XCircle } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { KpiCard } from '../components/ui/KpiCard';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { EmptyState, LoadingState } from '../components/ui/States';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatCurrency, formatDate, formatNumber } from '../lib/format';
import { BankAccount, Customer, PaymentRecord } from '../types';

const PAGE_SIZE = 10;

interface PaymentKpis {
  totalProcessedVolume: number;
  completedCount: number;
  scheduledCount: number;
  recurringCount: number;
  failedCount: number;
  pendingRequests: number;
}

export function PaymentsPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [kpis, setKpis] = useState<PaymentKpis | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewTab, setViewTab] = useState<'all' | 'One-Time' | 'Request' | 'Scheduled' | 'Recurring' | 'Failed'>('all');
  const [methodFilter, setMethodFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    customerId: '',
    fromAccountNumber: '',
    beneficiaryName: '',
    beneficiaryAccount: 'EXT-889012',
    amount: 2500,
    method: 'NEFT' as PaymentRecord['method'],
    category: 'One-Time' as PaymentRecord['category'],
    frequency: 'Once' as PaymentRecord['frequency'],
    scheduledDate: new Date().toISOString().slice(0, 10),
  });
  const [submitting, setSubmitting] = useState(false);

  const canWrite = hasPermission('payments:write');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [payRes, custRes, accRes] = await Promise.all([
        apiRequest<{ payments: PaymentRecord[]; kpis: PaymentKpis }>('/api/payments'),
        apiRequest<{ customers: Customer[] }>('/api/customers'),
        apiRequest<{ accounts: BankAccount[] }>('/api/accounts'),
      ]);
      setPayments(payRes.payments);
      setKpis(payRes.kpis);
      setCustomers(custRes.customers);
      setAccounts(accRes.accounts);
      if (custRes.customers.length > 0 && !form.customerId) {
        const c = custRes.customers[0];
        setForm((p) => ({
          ...p,
          customerId: c.id,
          fromAccountNumber: c.primaryAccountNumber,
        }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (viewTab === 'Failed' && p.status !== 'Failed') return false;
      if (viewTab !== 'all' && viewTab !== 'Failed' && p.category !== viewTab) return false;
      if (methodFilter && p.method !== methodFilter) return false;
      if (q && !`${p.id} ${p.customerName} ${p.beneficiaryName} ${p.referenceNumber}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [payments, viewTab, methodFilter, search]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [viewTab, methodFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.beneficiaryName.trim()) {
      toast('Validation Error', 'Enter a beneficiary name.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      toast('Payment Simulated', `${form.category} ${form.method} instruction recorded.`, 'success');
      setModalOpen(false);
      await fetchData();
    } catch (err) {
      toast('Failed', err instanceof Error ? err.message : 'Unable to create payment.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = async (p: PaymentRecord) => {
    try {
      await apiRequest(`/api/payments/${p.id}/retry`, { method: 'POST' });
      toast('Retry Completed', `${p.id} marked Completed (Simulated).`, 'success');
      await fetchData();
    } catch (err) {
      toast('Retry Failed', err instanceof Error ? err.message : 'Unable to retry payment.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments Management"
        description="Simulated UPI, NEFT, RTGS, IMPS, Debit Card, and Credit Card payment history, requests, schedules, and retries."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Payments' }]}
        actions={
          canWrite && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] hover:bg-[#163250] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Simulate Payment
            </button>
          )
        }
      />

      {kpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <KpiCard label="Processed Volume" value={formatCurrency(kpis.totalProcessedVolume, true)} icon={CreditCard} accent="teal" />
          <KpiCard label="Completed Payments" value={formatNumber(kpis.completedCount)} icon={CheckCircle2} accent="emerald" />
          <KpiCard label="Scheduled Payments" value={formatNumber(kpis.scheduledCount)} icon={CalendarClock} accent="navy" />
          <KpiCard label="Recurring Mandates" value={formatNumber(kpis.recurringCount)} icon={Repeat} accent="teal" />
          <KpiCard label="Failed / Attention" value={formatNumber(kpis.failedCount)} icon={XCircle} accent="rose" />
        </div>
      )}

      {/* Tabs & Filters */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col xl:flex-row gap-3 justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'all', label: 'All Payments' },
            { key: 'One-Time', label: 'History' },
            { key: 'Request', label: 'Payment Requests' },
            { key: 'Scheduled', label: 'Scheduled' },
            { key: 'Recurring', label: 'Recurring' },
            { key: 'Failed', label: 'Failed Monitoring' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setViewTab(t.key as typeof viewTab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewTab === t.key ? 'bg-[#10243A] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search beneficiary, customer..."
              className="rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-[#13B8A6] focus:outline-none"
            />
          </div>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            aria-label="Filter by payment method"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="">All Methods</option>
            <option value="UPI">UPI</option>
            <option value="NEFT">NEFT</option>
            <option value="RTGS">RTGS</option>
            <option value="IMPS">IMPS</option>
            <option value="Debit Card">Debit Card</option>
            <option value="Credit Card">Credit Card</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading payment operations..." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No payments found" description="Try another payment tab or clear your search filter." />
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Payment ID</th>
                  <th className="px-4 py-3">Customer / Source</th>
                  <th className="px-4 py-3">Beneficiary</th>
                  <th className="px-4 py-3">Method &amp; Type</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Date / Frequency</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A]">{p.id}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-[#10243A] block">{p.customerName}</span>
                      <span className="font-mono text-[11px] text-slate-400">{p.fromAccountNumber}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold text-slate-700 block">{p.beneficiaryName}</span>
                      <span className="font-mono text-[11px] text-slate-400">{p.beneficiaryAccount}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold text-[#10243A]">{p.method}</span>
                      <span className="block text-[11px] text-slate-400">{p.category}</span>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#10243A]">{formatCurrency(p.amount)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      <span>{formatDate(p.scheduledDate)}</span>
                      <span className="block text-[11px] text-slate-400">{p.frequency}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge label={p.status} />
                      {p.failureReason && <p className="text-[11px] text-rose-600 mt-0.5 max-w-[180px]">{p.failureReason}</p>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canWrite && p.status === 'Failed' ? (
                        <button
                          type="button"
                          onClick={() => handleRetry(p)}
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-50 hover:bg-teal-100 px-2.5 py-1.5 text-xs font-semibold text-[#0F9D8D]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Retry
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-400">{p.referenceNumber}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </div>
      )}

      {/* Simulate Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Initiate / Schedule Payment (Simulated)"
        subtitle="DEMO ONLY — No external payment gateways or real funds are accessed"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
            <select
              value={form.customerId}
              onChange={(e) => {
                const cust = customers.find((c) => c.id === e.target.value);
                const acc = accounts.find((a) => a.customerId === e.target.value);
                setForm({
                  ...form,
                  customerId: e.target.value,
                  fromAccountNumber: acc?.accountNumber || cust?.primaryAccountNumber || '',
                });
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.fullName} ({c.primaryAccountNumber})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Beneficiary Name *</label>
              <input
                type="text"
                required
                value={form.beneficiaryName}
                onChange={(e) => setForm({ ...form, beneficiaryName: e.target.value })}
                placeholder="e.g. Apex Cloud Services"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Beneficiary Account</label>
              <input
                type="text"
                required
                value={form.beneficiaryAccount}
                onChange={(e) => setForm({ ...form, beneficiaryAccount: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
              <select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value as PaymentRecord['method'] })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="UPI">UPI</option>
                <option value="NEFT">NEFT</option>
                <option value="RTGS">RTGS</option>
                <option value="IMPS">IMPS</option>
                <option value="Debit Card">Debit Card</option>
                <option value="Credit Card">Credit Card</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Instruction Type</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as PaymentRecord['category'] })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="One-Time">One-Time</option>
                <option value="Request">Payment Request</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Recurring">Recurring</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount ($)</label>
              <input
                type="number"
                min={1}
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Scheduled Date</label>
              <input
                type="date"
                value={form.scheduledDate}
                onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Submitting...' : 'Submit Simulation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
