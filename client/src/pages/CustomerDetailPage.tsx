import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building,
  FileCheck2,
  Landmark,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { KpiCard } from '../components/ui/KpiCard';
import { PageHeader } from '../components/ui/PageHeader';
import { LoadingState } from '../components/ui/States';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatCurrency, formatDate, formatDateTime } from '../lib/format';
import {
  BankAccount,
  ComplianceCase,
  Customer,
  InsuranceClaim,
  InsurancePolicy,
  LoanApplication,
  Transaction,
} from '../types';

interface Customer360Response {
  customer: Customer;
  accounts: BankAccount[];
  transactions: Transaction[];
  loanApplications: LoanApplication[];
  insurancePolicies: InsurancePolicy[];
  insuranceClaims: InsuranceClaim[];
  complianceCases: ComplianceCase[];
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { toast } = useToast();

  const [data, setData] = useState<Customer360Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'accounts' | 'transactions' | 'loans' | 'insurance' | 'kyc' | 'timeline'>('overview');

  const loadCustomer = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await apiRequest<Customer360Response>(`/api/customers/${id}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomer();
  }, [id]);

  const handleQuickKyc = async (kycStatus: 'Verified' | 'Rejected') => {
    if (!data) return;
    try {
      await apiRequest(`/api/compliance/kyc/${data.customer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ kycStatus }),
      });
      toast('KYC Updated', `Customer KYC marked as ${kycStatus}.`, 'success');
      await loadCustomer();
    } catch (err) {
      toast('Update Failed', err instanceof Error ? err.message : 'Unable to update KYC.', 'error');
    }
  };

  if (loading) return <LoadingState label="Loading Customer 360 profile..." />;

  if (!data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        Customer record not found.
      </div>
    );
  }

  const { customer, accounts, transactions, loanApplications, insurancePolicies, complianceCases } = data;
  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0);
  const totalLoanExposure = loanApplications
    .filter((l) => l.status === 'Approved' || l.status === 'Disbursed')
    .reduce((s, l) => s + (l.approvedAmount || l.requestedAmount), 0);
  const totalInsuranceCover = insurancePolicies
    .filter((p) => p.status === 'Active')
    .reduce((s, p) => s + p.coverageAmount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Customer 360° — ${customer.fullName}`}
        description={`${customer.id} • ${customer.customerType} Segment • Primary Account ${customer.primaryAccountNumber}`}
        breadcrumbs={[
          { label: 'FinNova', to: '/' },
          { label: 'Customers', to: '/customers' },
          { label: customer.fullName },
        ]}
        actions={
          <button
            type="button"
            onClick={() => navigate('/customers')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Directory
          </button>
        }
      />

      {/* Consolidated Financial Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Consolidated Deposits" value={formatCurrency(totalBalance)} sublabel={`${accounts.length} bank account(s)`} icon={Wallet} accent="teal" />
        <KpiCard label="Active Loan Exposure" value={formatCurrency(totalLoanExposure)} sublabel={`${loanApplications.length} total application(s)`} icon={Landmark} accent="navy" />
        <KpiCard label="Insurance Coverage" value={formatCurrency(totalInsuranceCover)} sublabel={`${insurancePolicies.length} policy/policies`} icon={ShieldCheck} accent="emerald" />
        <KpiCard label="Risk Profile Score" value={`${customer.riskScore} / 100`} sublabel={`${customer.riskCategory} Risk • ${complianceCases.length} case(s)`} icon={ShieldAlert} accent={customer.riskCategory === 'Low' ? 'emerald' : customer.riskCategory === 'Medium' ? 'amber' : 'rose'} />
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { key: 'overview', label: 'Profile & Risk' },
          { key: 'accounts', label: `Accounts (${accounts.length})` },
          { key: 'transactions', label: `Transactions (${transactions.length})` },
          { key: 'loans', label: `Loans (${loanApplications.length})` },
          { key: 'insurance', label: `Insurance (${insurancePolicies.length})` },
          { key: 'kyc', label: `KYC Documents (${customer.kycDocuments.length})` },
          { key: 'timeline', label: `Activity Timeline (${customer.activityTimeline.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as typeof activeTab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === tab.key
                ? 'bg-[#10243A] text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#10243A]">Personal &amp; Contact Information</h3>
              <Badge label={customer.status} />
            </div>
            <dl className="space-y-3 text-xs">
              <div className="flex items-center gap-2.5 text-slate-600">
                <Mail className="h-4 w-4 text-slate-400" />
                <span>{customer.email}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-600">
                <Phone className="h-4 w-4 text-slate-400" />
                <span>{customer.phone}</span>
              </div>
              <div className="flex items-start gap-2.5 text-slate-600">
                <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  {customer.address.street}, {customer.address.city}, {customer.address.state} {customer.address.postalCode},{' '}
                  {customer.address.country}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-600">
                <Building className="h-4 w-4 text-slate-400" />
                <span>{customer.occupation} (Annual Income: {formatCurrency(customer.annualIncome)})</span>
              </div>
              <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-400 block">Date of Birth</span>
                  <span className="font-medium text-[#10243A]">{formatDate(customer.dateOfBirth)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Tax / ID Ref</span>
                  <span className="font-mono font-medium text-[#10243A]">{customer.taxId}</span>
                </div>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#10243A]">Relationship &amp; KYC Governance</h3>
            <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100 flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-[#13B8A6]/15 text-[#0F9D8D] flex items-center justify-center">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Assigned Relationship Manager</p>
                <p className="text-sm font-semibold text-[#10243A]">{customer.relationshipManagerName}</p>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">KYC Verification Status</span>
                <Badge label={customer.kycStatus} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Risk Category</span>
                <Badge label={customer.riskCategory} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Customer Onboarded</span>
                <span className="font-medium text-[#10243A]">{formatDate(customer.registrationDate)}</span>
              </div>
            </div>
            {hasPermission('compliance:write') && customer.kycStatus !== 'Verified' && (
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickKyc('Verified')}
                  className="flex-1 rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] px-3 py-2 text-xs font-semibold text-white"
                >
                  Approve KYC
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickKyc('Rejected')}
                  className="flex-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700"
                >
                  Reject KYC
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-[#10243A]">Compliance &amp; Alert Summary</h3>
            {complianceCases.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No open compliance alerts for this customer.</p>
            ) : (
              <div className="space-y-2.5">
                {complianceCases.map((c) => (
                  <div key={c.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#10243A]">{c.alertType}</span>
                      <Badge label={c.status} />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">{c.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'accounts' && (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">Account Number</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Interest Rate</th>
                <th className="px-4 py-3">Available Balance</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A]">{a.accountNumber}</td>
                  <td className="px-4 py-3 text-xs">{a.accountType}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{a.branch}</td>
                  <td className="px-4 py-3 text-xs">{a.interestRate}%</td>
                  <td className="px-4 py-3 font-semibold text-[#10243A]">{formatCurrency(a.balance)}</td>
                  <td className="px-4 py-3"><Badge label={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'transactions' && (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">TXN ID</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{t.id}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDate(t.transactionDate)}</td>
                  <td className="px-4 py-3 text-xs">{t.type}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{t.description}</td>
                  <td className={`px-4 py-3 text-xs font-bold ${t.direction === 'Credit' ? 'text-emerald-600' : 'text-[#10243A]'}`}>
                    {t.direction === 'Credit' ? '+' : '-'}{formatCurrency(t.amount)}
                  </td>
                  <td className="px-4 py-3"><Badge label={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'loans' && (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">Application ID</th>
                <th className="px-4 py-3">Loan Type</th>
                <th className="px-4 py-3">Requested</th>
                <th className="px-4 py-3">Rate / Tenure</th>
                <th className="px-4 py-3">EMI</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loanApplications.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{l.id}</td>
                  <td className="px-4 py-3 text-xs">{l.loanType}</td>
                  <td className="px-4 py-3 text-xs font-semibold">{formatCurrency(l.requestedAmount)}</td>
                  <td className="px-4 py-3 text-xs">{l.interestRate}% / {l.tenureMonths}m</td>
                  <td className="px-4 py-3 text-xs">{formatCurrency(l.monthlyEmi)}/mo</td>
                  <td className="px-4 py-3"><Badge label={l.status} /></td>
                </tr>
              ))}
              {loanApplications.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No loan applications recorded for this customer.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'insurance' && (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">Policy Number</th>
                <th className="px-4 py-3">Type &amp; Plan</th>
                <th className="px-4 py-3">Premium</th>
                <th className="px-4 py-3">Coverage</th>
                <th className="px-4 py-3">Expiry</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {insurancePolicies.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{p.policyNumber}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="font-semibold text-[#10243A]">{p.insuranceType}</span>
                    <span className="block text-slate-500">{p.planName}</span>
                  </td>
                  <td className="px-4 py-3 text-xs">{formatCurrency(p.premiumAmount)} ({p.premiumFrequency})</td>
                  <td className="px-4 py-3 text-xs font-semibold">{formatCurrency(p.coverageAmount)}</td>
                  <td className="px-4 py-3 text-xs">{formatDate(p.expiryDate)}</td>
                  <td className="px-4 py-3"><Badge label={p.status} /></td>
                </tr>
              ))}
              {insurancePolicies.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No insurance policies recorded for this customer.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'kyc' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {customer.kycDocuments.map((doc) => (
            <div key={doc.id} className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-slate-100 p-2 text-[#10243A]">
                  <FileCheck2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#10243A]">{doc.type}</p>
                  <p className="text-xs font-mono text-slate-500 mt-0.5">{doc.documentNumber}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Uploaded {formatDate(doc.uploadedAt)} {doc.verifiedBy ? `• Verified by ${doc.verifiedBy}` : ''}
                  </p>
                </div>
              </div>
              <Badge label={doc.status} />
            </div>
          ))}
        </div>
      )}

      {activeTab === 'timeline' && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
          {customer.activityTimeline.map((evt) => (
            <div key={evt.id} className="flex items-start gap-3 pb-3 border-b border-slate-100 last:border-b-0 last:pb-0">
              <div className="h-2.5 w-2.5 rounded-full bg-[#13B8A6] mt-1.5 shrink-0" />
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#10243A]">{evt.action}</p>
                  <span className="text-[11px] text-slate-400">{formatDateTime(evt.timestamp)}</span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{evt.description}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Actor: {evt.actor}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
