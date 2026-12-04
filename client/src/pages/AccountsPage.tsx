import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Edit2,
  Eye,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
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
import { BankAccount, Customer, Transaction } from '../types';

const PAGE_SIZE = 12;

export function AccountsPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();

  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    customerId: '',
    accountType: 'Savings Account' as BankAccount['accountType'],
    initialDeposit: 5000,
    branch: 'HQ - Manhattan Central',
    nomineeName: 'Primary Nominee',
  });

  const [editAccount, setEditAccount] = useState<BankAccount | null>(null);
  const [editForm, setEditForm] = useState({
    branch: '',
    status: 'Active' as BankAccount['status'],
    nomineeName: '',
    interestRate: 3.5,
  });

  const [statementData, setStatementData] = useState<{ account: BankAccount; transactions: Transaction[] } | null>(null);

  const [simOpen, setSimOpen] = useState(false);
  const [simForm, setSimForm] = useState({
    operation: 'Deposit' as 'Deposit' | 'Withdrawal' | 'Internal Transfer',
    sourceAccountId: '',
    destinationAccountId: '',
    amount: 1500,
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const canWrite = hasPermission('accounts:write');
  const canTransact = hasPermission('accounts:transact');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [accRes, custRes] = await Promise.all([
        apiRequest<{ accounts: BankAccount[] }>('/api/accounts'),
        apiRequest<{ customers: Customer[] }>('/api/customers'),
      ]);
      setAccounts(accRes.accounts);
      setCustomers(custRes.customers);
      if (custRes.customers.length > 0 && !createForm.customerId) {
        setCreateForm((prev) => ({ ...prev, customerId: custRes.customers[0].id }));
      }
      if (accRes.accounts.length > 1 && !simForm.sourceAccountId) {
        setSimForm((prev) => ({
          ...prev,
          sourceAccountId: accRes.accounts[0].id,
          destinationAccountId: accRes.accounts[1].id,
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
    return accounts.filter((a) => {
      if (typeFilter && a.accountType !== typeFilter) return false;
      if (statusFilter && a.status !== statusFilter) return false;
      if (q) {
        const hay = `${a.accountNumber} ${a.customerName} ${a.branch} ${a.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accounts, search, typeFilter, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, statusFilter]);

  const openStatement = async (acc: BankAccount) => {
    try {
      const res = await apiRequest<{ account: BankAccount; transactions: Transaction[] }>(`/api/accounts/${acc.id}`);
      setStatementData(res);
    } catch (err) {
      toast('Error', err instanceof Error ? err.message : 'Unable to load statement.', 'error');
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/accounts', {
        method: 'POST',
        body: JSON.stringify(createForm),
      });
      toast('Account Created', `${createForm.accountType} opened in DEMO environment.`, 'success');
      setCreateOpen(false);
      await fetchData();
    } catch (err) {
      toast('Create Failed', err instanceof Error ? err.message : 'Unable to open account.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAccount) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/accounts/${editAccount.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      toast('Account Updated', `${editAccount.accountNumber} details saved.`, 'success');
      setEditAccount(null);
      await fetchData();
    } catch (err) {
      toast('Update Failed', err instanceof Error ? err.message : 'Unable to update account.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (simForm.amount <= 0) {
      toast('Validation Error', 'Enter a positive simulation amount.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/accounts/simulate-transaction', {
        method: 'POST',
        body: JSON.stringify(simForm),
      });
      toast(
        'Simulated Transaction Posted',
        `${simForm.operation} of ${formatCurrency(simForm.amount)} recorded in demo ledger.`,
        'success'
      );
      setSimOpen(false);
      await fetchData();
    } catch (err) {
      toast('Simulation Failed', err instanceof Error ? err.message : 'Transaction rejected.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const totalDeposits = accounts.filter((a) => a.status !== 'Closed').reduce((s, a) => s + a.balance, 0);
  const activeCount = accounts.filter((a) => a.status === 'Active').length;
  const fdBalance = accounts
    .filter((a) => a.accountType === 'Fixed Deposit' || a.accountType === 'Recurring Deposit')
    .reduce((s, a) => s + a.balance, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Banking & Account Management"
        description="Manage deposit accounts, statements, status controls, and simulated deposits, withdrawals, or internal transfers."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Accounts' }]}
        actions={
          <>
            {canTransact && (
              <button
                type="button"
                onClick={() => setSimOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
              >
                <ArrowLeftRight className="h-4 w-4" />
                Simulate Transaction
              </button>
            )}
            {canWrite && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] hover:bg-[#163250] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
              >
                <Plus className="h-4 w-4" />
                Create Account
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total Accounts" value={formatNumber(accounts.length)} icon={Wallet} accent="navy" />
        <KpiCard label="Active Accounts" value={formatNumber(activeCount)} icon={Building2} accent="emerald" />
        <KpiCard label="Total Deposit Balance" value={formatCurrency(totalDeposits, true)} icon={Wallet} accent="teal" />
        <KpiCard label="Term Deposits (FD/RD)" value={formatCurrency(fdBalance, true)} icon={ArrowLeftRight} accent="navy" />
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col md:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search account number, customer, or branch..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#13B8A6] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2.5">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by account type"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Account Types</option>
            <option value="Savings Account">Savings Account</option>
            <option value="Current Account">Current Account</option>
            <option value="Fixed Deposit">Fixed Deposit</option>
            <option value="Recurring Deposit">Recurring Deposit</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by account status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Dormant">Dormant</option>
            <option value="Frozen">Frozen</option>
            <option value="Closed">Closed</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading banking accounts..." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No accounts match filters" description="Adjust your search or status filter." />
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Account Number</th>
                  <th className="px-4 py-3">Customer Name</th>
                  <th className="px-4 py-3">Account Type</th>
                  <th className="px-4 py-3">Available Balance</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Opening Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A]">{a.accountNumber}</td>
                    <td className="px-4 py-3 font-medium text-[#10243A]">{a.customerName}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{a.accountType}</td>
                    <td className="px-4 py-3 font-bold text-[#10243A]">{formatCurrency(a.balance)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{a.branch}</td>
                    <td className="px-4 py-3"><Badge label={a.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(a.openingDate)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openStatement(a)}
                          title="View Statement & Details"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-[#0F9D8D]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditAccount(a);
                              setEditForm({
                                branch: a.branch,
                                status: a.status,
                                nomineeName: a.nomineeName,
                                interestRate: a.interestRate,
                              });
                            }}
                            title="Edit Account & Status"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#10243A]"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </div>
      )}

      {/* Create Account Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Open New Bank Account (Simulated)"
        subtitle="Creates a sample account under the selected customer"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
            <select
              value={createForm.customerId}
              onChange={(e) => setCreateForm({ ...createForm, customerId: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.id})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Account Type</label>
              <select
                value={createForm.accountType}
                onChange={(e) => setCreateForm({ ...createForm, accountType: e.target.value as BankAccount['accountType'] })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="Savings Account">Savings Account</option>
                <option value="Current Account">Current Account</option>
                <option value="Fixed Deposit">Fixed Deposit</option>
                <option value="Recurring Deposit">Recurring Deposit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Opening Deposit ($)</label>
              <input
                type="number"
                min={0}
                value={createForm.initialDeposit}
                onChange={(e) => setCreateForm({ ...createForm, initialDeposit: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Branch</label>
              <select
                value={createForm.branch}
                onChange={(e) => setCreateForm({ ...createForm, branch: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option>HQ - Manhattan Central</option>
                <option>Midtown Financial Center</option>
                <option>Chicago Loop Branch</option>
                <option>Boston Harbor Branch</option>
                <option>San Francisco Bay Hub</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nominee Name</label>
              <input
                type="text"
                value={createForm.nomineeName}
                onChange={(e) => setCreateForm({ ...createForm, nomineeName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-[#10243A] px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Account Modal */}
      <Modal
        open={Boolean(editAccount)}
        onClose={() => setEditAccount(null)}
        title={`Manage Account — ${editAccount?.accountNumber}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleEditAccount} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Account Status</label>
            <select
              value={editForm.status}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value as BankAccount['status'] })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="Active">Active</option>
              <option value="Dormant">Dormant</option>
              <option value="Frozen">Frozen</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Branch</label>
            <input
              type="text"
              value={editForm.branch}
              onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nominee Name</label>
              <input
                type="text"
                value={editForm.nomineeName}
                onChange={(e) => setEditForm({ ...editForm, nomineeName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Interest Rate (%)</label>
              <input
                type="number"
                step="0.1"
                value={editForm.interestRate}
                onChange={(e) => setEditForm({ ...editForm, interestRate: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setEditAccount(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-[#10243A] px-4 py-2 text-sm font-semibold text-white">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Account Statement Modal */}
      <Modal
        open={Boolean(statementData)}
        onClose={() => setStatementData(null)}
        title={`Account Statement — ${statementData?.account.accountNumber}`}
        subtitle={`${statementData?.account.customerName} • ${statementData?.account.accountType}`}
        maxWidth="max-w-3xl"
      >
        {statementData && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100 text-xs">
              <div>
                <span className="text-slate-400 block">Available Balance</span>
                <span className="text-base font-bold text-[#10243A]">{formatCurrency(statementData.account.balance)}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Interest Rate</span>
                <span className="font-semibold text-[#10243A]">{statementData.account.interestRate}% p.a.</span>
              </div>
              <div>
                <span className="text-slate-400 block">Branch</span>
                <span className="font-semibold text-[#10243A]">{statementData.account.branch}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Status</span>
                <Badge label={statementData.account.status} className="mt-0.5" />
              </div>
            </div>

            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Account Transaction History</h4>
            <div className="max-h-72 overflow-y-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Reference</th>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2">Amount</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {statementData.transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(t.transactionDate)}</td>
                      <td className="px-3 py-2 font-mono">{t.referenceNumber}</td>
                      <td className="px-3 py-2">{t.description}</td>
                      <td className={`px-3 py-2 font-bold ${t.direction === 'Credit' ? 'text-emerald-600' : 'text-[#10243A]'}`}>
                        {t.direction === 'Credit' ? '+' : '-'}{formatCurrency(t.amount)}
                      </td>
                      <td className="px-3 py-2"><Badge label={t.status} /></td>
                    </tr>
                  ))}
                  {statementData.transactions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">No transactions recorded yet for this account.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Transaction Simulation Modal */}
      <Modal
        open={simOpen}
        onClose={() => setSimOpen(false)}
        title="Simulate Banking Transaction"
        subtitle="DEMO ONLY — Updates sample account balances and creates simulated ledger entries"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSimulateTxn} className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Simulated environment notice: No real banking rails or external funds are moved.
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Operation Type</label>
            <div className="grid grid-cols-3 gap-2">
              {(['Deposit', 'Withdrawal', 'Internal Transfer'] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setSimForm({ ...simForm, operation: op })}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    simForm.operation === op
                      ? 'border-[#13B8A6] bg-teal-50 text-[#0F9D8D]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {op}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {simForm.operation === 'Deposit' ? 'Target Account' : 'Source Account'}
            </label>
            <select
              value={simForm.sourceAccountId}
              onChange={(e) => setSimForm({ ...simForm, sourceAccountId: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {accounts.filter((a) => a.status === 'Active').map((a) => (
                <option key={a.id} value={a.id}>
                  {a.accountNumber} — {a.customerName} ({formatCurrency(a.balance)})
                </option>
              ))}
            </select>
          </div>

          {simForm.operation === 'Internal Transfer' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Destination Account</label>
              <select
                value={simForm.destinationAccountId}
                onChange={(e) => setSimForm({ ...simForm, destinationAccountId: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {accounts
                  .filter((a) => a.status === 'Active' && a.id !== simForm.sourceAccountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.accountNumber} — {a.customerName} ({formatCurrency(a.balance)})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (USD) *</label>
              <input
                type="number"
                min={1}
                required
                value={simForm.amount}
                onChange={(e) => setSimForm({ ...simForm, amount: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Narration / Note</label>
              <input
                type="text"
                value={simForm.description}
                onChange={(e) => setSimForm({ ...simForm, description: e.target.value })}
                placeholder="Optional memo"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setSimOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Simulating...' : `Execute ${simForm.operation}`}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
