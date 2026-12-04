import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Clock, Download, Eye, Search, ShieldAlert, XCircle } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { KpiCard } from '../components/ui/KpiCard';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { EmptyState, LoadingState } from '../components/ui/States';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, downloadAuthenticatedCsv } from '../lib/api';
import { formatCurrency, formatDateTime, formatNumber } from '../lib/format';
import { Transaction } from '../types';

const PAGE_SIZE = 15;

export function TransactionsPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [page, setPage] = useState(1);

  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);

  const canReview = hasPermission('compliance:write');

  const fetchTxns = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ transactions: Transaction[] }>('/api/transactions');
      setTransactions(res.transactions);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTxns();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const min = minAmount ? Number(minAmount) : null;
    const max = maxAmount ? Number(maxAmount) : null;

    return transactions.filter((t) => {
      if (typeFilter && t.type !== typeFilter) return false;
      if (statusFilter && t.status !== statusFilter) return false;
      const d = t.transactionDate.slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      if (min !== null && t.amount < min) return false;
      if (max !== null && t.amount > max) return false;
      if (q) {
        const hay = `${t.id} ${t.customerName} ${t.referenceNumber} ${t.accountNumber} ${t.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, search, typeFilter, statusFilter, dateFrom, dateTo, minAmount, maxAmount]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, statusFilter, dateFrom, dateTo, minAmount, maxAmount]);

  const handleExportCsv = async () => {
    try {
      await downloadAuthenticatedCsv('/api/transactions/export/csv', 'finnova-transactions-demo.csv');
      toast('CSV Exported', 'Transaction dataset downloaded.', 'success');
    } catch {
      toast('Export Failed', 'Unable to download CSV file.', 'error');
    }
  };

  const handleUpdateStatus = async (txn: Transaction, status: Transaction['status']) => {
    try {
      const res = await apiRequest<{ transaction: Transaction }>(`/api/transactions/${txn.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSelectedTxn(res.transaction);
      toast('Transaction Updated', `${txn.id} status changed to ${status}.`, 'success');
      await fetchTxns();
    } catch (err) {
      toast('Update Failed', err instanceof Error ? err.message : 'Unable to update status.', 'error');
    }
  };

  const settledVol = transactions.filter((t) => t.status === 'Successful').reduce((s, t) => s + t.amount, 0);
  const reviewCount = transactions.filter((t) => t.status === 'Under Review').length;
  const failedCount = transactions.filter((t) => t.status === 'Failed').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transaction Monitoring"
        description="Monitor simulated deposits, withdrawals, NEFT, RTGS, IMPS, UPI, and card payments with timeline auditability."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Transactions' }]}
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-[#10243A] shadow-xs"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total Transactions" value={formatNumber(transactions.length)} icon={ArrowLeftRight} accent="navy" />
        <KpiCard label="Settled Volume" value={formatCurrency(settledVol, true)} icon={CheckCircle2} accent="teal" />
        <KpiCard label="Under Review" value={formatNumber(reviewCount)} icon={ShieldAlert} accent="amber" />
        <KpiCard label="Failed Transactions" value={formatNumber(failedCount)} icon={XCircle} accent="rose" />
      </div>

      {/* Filter Panel */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, customer, reference..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:bg-white focus:border-[#13B8A6] focus:outline-none"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by transaction type"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Types</option>
            <option value="Deposit">Deposit</option>
            <option value="Withdrawal">Withdrawal</option>
            <option value="NEFT">NEFT</option>
            <option value="RTGS">RTGS</option>
            <option value="IMPS">IMPS</option>
            <option value="UPI">UPI</option>
            <option value="Card Payment">Card Payment</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by transaction status"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="Successful">Successful</option>
            <option value="Pending">Pending</option>
            <option value="Under Review">Under Review</option>
            <option value="Failed">Failed</option>
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-slate-500 font-medium">Amount Range ($):</span>
          <input
            type="number"
            placeholder="Min $"
            value={minAmount}
            onChange={(e) => setMinAmount(e.target.value)}
            className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
          />
          <input
            type="number"
            placeholder="Max $"
            value={maxAmount}
            onChange={(e) => setMaxAmount(e.target.value)}
            className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
          />
          {(search || typeFilter || statusFilter || dateFrom || dateTo || minAmount || maxAmount) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setTypeFilter('');
                setStatusFilter('');
                setDateFrom('');
                setDateTo('');
                setMinAmount('');
                setMaxAmount('');
              }}
              className="text-xs font-semibold text-[#13B8A6] hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading transaction ledger..." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No transactions match criteria" description="Modify your date, amount, or status filters." />
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Type / Method</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A]">{t.id}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(t.transactionDate)}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-[#10243A] block">{t.customerName}</span>
                      <span className="font-mono text-[11px] text-slate-400">{t.accountNumber}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold text-slate-700">{t.type}</span>
                      <span className="block text-[11px] text-slate-400">{t.paymentMethod}</span>
                    </td>
                    <td className={`px-4 py-3 font-bold whitespace-nowrap ${t.direction === 'Credit' ? 'text-emerald-600' : 'text-[#10243A]'}`}>
                      {t.direction === 'Credit' ? '+' : '-'}{formatCurrency(t.amount)}
                    </td>
                    <td className="px-4 py-3"><Badge label={t.status} /></td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{t.referenceNumber}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedTxn(t)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-[#0F9D8D]"
                        title="View Transaction Timeline"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </div>
      )}

      {/* Transaction Detail & Timeline Modal */}
      <Modal
        open={Boolean(selectedTxn)}
        onClose={() => setSelectedTxn(null)}
        title={`Transaction Details — ${selectedTxn?.id}`}
        subtitle={`Reference: ${selectedTxn?.referenceNumber}`}
      >
        {selectedTxn && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100 text-xs">
              <div>
                <span className="text-slate-400 block">Customer</span>
                <span className="font-semibold text-[#10243A]">{selectedTxn.customerName}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Account</span>
                <span className="font-mono font-semibold text-[#10243A]">{selectedTxn.accountNumber}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Amount</span>
                <span className="text-sm font-bold text-[#10243A]">{formatCurrency(selectedTxn.amount)} ({selectedTxn.direction})</span>
              </div>
              <div>
                <span className="text-slate-400 block">Method / Type</span>
                <span className="font-medium">{selectedTxn.type} / {selectedTxn.paymentMethod}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Branch</span>
                <span className="font-medium">{selectedTxn.branch}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Status</span>
                <Badge label={selectedTxn.status} className="mt-0.5" />
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Transaction Processing Timeline</h4>
              <div className="space-y-3">
                {selectedTxn.timeline.map((step, i) => (
                  <div key={`${step.stage}-${i}`} className="flex items-start gap-3">
                    <div
                      className={`mt-1 h-5 w-5 rounded-full flex items-center justify-center text-white shrink-0 ${
                        step.status === 'completed'
                          ? 'bg-emerald-500'
                          : step.status === 'failed'
                          ? 'bg-rose-500'
                          : step.status === 'review'
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                    </div>
                    <div className="flex-1 border-b border-slate-100 pb-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-[#10243A]">{step.stage}</p>
                        <span className="text-[11px] text-slate-400">{formatDateTime(step.timestamp)}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{step.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {canReview && selectedTxn.status === 'Under Review' && (
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedTxn, 'Failed')}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Mark Failed
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedTxn, 'Successful')}
                  className="rounded-lg bg-[#13B8A6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F9D8D]"
                >
                  Clear &amp; Approve (Simulated)
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
