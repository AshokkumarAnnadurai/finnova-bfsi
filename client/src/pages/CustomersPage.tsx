import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Edit2, Eye, Plus, Power, Search, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { KpiCard } from '../components/ui/KpiCard';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { EmptyState, LoadingState } from '../components/ui/States';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDate, formatNumber } from '../lib/format';
import { Customer } from '../types';

const PAGE_SIZE = 12;

const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  customerType: 'Retail' as Customer['customerType'],
  kycStatus: 'Pending' as Customer['kycStatus'],
  riskCategory: 'Low' as Customer['riskCategory'],
  dateOfBirth: '1990-05-15',
  taxId: '',
  occupation: '',
  annualIncome: 85000,
  street: '',
  city: '',
  state: '',
  postalCode: '',
};

export function CustomersPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [kycFilter, setKycFilter] = useState('');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'risk'>('newest');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<Customer | null>(null);
  const [toggling, setToggling] = useState(false);

  const canWrite = hasPermission('customers:write');

  const fetchCustomers = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ customers: Customer[] }>('/api/customers');
      setCustomers(res.customers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (typeFilter && c.customerType !== typeFilter) return false;
      if (kycFilter && c.kycStatus !== kycFilter) return false;
      if (q) {
        const hay = `${c.id} ${c.fullName} ${c.email} ${c.phone} ${c.primaryAccountNumber}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.fullName.localeCompare(b.fullName);
      if (sortBy === 'risk') return b.riskScore - a.riskScore;
      return b.registrationDate.localeCompare(a.registrationDate);
    });
  }, [customers, search, typeFilter, kycFilter, sortBy]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, kycFilter]);

  const openCreate = () => {
    setEditingCustomer(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    setForm({
      fullName: c.fullName,
      email: c.email,
      phone: c.phone,
      customerType: c.customerType,
      kycStatus: c.kycStatus,
      riskCategory: c.riskCategory,
      dateOfBirth: c.dateOfBirth,
      taxId: c.taxId,
      occupation: c.occupation,
      annualIncome: c.annualIncome,
      street: c.address.street,
      city: c.address.city,
      state: c.address.state,
      postalCode: c.address.postalCode,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.email.trim() || !form.phone.trim() || !form.street.trim() || !form.city.trim()) {
      toast('Validation Error', 'Please complete all required customer and address fields.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        customerType: form.customerType,
        kycStatus: form.kycStatus,
        riskCategory: form.riskCategory,
        dateOfBirth: form.dateOfBirth,
        taxId: form.taxId || 'TAX-DEMO-1001',
        occupation: form.occupation || 'Professional',
        annualIncome: Number(form.annualIncome) || 0,
        address: {
          street: form.street.trim(),
          city: form.city.trim(),
          state: form.state.trim() || 'NY',
          postalCode: form.postalCode.trim() || '10001',
          country: 'United States',
        },
      };

      if (editingCustomer) {
        await apiRequest(`/api/customers/${editingCustomer.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast('Customer Updated', `${payload.fullName} profile has been saved.`, 'success');
      } else {
        await apiRequest('/api/customers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast('Customer Added', `${payload.fullName} onboarded with primary account.`, 'success');
      }
      setModalOpen(false);
      await fetchCustomers();
    } catch (err) {
      toast('Save Failed', err instanceof Error ? err.message : 'Unable to save customer.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      const nextStatus = toggleTarget.status === 'Active' ? 'Inactive' : 'Active';
      await apiRequest(`/api/customers/${toggleTarget.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast('Status Updated', `${toggleTarget.fullName} is now ${nextStatus}.`, 'success');
      setToggleTarget(null);
      await fetchCustomers();
    } catch (err) {
      toast('Action Failed', err instanceof Error ? err.message : 'Could not update status.', 'error');
    } finally {
      setToggling(false);
    }
  };

  const verifiedCount = customers.filter((c) => c.kycStatus === 'Verified').length;
  const highRiskCount = customers.filter((c) => c.riskCategory === 'High' || c.riskCategory === 'Critical').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer 360 Management"
        description="Manage retail, HNI, SME, and corporate customer profiles, KYC readiness, and unified financial relationships."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Customers' }]}
        actions={
          canWrite && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] hover:bg-[#163250] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add Customer
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total Customers" value={formatNumber(customers.length)} icon={Users} accent="navy" />
        <KpiCard label="Active Customers" value={formatNumber(customers.filter((c) => c.status === 'Active').length)} icon={UserPlus} accent="teal" />
        <KpiCard label="KYC Verified" value={formatNumber(verifiedCount)} sublabel={`${customers.length ? Math.round((verifiedCount / customers.length) * 100) : 0}% completion`} icon={ShieldCheck} accent="emerald" />
        <KpiCard label="High / Critical Risk" value={formatNumber(highRiskCount)} icon={Power} accent="rose" />
      </div>

      {/* Filters Bar */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, name, email, phone, or account..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#13B8A6] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2.5">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by customer type"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#13B8A6] focus:outline-none"
          >
            <option value="">All Customer Types</option>
            <option value="Retail">Retail</option>
            <option value="HNI">HNI</option>
            <option value="SME">SME</option>
            <option value="Corporate">Corporate</option>
          </select>

          <select
            value={kycFilter}
            onChange={(e) => setKycFilter(e.target.value)}
            aria-label="Filter by KYC status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#13B8A6] focus:outline-none"
          >
            <option value="">All KYC Statuses</option>
            <option value="Verified">Verified</option>
            <option value="Pending">Pending</option>
            <option value="Under Review">Under Review</option>
            <option value="Rejected">Rejected</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'risk')}
            aria-label="Sort customers"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#13B8A6] focus:outline-none"
          >
            <option value="newest">Sort: Newest Registered</option>
            <option value="name">Sort: Full Name (A-Z)</option>
            <option value="risk">Sort: Highest Risk Score</option>
          </select>
        </div>
      </div>

      {/* Customer Table */}
      {loading ? (
        <LoadingState label="Loading Customer 360 directory..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching customers"
          description="Try clearing your search or KYC/segment filters to view customers."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setTypeFilter('');
                setKycFilter('');
              }}
              className="rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white"
            >
              Clear Filters
            </button>
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Customer ID</th>
                  <th className="px-4 py-3">Full Name &amp; Contact</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Primary Account</th>
                  <th className="px-4 py-3">KYC Status</th>
                  <th className="px-4 py-3">Risk</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A]">
                      <Link to={`/customers/${c.id}`} className="hover:text-[#13B8A6]">
                        {c.id}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/customers/${c.id}`} className="font-semibold text-[#10243A] hover:text-[#13B8A6]">
                        {c.fullName}
                      </Link>
                      <p className="text-xs text-slate-500">{c.email}</p>
                      <p className="text-[11px] text-slate-400">{c.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">{c.customerType}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{c.primaryAccountNumber}</td>
                    <td className="px-4 py-3">
                      <Badge label={c.kycStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <Badge label={`${c.riskCategory} (${c.riskScore})`} tone={c.riskCategory === 'Low' ? 'success' : c.riskCategory === 'Medium' ? 'warning' : 'danger'} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(c.registrationDate)}</td>
                    <td className="px-4 py-3">
                      <Badge label={c.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/customers/${c.id}`)}
                          title="View Customer 360"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-[#0F9D8D]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canWrite && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              title="Edit Customer"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#10243A]"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setToggleTarget(c)}
                              title={c.status === 'Active' ? 'Deactivate Customer' : 'Activate Customer'}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Power className="h-4 w-4" />
                            </button>
                          </>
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

      {/* Add / Edit Customer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCustomer ? `Edit Customer — ${editingCustomer.id}` : 'Onboard New Customer'}
        subtitle="Fictional stakeholder demonstration customer profile"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email Address *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number *</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Type</label>
              <select
                value={form.customerType}
                onChange={(e) => setForm({ ...form, customerType: e.target.value as Customer['customerType'] })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              >
                <option value="Retail">Retail</option>
                <option value="HNI">HNI</option>
                <option value="SME">SME</option>
                <option value="Corporate">Corporate</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">KYC Status</label>
              <select
                value={form.kycStatus}
                onChange={(e) => setForm({ ...form, kycStatus: e.target.value as Customer['kycStatus'] })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              >
                <option value="Pending">Pending</option>
                <option value="Under Review">Under Review</option>
                <option value="Verified">Verified</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Risk Category</label>
              <select
                value={form.riskCategory}
                onChange={(e) => setForm({ ...form, riskCategory: e.target.value as Customer['riskCategory'] })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Occupation</label>
              <input
                type="text"
                value={form.occupation}
                onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Annual Income (USD)</label>
              <input
                type="number"
                min={0}
                value={form.annualIncome}
                onChange={(e) => setForm({ ...form, annualIncome: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Street Address *</label>
              <input
                type="text"
                required
                value={form.street}
                onChange={(e) => setForm({ ...form, street: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City *</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
                <input
                  type="text"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Postal Code</label>
                <input
                  type="text"
                  value={form.postalCode}
                  onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#13B8A6] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#10243A] hover:bg-[#163250] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingCustomer ? 'Save Changes' : 'Create Customer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleToggleStatus}
        loading={toggling}
        danger={toggleTarget?.status === 'Active'}
        title={toggleTarget?.status === 'Active' ? 'Deactivate Customer' : 'Activate Customer'}
        message={`Confirm changing status for ${toggleTarget?.fullName} (${toggleTarget?.id}) to ${
          toggleTarget?.status === 'Active' ? 'Inactive' : 'Active'
        }?`}
        confirmLabel={toggleTarget?.status === 'Active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
