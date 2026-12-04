import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileWarning,
  Plus,
  Search,
  ShieldAlert,
  UserX,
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
import { formatCurrency, formatDateTime, formatNumber } from '../lib/format';
import { AuditLog, ComplianceCase, Customer, Transaction } from '../types';

const PAGE_SIZE = 10;

interface ComplianceKpis {
  totalFlaggedTransactions: number;
  pendingKycVerifications: number;
  highRiskCustomers: number;
  openComplianceCases: number;
  resolvedComplianceCases: number;
}

export function CompliancePage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<'cases' | 'kyc' | 'transactions' | 'audit'>('cases');
  const [cases, setCases] = useState<ComplianceCase[]>([]);
  const [kpis, setKpis] = useState<ComplianceKpis | null>(null);
  const [pendingKyc, setPendingKyc] = useState<Customer[]>([]);
  const [flaggedTxns, setFlaggedTxns] = useState<Transaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  const [riskFilter, setRiskFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [selectedCase, setSelectedCase] = useState<ComplianceCase | null>(null);
  const [caseStatus, setCaseStatus] = useState<ComplianceCase['status']>('Under Investigation');
  const [caseNotes, setCaseNotes] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [newCase, setNewCase] = useState({
    title: '',
    alertType: 'AML Structuring',
    customerId: '',
    riskCategory: 'High' as ComplianceCase['riskCategory'],
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const canWrite = hasPermission('compliance:write');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [compRes, custRes] = await Promise.all([
        apiRequest<{
          cases: ComplianceCase[];
          kpis: ComplianceKpis;
          pendingKycCustomers: Customer[];
          flaggedTransactions: Transaction[];
          auditLogs: AuditLog[];
        }>('/api/compliance'),
        apiRequest<{ customers: Customer[] }>('/api/customers'),
      ]);
      setCases(compRes.cases);
      setKpis(compRes.kpis);
      setPendingKyc(compRes.pendingKycCustomers);
      setFlaggedTxns(compRes.flaggedTransactions);
      setAuditLogs(compRes.auditLogs);
      setCustomers(custRes.customers);
      if (custRes.customers.length > 0 && !newCase.customerId) {
        setNewCase((p) => ({ ...p, customerId: custRes.customers[0].id }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (riskFilter && c.riskCategory !== riskFilter) return false;
      if (statusFilter && c.status !== statusFilter) return false;
      if (q && !`${c.id} ${c.title} ${c.customerName} ${c.alertType}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cases, riskFilter, statusFilter, search]);

  const paginatedCases = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredCases.slice(start, start + PAGE_SIZE);
  }, [filteredCases, page]);

  useEffect(() => {
    setPage(1);
  }, [tab, riskFilter, statusFilter, search]);

  const handleUpdateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ caseItem: ComplianceCase }>(`/api/compliance/cases/${selectedCase.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: caseStatus, resolutionNotes: caseNotes }),
      });
      setSelectedCase(res.caseItem);
      toast('Case Updated', `${selectedCase.id} marked as ${caseStatus}.`, 'success');
      await fetchData();
    } catch (err) {
      toast('Update Failed', err instanceof Error ? err.message : 'Unable to update case.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/compliance/cases', {
        method: 'POST',
        body: JSON.stringify(newCase),
      });
      toast('Compliance Case Opened', 'Added to investigation queue.', 'success');
      setCreateOpen(false);
      setNewCase((p) => ({ ...p, title: '', description: '' }));
      await fetchData();
    } catch (err) {
      toast('Error', err instanceof Error ? err.message : 'Unable to create case.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleKycDecision = async (customerId: string, kycStatus: 'Verified' | 'Rejected') => {
    try {
      await apiRequest(`/api/compliance/kyc/${customerId}`, {
        method: 'PATCH',
        body: JSON.stringify({ kycStatus }),
      });
      toast('KYC Decision Saved', `Customer ${customerId} marked ${kycStatus}.`, 'success');
      await fetchData();
    } catch (err) {
      toast('Error', err instanceof Error ? err.message : 'Unable to update KYC.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Risk & Compliance Management"
        description="KYC governance, simulated AML alerting, customer risk scoring, and compliance case investigation."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Risk & Compliance' }]}
        actions={
          canWrite && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] hover:bg-[#163250] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Open Compliance Case
            </button>
          )
        }
      />

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
        <span>
          <strong>Demonstrative Simulation Notice:</strong> FinNova does not perform legally certified AML screening or
          regulatory compliance reporting. Alerts and risk scores are simulated for stakeholder demonstration.
        </span>
      </div>

      {kpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <KpiCard label="Flagged Transactions" value={formatNumber(kpis.totalFlaggedTransactions)} icon={FileWarning} accent="rose" />
          <KpiCard label="Pending KYC Verifications" value={formatNumber(kpis.pendingKycVerifications)} icon={UserX} accent="amber" />
          <KpiCard label="High-Risk Customers" value={formatNumber(kpis.highRiskCustomers)} icon={ShieldAlert} accent="rose" />
          <KpiCard label="Open Compliance Cases" value={formatNumber(kpis.openComplianceCases)} icon={AlertTriangle} accent="amber" />
          <KpiCard label="Resolved Cases" value={formatNumber(kpis.resolvedComplianceCases)} icon={CheckCircle2} accent="emerald" />
        </div>
      )}

      {/* Tabs & Filters */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col xl:flex-row gap-3 justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'cases', label: `Compliance Cases (${cases.length})` },
            { key: 'kyc', label: `KYC Queue (${pendingKyc.length})` },
            { key: 'transactions', label: `Flagged Transactions (${flaggedTxns.length})` },
            { key: 'audit', label: `Audit Logs (${auditLogs.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                tab === t.key ? 'bg-[#10243A] text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'cases' && (
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search case or customer..."
                className="rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              aria-label="Filter by risk category"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
            >
              <option value="">All Risk Levels</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by case status"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="Open">Open</option>
              <option value="Under Investigation">Under Investigation</option>
              <option value="Escalated">Escalated</option>
              <option value="Resolved">Resolved</option>
              <option value="Dismissed">Dismissed</option>
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingState label="Loading compliance & risk telemetry..." />
      ) : tab === 'cases' ? (
        filteredCases.length === 0 ? (
          <EmptyState title="No compliance cases found" description="Adjust your risk or status filters." />
        ) : (
          <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Case ID</th>
                    <th className="px-4 py-3">Alert Type &amp; Title</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Risk Level</th>
                    <th className="px-4 py-3">Assigned Officer</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Investigate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedCases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A]">{c.id}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-[#10243A] block text-xs">{c.alertType}</span>
                        <span className="text-xs text-slate-500">{c.title}</span>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#10243A]">{c.customerName}</td>
                      <td className="px-4 py-3"><Badge label={`${c.riskCategory} (${c.riskScore})`} tone={c.riskCategory === 'Low' ? 'success' : c.riskCategory === 'Medium' ? 'warning' : 'danger'} /></td>
                      <td className="px-4 py-3 text-xs text-slate-600">{c.assignedTo}</td>
                      <td className="px-4 py-3"><Badge label={c.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCase(c);
                            setCaseStatus(c.status);
                            setCaseNotes(c.resolutionNotes || '');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-[#0F9D8D] px-2.5 py-1.5 text-xs font-semibold text-[#10243A]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} totalItems={filteredCases.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
          </div>
        )
      ) : tab === 'kyc' ? (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">Customer ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Segment</th>
                <th className="px-4 py-3">Risk Score</th>
                <th className="px-4 py-3">Current KYC</th>
                <th className="px-4 py-3 text-right">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pendingKyc.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{c.id}</td>
                  <td className="px-4 py-3 font-medium text-[#10243A]">{c.fullName}</td>
                  <td className="px-4 py-3 text-xs">{c.customerType}</td>
                  <td className="px-4 py-3"><Badge label={`${c.riskCategory} (${c.riskScore})`} tone={c.riskCategory === 'Low' ? 'success' : 'warning'} /></td>
                  <td className="px-4 py-3"><Badge label={c.kycStatus} /></td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {canWrite && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleKycDecision(c.id, 'Verified')}
                          className="rounded-lg bg-[#13B8A6] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0F9D8D]"
                        >
                          Verify KYC
                        </button>
                        <button
                          type="button"
                          onClick={() => handleKycDecision(c.id, 'Rejected')}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'transactions' ? (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">TXN ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {flaggedTxns.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{t.id}</td>
                  <td className="px-4 py-3 font-medium">{t.customerName}</td>
                  <td className="px-4 py-3 text-xs">{t.type}</td>
                  <td className="px-4 py-3 font-bold">{formatCurrency(t.amount)}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(t.transactionDate)}</td>
                  <td className="px-4 py-3"><Badge label={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDateTime(log.timestamp)}</td>
                  <td className="px-4 py-3 font-semibold text-[#10243A]">{log.actorName} ({log.actorRole})</td>
                  <td className="px-4 py-3">{log.module}</td>
                  <td className="px-4 py-3 font-mono">{log.action}</td>
                  <td className="px-4 py-3 text-slate-600">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Case Investigation Modal */}
      <Modal
        open={Boolean(selectedCase)}
        onClose={() => setSelectedCase(null)}
        title={`Compliance Case — ${selectedCase?.id}`}
        subtitle={`${selectedCase?.alertType} • ${selectedCase?.customerName}`}
      >
        {selectedCase && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#10243A]">{selectedCase.title}</span>
                <Badge label={`${selectedCase.riskCategory} (${selectedCase.riskScore})`} />
              </div>
              <p className="text-slate-600">{selectedCase.description}</p>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Case Audit Trail</h4>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {selectedCase.auditTrail.map((a, i) => (
                  <div key={i} className="text-xs flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <span><strong>{a.actor}:</strong> {a.action}</span>
                    <span className="text-slate-400">{formatDateTime(a.timestamp)}</span>
                  </div>
                ))}
              </div>
            </div>

            {canWrite && (
              <form onSubmit={handleUpdateCase} className="space-y-3 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Update Case Status</label>
                  <select
                    value={caseStatus}
                    onChange={(e) => setCaseStatus(e.target.value as ComplianceCase['status'])}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="Open">Open</option>
                    <option value="Under Investigation">Under Investigation</option>
                    <option value="Escalated">Escalated</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Dismissed">Dismissed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Resolution / Investigation Notes</label>
                  <textarea
                    rows={3}
                    value={caseNotes}
                    onChange={(e) => setCaseNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setSelectedCase(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold">
                    Close
                  </button>
                  <button type="submit" disabled={submitting} className="rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white">
                    {submitting ? 'Updating...' : 'Save Case Update'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

      {/* Create Compliance Case Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Open Compliance Investigation Case"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateCase} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Case Title *</label>
            <input
              type="text"
              required
              value={newCase.title}
              onChange={(e) => setNewCase({ ...newCase, title: e.target.value })}
              placeholder="e.g. Unusual multi-branch transfer pattern"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
              <select
                value={newCase.customerId}
                onChange={(e) => setNewCase({ ...newCase, customerId: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.fullName} ({c.id})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Alert Type</label>
              <select
                value={newCase.alertType}
                onChange={(e) => setNewCase({ ...newCase, alertType: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option>AML Structuring</option>
                <option>High-Value Velocity</option>
                <option>KYC Discrepancy</option>
                <option>Dormant Account Reactivation</option>
                <option>Cross-Border Anomaly</option>
                <option>Identity Mismatch</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Risk Category</label>
            <select
              value={newCase.riskCategory}
              onChange={(e) => setNewCase({ ...newCase, riskCategory: e.target.value as ComplianceCase['riskCategory'] })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Critical">Critical</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Investigation Summary *</label>
            <textarea
              rows={3}
              required
              value={newCase.description}
              onChange={(e) => setNewCase({ ...newCase, description: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white">
              {submitting ? 'Opening...' : 'Create Case'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
