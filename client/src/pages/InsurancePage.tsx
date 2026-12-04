import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Edit2, Eye, Plus, RefreshCw, Search, ShieldCheck } from 'lucide-react';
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
import { Customer, InsuranceClaim, InsurancePolicy } from '../types';

const PAGE_SIZE = 10;

interface InsuranceKpis {
  totalPolicies: number;
  activePolicies: number;
  expiredPolicies: number;
  pendingRenewals: number;
  totalPremiumCollection: number;
  pendingClaims: number;
}

export function InsurancePage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<'policies' | 'claims'>('policies');
  const [policies, setPolicies] = useState<InsurancePolicy[]>([]);
  const [claims, setClaims] = useState<InsuranceClaim[]>([]);
  const [kpis, setKpis] = useState<InsuranceKpis | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<InsurancePolicy | null>(null);
  const [policyForm, setPolicyForm] = useState({
    customerId: '',
    insuranceType: 'Life Insurance' as InsurancePolicy['insuranceType'],
    planName: 'FinNova Term Shield Premier',
    premiumAmount: 2400,
    premiumFrequency: 'Annual' as InsurancePolicy['premiumFrequency'],
    coverageAmount: 500000,
    startDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    nomineeName: 'Family Nominee',
    status: 'Active' as InsurancePolicy['status'],
  });

  const [selectedPolicy, setSelectedPolicy] = useState<InsurancePolicy | null>(null);
  const [claimCreateOpen, setClaimCreateOpen] = useState(false);
  const [claimForm, setClaimForm] = useState({
    policyId: '',
    claimAmount: 15000,
    incidentDate: new Date().toISOString().slice(0, 10),
    description: '',
  });
  const [selectedClaim, setSelectedClaim] = useState<InsuranceClaim | null>(null);
  const [claimNotes, setClaimNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canWrite = hasPermission('insurance:write');
  const canClaims = hasPermission('insurance:claims');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [insRes, custRes] = await Promise.all([
        apiRequest<{ policies: InsurancePolicy[]; claims: InsuranceClaim[]; kpis: InsuranceKpis }>('/api/insurance'),
        apiRequest<{ customers: Customer[] }>('/api/customers'),
      ]);
      setPolicies(insRes.policies);
      setClaims(insRes.claims);
      setKpis(insRes.kpis);
      setCustomers(custRes.customers);
      if (custRes.customers.length > 0 && !policyForm.customerId) {
        setPolicyForm((p) => ({ ...p, customerId: custRes.customers[0].id }));
      }
      if (insRes.policies.length > 0 && !claimForm.policyId) {
        setClaimForm((c) => ({ ...c, policyId: insRes.policies[0].id }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredPolicies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return policies.filter((p) => {
      if (typeFilter && p.insuranceType !== typeFilter) return false;
      if (q && !`${p.policyNumber} ${p.customerName} ${p.planName}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [policies, search, typeFilter]);

  const filteredClaims = useMemo(() => {
    const q = search.trim().toLowerCase();
    return claims.filter((c) => {
      if (typeFilter && c.insuranceType !== typeFilter) return false;
      if (q && !`${c.claimNumber} ${c.policyNumber} ${c.customerName}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [claims, search, typeFilter]);

  const activeList = tab === 'policies' ? filteredPolicies : filteredClaims;
  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return activeList.slice(start, start + PAGE_SIZE);
  }, [activeList, page]);

  useEffect(() => {
    setPage(1);
  }, [tab, search, typeFilter]);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingPolicy) {
        await apiRequest(`/api/insurance/policies/${editingPolicy.id}`, {
          method: 'PUT',
          body: JSON.stringify(policyForm),
        });
        toast('Policy Updated', `${editingPolicy.policyNumber} saved.`, 'success');
      } else {
        await apiRequest('/api/insurance/policies', {
          method: 'POST',
          body: JSON.stringify(policyForm),
        });
        toast('Policy Issued', `New ${policyForm.insuranceType} policy created.`, 'success');
      }
      setPolicyModalOpen(false);
      await fetchData();
    } catch (err) {
      toast('Error', err instanceof Error ? err.message : 'Unable to save policy.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenewPolicy = async (p: InsurancePolicy) => {
    try {
      await apiRequest(`/api/insurance/policies/${p.id}/renew`, { method: 'POST' });
      toast('Policy Renewed', `${p.policyNumber} renewed for 1 year.`, 'success');
      setSelectedPolicy(null);
      await fetchData();
    } catch (err) {
      toast('Renewal Failed', err instanceof Error ? err.message : 'Unable to renew.', 'error');
    }
  };

  const handleCreateClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/insurance/claims', {
        method: 'POST',
        body: JSON.stringify(claimForm),
      });
      toast('Claim Registered', 'Claim entered into verification workflow.', 'success');
      setClaimCreateOpen(false);
      setTab('claims');
      await fetchData();
    } catch (err) {
      toast('Error', err instanceof Error ? err.message : 'Unable to file claim.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAction = async (action: 'verify_docs' | 'assess' | 'approve' | 'reject' | 'settle') => {
    if (!selectedClaim) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ claim: InsuranceClaim }>(`/api/insurance/claims/${selectedClaim.id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, notes: claimNotes || undefined }),
      });
      setSelectedClaim(res.claim);
      setClaimNotes('');
      toast('Claim Updated', `${res.claim.claimNumber} status: ${res.claim.status}.`, 'success');
      await fetchData();
    } catch (err) {
      toast('Action Failed', err instanceof Error ? err.message : 'Unable to update claim.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insurance & Claims Management"
        description="Underwrite Life, Health, Vehicle, Property, and Business policies alongside 6-stage simulated claims workflows."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Insurance' }]}
        actions={
          <>
            {canClaims && (
              <button
                type="button"
                onClick={() => setClaimCreateOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#10243A]"
              >
                <Plus className="h-4 w-4 text-[#13B8A6]" />
                Register Claim
              </button>
            )}
            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  setEditingPolicy(null);
                  setPolicyModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] hover:bg-[#163250] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                Create Policy
              </button>
            )}
          </>
        }
      />

      {kpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <KpiCard label="Total Policies" value={formatNumber(kpis.totalPolicies)} icon={ShieldCheck} accent="navy" />
          <KpiCard label="Active Policies" value={formatNumber(kpis.activePolicies)} icon={CheckCircle2} accent="emerald" />
          <KpiCard label="Expired Policies" value={formatNumber(kpis.expiredPolicies)} icon={AlertCircle} accent="rose" />
          <KpiCard label="Pending Renewals" value={formatNumber(kpis.pendingRenewals)} icon={RefreshCw} accent="amber" />
          <KpiCard label="Premium Collection" value={formatCurrency(kpis.totalPremiumCollection, true)} icon={ShieldCheck} accent="teal" />
          <KpiCard label="Pending Claims" value={formatNumber(kpis.pendingClaims)} icon={AlertCircle} accent="amber" />
        </div>
      )}

      {/* Tabs + Search */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('policies')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === 'policies' ? 'bg-[#10243A] text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            Policies ({filteredPolicies.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('claims')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === 'claims' ? 'bg-[#10243A] text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            Claims Management ({filteredClaims.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-2.5 flex-1 md:justify-end">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search policy, claim, customer..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:bg-white focus:border-[#13B8A6] focus:outline-none"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by insurance type"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Categories</option>
            <option value="Life Insurance">Life Insurance</option>
            <option value="Health Insurance">Health Insurance</option>
            <option value="Vehicle Insurance">Vehicle Insurance</option>
            <option value="Property Insurance">Property Insurance</option>
            <option value="Business Insurance">Business Insurance</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading insurance portfolio..." />
      ) : activeList.length === 0 ? (
        <EmptyState title="No records match filter" description="Clear search or category filters to view records." />
      ) : tab === 'policies' ? (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Policy Number</th>
                  <th className="px-4 py-3">Customer Name</th>
                  <th className="px-4 py-3">Insurance Type</th>
                  <th className="px-4 py-3">Premium</th>
                  <th className="px-4 py-3">Coverage</th>
                  <th className="px-4 py-3">Start / Expiry</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {(paginated as InsurancePolicy[]).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A]">{p.policyNumber}</td>
                    <td className="px-4 py-3 font-medium text-[#10243A]">{p.customerName}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold">{p.insuranceType}</span>
                      <span className="block text-[11px] text-slate-400">{p.planName}</span>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{formatCurrency(p.premiumAmount)} / {p.premiumFrequency}</td>
                    <td className="px-4 py-3 font-bold text-[#10243A]">{formatCurrency(p.coverageAmount)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDate(p.startDate)} &rarr; {formatDate(p.expiryDate)}
                    </td>
                    <td className="px-4 py-3"><Badge label={p.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedPolicy(p)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-[#0F9D8D]"
                          title="View Policy & Renew"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPolicy(p);
                              setPolicyForm({
                                customerId: p.customerId,
                                insuranceType: p.insuranceType,
                                planName: p.planName,
                                premiumAmount: p.premiumAmount,
                                premiumFrequency: p.premiumFrequency,
                                coverageAmount: p.coverageAmount,
                                startDate: p.startDate,
                                expiryDate: p.expiryDate,
                                nomineeName: p.nomineeName,
                                status: p.status,
                              });
                              setPolicyModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#10243A]"
                            title="Edit Policy"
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
          <Pagination page={page} totalItems={filteredPolicies.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Claim Number</th>
                  <th className="px-4 py-3">Policy / Type</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Claimed Amount</th>
                  <th className="px-4 py-3">Filed Date</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {(paginated as InsuranceClaim[]).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A]">{c.claimNumber}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-mono font-semibold">{c.policyNumber}</span>
                      <span className="block text-slate-500">{c.insuranceType}</span>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#10243A]">{c.customerName}</td>
                    <td className="px-4 py-3 font-bold text-[#10243A]">{formatCurrency(c.claimAmount)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(c.filedDate)}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600">Stage {c.currentStage} / 6</td>
                    <td className="px-4 py-3"><Badge label={c.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClaim(c);
                          setClaimNotes('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-[#0F9D8D] px-2.5 py-1.5 text-xs font-semibold text-[#10243A]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Track
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalItems={filteredClaims.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </div>
      )}

      {/* Create / Edit Policy Modal */}
      <Modal
        open={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
        title={editingPolicy ? `Edit Policy — ${editingPolicy.policyNumber}` : 'Issue New Insurance Policy'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSavePolicy} className="space-y-4">
          {!editingPolicy && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
              <select
                value={policyForm.customerId}
                onChange={(e) => setPolicyForm({ ...policyForm, customerId: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.fullName} ({c.id})</option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Insurance Category</label>
              <select
                value={policyForm.insuranceType}
                onChange={(e) => setPolicyForm({ ...policyForm, insuranceType: e.target.value as InsurancePolicy['insuranceType'] })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="Life Insurance">Life Insurance</option>
                <option value="Health Insurance">Health Insurance</option>
                <option value="Vehicle Insurance">Vehicle Insurance</option>
                <option value="Property Insurance">Property Insurance</option>
                <option value="Business Insurance">Business Insurance</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plan Name</label>
              <input
                type="text"
                required
                value={policyForm.planName}
                onChange={(e) => setPolicyForm({ ...policyForm, planName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Premium ($)</label>
              <input
                type="number"
                min={50}
                value={policyForm.premiumAmount}
                onChange={(e) => setPolicyForm({ ...policyForm, premiumAmount: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Coverage ($)</label>
              <input
                type="number"
                min={1000}
                value={policyForm.coverageAmount}
                onChange={(e) => setPolicyForm({ ...policyForm, coverageAmount: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={policyForm.startDate}
                onChange={(e) => setPolicyForm({ ...policyForm, startDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
              <input
                type="date"
                value={policyForm.expiryDate}
                onChange={(e) => setPolicyForm({ ...policyForm, expiryDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setPolicyModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-[#10243A] px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Saving...' : editingPolicy ? 'Save Policy' : 'Issue Policy'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Policy Details & Renewal Modal */}
      <Modal
        open={Boolean(selectedPolicy)}
        onClose={() => setSelectedPolicy(null)}
        title={`Policy Details — ${selectedPolicy?.policyNumber}`}
        subtitle={`${selectedPolicy?.customerName} • ${selectedPolicy?.planName}`}
      >
        {selectedPolicy && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100">
              <div><span className="text-slate-400 block">Type</span><strong>{selectedPolicy.insuranceType}</strong></div>
              <div><span className="text-slate-400 block">Coverage</span><strong>{formatCurrency(selectedPolicy.coverageAmount)}</strong></div>
              <div><span className="text-slate-400 block">Premium</span><strong>{formatCurrency(selectedPolicy.premiumAmount)} ({selectedPolicy.premiumFrequency})</strong></div>
              <div><span className="text-slate-400 block">Nominee</span><strong>{selectedPolicy.nomineeName}</strong></div>
              <div><span className="text-slate-400 block">Expiry Date</span><strong>{formatDate(selectedPolicy.expiryDate)}</strong></div>
              <div><span className="text-slate-400 block">Status</span><Badge label={selectedPolicy.status} /></div>
            </div>
            <div>
              <h4 className="font-bold uppercase tracking-wider text-slate-500 mb-2">Renewal &amp; Premium History</h4>
              <div className="space-y-2">
                {selectedPolicy.renewalHistory.map((r, i) => (
                  <div key={i} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                    <span>{formatDate(r.date)} — {r.note}</span>
                    <strong className="text-[#10243A]">{formatCurrency(r.amount)}</strong>
                  </div>
                ))}
              </div>
            </div>
            {canWrite && (
              <div className="flex justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleRenewPolicy(selectedPolicy)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] px-4 py-2 text-xs font-semibold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Renew Policy (+1 Year Simulated)
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Register Claim Modal */}
      <Modal
        open={claimCreateOpen}
        onClose={() => setClaimCreateOpen(false)}
        title="Register Insurance Claim"
        subtitle="Stage 1: Claim Registration"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateClaim} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Policy *</label>
            <select
              value={claimForm.policyId}
              onChange={(e) => setClaimForm({ ...claimForm, policyId: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.policyNumber} — {p.customerName} ({p.insuranceType})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Claim Amount ($)</label>
              <input
                type="number"
                min={100}
                required
                value={claimForm.claimAmount}
                onChange={(e) => setClaimForm({ ...claimForm, claimAmount: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Incident Date</label>
              <input
                type="date"
                required
                value={claimForm.incidentDate}
                onChange={(e) => setClaimForm({ ...claimForm, incidentDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Incident Description *</label>
            <textarea
              rows={3}
              required
              value={claimForm.description}
              onChange={(e) => setClaimForm({ ...claimForm, description: e.target.value })}
              placeholder="Describe covered event..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setClaimCreateOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-[#10243A] px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Submitting...' : 'Submit Claim'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Claim 6-Stage Tracking Timeline Modal */}
      <Modal
        open={Boolean(selectedClaim)}
        onClose={() => setSelectedClaim(null)}
        title={`Claim Workflow — ${selectedClaim?.claimNumber}`}
        subtitle={`${selectedClaim?.customerName} • Policy ${selectedClaim?.policyNumber}`}
        maxWidth="max-w-3xl"
      >
        {selectedClaim && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100 text-xs">
              <div><span className="text-slate-400 block">Claimed</span><strong>{formatCurrency(selectedClaim.claimAmount)}</strong></div>
              <div><span className="text-slate-400 block">Approved Payout</span><strong>{formatCurrency(selectedClaim.approvedAmount)}</strong></div>
              <div><span className="text-slate-400 block">Incident Date</span><strong>{formatDate(selectedClaim.incidentDate)}</strong></div>
              <div><span className="text-slate-400 block">Status</span><Badge label={selectedClaim.status} /></div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">6-Stage Claims Tracking Timeline</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {selectedClaim.timeline.map((st) => (
                  <div
                    key={st.stage}
                    className={`rounded-lg border p-3 text-xs ${
                      st.status === 'completed'
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : st.status === 'current'
                        ? 'border-[#13B8A6] bg-teal-50'
                        : st.status === 'rejected'
                        ? 'border-rose-200 bg-rose-50'
                        : 'border-slate-200 bg-white opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#10243A]">Stage {st.stage}</span>
                      <Badge label={st.status} />
                    </div>
                    <p className="font-semibold text-[#10243A] mt-1">{st.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{st.note}</p>
                  </div>
                ))}
              </div>
            </div>

            {canClaims && !['Settled', 'Rejected'].includes(selectedClaim.status) && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Advance Claim Stage</h4>
                <input
                  type="text"
                  value={claimNotes}
                  onChange={(e) => setClaimNotes(e.target.value)}
                  placeholder="Assessor note..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  {selectedClaim.currentStage <= 2 && (
                    <button type="button" disabled={submitting} onClick={() => handleClaimAction('verify_docs')} className="rounded-lg bg-[#10243A] px-3 py-1.5 text-xs font-semibold text-white">
                      Verify Documents
                    </button>
                  )}
                  {selectedClaim.currentStage === 3 && (
                    <button type="button" disabled={submitting} onClick={() => handleClaimAction('assess')} className="rounded-lg bg-[#10243A] px-3 py-1.5 text-xs font-semibold text-white">
                      Complete Assessment
                    </button>
                  )}
                  {selectedClaim.currentStage === 4 && (
                    <>
                      <button type="button" disabled={submitting} onClick={() => handleClaimAction('approve')} className="rounded-lg bg-[#13B8A6] px-3.5 py-1.5 text-xs font-semibold text-white">
                        Approve Claim
                      </button>
                      <button type="button" disabled={submitting} onClick={() => handleClaimAction('reject')} className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white">
                        Reject Claim
                      </button>
                    </>
                  )}
                  {selectedClaim.status === 'Approved' && (
                    <button type="button" disabled={submitting} onClick={() => handleClaimAction('settle')} className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white">
                      Simulate Claim Settlement
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
