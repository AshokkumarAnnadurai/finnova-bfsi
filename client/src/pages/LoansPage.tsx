import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  FileCheck,
  Landmark,
  Percent,
  Plus,
  Search,
  XCircle,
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
import { calculateEmi, formatCurrency, formatDate, formatDateTime, formatNumber } from '../lib/format';
import { Customer, LoanApplication, LoanRepayment } from '../types';

const PAGE_SIZE = 10;

interface LoanKpis {
  totalLoanPortfolio: number;
  pendingApplications: number;
  approvedLoans: number;
  rejectedLoans: number;
  disbursedAmount: number;
  averageInterestRate: number;
}

export function LoansPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();

  const [loans, setLoans] = useState<LoanApplication[]>([]);
  const [kpis, setKpis] = useState<LoanKpis | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  // New Loan Application Wizard (Steps 1-5)
  const [applyOpen, setApplyOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [loanForm, setLoanForm] = useState({
    customerId: '',
    loanType: 'Business Loan' as LoanApplication['loanType'],
    requestedAmount: 120000,
    interestRate: 9.5,
    tenureMonths: 48,
    purpose: 'Working capital and equipment expansion',
    employmentType: 'Self-Employed / Business',
    employerName: 'Vertex Logistics Group',
    monthlyIncome: 14000,
    existingEmis: 1200,
    creditScore: 745,
    documentsSubmitted: ['Identity & KYC Pack', 'Income / Tax Statements (6M)', 'Bank Statements (12M)'],
  });
  const [submitting, setSubmitting] = useState(false);

  // EMI & Eligibility Calculator Modal
  const [calcOpen, setCalcOpen] = useState(false);
  const [emiPrincipal, setEmiPrincipal] = useState(150000);
  const [emiRate, setEmiRate] = useState(8.5);
  const [emiTenure, setEmiTenure] = useState(60);
  const [eligIncome, setEligIncome] = useState(12000);
  const [eligExisting, setEligExisting] = useState(1000);

  // Detail Modal
  const [detailData, setDetailData] = useState<{ loan: LoanApplication; repayments: LoanRepayment[] } | null>(null);
  const [actionNotes, setActionNotes] = useState('');
  const [acting, setActing] = useState(false);

  const canApply = hasPermission('loans:apply');
  const canReview = hasPermission('loans:review');
  const canApprove = hasPermission('loans:approve');

  const fetchLoans = async () => {
    setLoading(true);
    try {
      const [loanRes, custRes] = await Promise.all([
        apiRequest<{ loans: LoanApplication[]; kpis: LoanKpis }>('/api/loans'),
        apiRequest<{ customers: Customer[] }>('/api/customers'),
      ]);
      setLoans(loanRes.loans);
      setKpis(loanRes.kpis);
      setCustomers(custRes.customers);
      if (custRes.customers.length > 0 && !loanForm.customerId) {
        setLoanForm((p) => ({ ...p, customerId: custRes.customers[0].id }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLoans();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((l) => {
      if (typeFilter && l.loanType !== typeFilter) return false;
      if (statusFilter && l.status !== statusFilter) return false;
      if (q) {
        const hay = `${l.id} ${l.customerName} ${l.loanType} ${l.assignedOfficerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [loans, search, typeFilter, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, statusFilter]);

  const openDetail = async (loan: LoanApplication) => {
    try {
      const res = await apiRequest<{ loan: LoanApplication; repayments: LoanRepayment[] }>(`/api/loans/${loan.id}`);
      setDetailData(res);
      setActionNotes('');
    } catch (err) {
      toast('Error', err instanceof Error ? err.message : 'Unable to load loan details.', 'error');
    }
  };

  const handleSubmitApplication = async () => {
    setSubmitting(true);
    try {
      await apiRequest('/api/loans', {
        method: 'POST',
        body: JSON.stringify(loanForm),
      });
      toast('Loan Application Submitted', 'Entered document verification and underwriting queue.', 'success');
      setApplyOpen(false);
      setWizardStep(1);
      await fetchLoans();
    } catch (err) {
      toast('Submission Failed', err instanceof Error ? err.message : 'Invalid loan application.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoanAction = async (
    action: 'verify_documents' | 'start_review' | 'approve' | 'reject' | 'disburse'
  ) => {
    if (!detailData) return;
    setActing(true);
    try {
      const res = await apiRequest<{ loan: LoanApplication; repayments: LoanRepayment[] }>(
        `/api/loans/${detailData.loan.id}/action`,
        {
          method: 'POST',
          body: JSON.stringify({ action, notes: actionNotes || undefined }),
        }
      );
      setDetailData(res);
      setActionNotes('');
      toast('Loan Workflow Updated', `${res.loan.id} is now ${res.loan.status}.`, 'success');
      await fetchLoans();
    } catch (err) {
      toast('Action Failed', err instanceof Error ? err.message : 'Unable to advance workflow.', 'error');
    } finally {
      setActing(false);
    }
  };

  // Wizard step 5 live assessment calculation
  const previewEmi = calculateEmi(loanForm.requestedAmount, loanForm.interestRate, loanForm.tenureMonths);
  const previewDti = loanForm.monthlyIncome > 0 ? (loanForm.existingEmis + previewEmi) / loanForm.monthlyIncome : 1;
  const previewScore = Math.min(99, Math.max(20, Math.round((loanForm.creditScore - 480) / 3.2 - previewDti * 20)));

  // Standalone EMI Calculator values
  const calcEmi = calculateEmi(emiPrincipal, emiRate, emiTenure);
  const calcTotalPayable = calcEmi * emiTenure;
  const calcTotalInterest = Math.max(0, calcTotalPayable - emiPrincipal);
  const calcMaxAffordableEmi = Math.max(0, Math.round(eligIncome * 0.5 - eligExisting));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Loan Management System"
        description="End-to-end 8-step credit origination, eligibility & EMI calculation, underwriting review, and simulated disbursement."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Loan Management' }]}
        actions={
          <>
            <button
              type="button"
              onClick={() => setCalcOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#10243A]"
            >
              <Calculator className="h-4 w-4 text-[#13B8A6]" />
              EMI &amp; Eligibility Calculator
            </button>
            {canApply && (
              <button
                type="button"
                onClick={() => {
                  setWizardStep(1);
                  setApplyOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] hover:bg-[#163250] px-4 py-2 text-xs font-semibold text-white shadow-xs"
              >
                <Plus className="h-4 w-4" />
                New Loan Application
              </button>
            )}
          </>
        }
      />

      {kpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <KpiCard label="Total Loan Portfolio" value={formatCurrency(kpis.totalLoanPortfolio, true)} icon={Landmark} accent="navy" />
          <KpiCard label="Pending Applications" value={formatNumber(kpis.pendingApplications)} icon={Clock} accent="amber" />
          <KpiCard label="Approved Loans" value={formatNumber(kpis.approvedLoans)} icon={CheckCircle2} accent="emerald" />
          <KpiCard label="Rejected Loans" value={formatNumber(kpis.rejectedLoans)} icon={XCircle} accent="rose" />
          <KpiCard label="Disbursed Amount" value={formatCurrency(kpis.disbursedAmount, true)} icon={DollarSign} accent="teal" />
          <KpiCard label="Avg. Interest Rate" value={`${kpis.averageInterestRate}%`} icon={Percent} accent="navy" />
        </div>
      )}

      {/* Filters */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col md:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search application ID, customer, or officer..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#13B8A6] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2.5">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by loan type"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Loan Categories</option>
            <option value="Personal Loan">Personal Loan</option>
            <option value="Home Loan">Home Loan</option>
            <option value="Vehicle Loan">Vehicle Loan</option>
            <option value="Business Loan">Business Loan</option>
            <option value="Education Loan">Education Loan</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by loan status"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="Submitted">Submitted</option>
            <option value="Document Verification">Document Verification</option>
            <option value="Under Review">Under Review</option>
            <option value="Approved">Approved</option>
            <option value="Disbursed">Disbursed</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading loan origination portfolio..." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No loan applications found" description="Try adjusting your loan category or status filters." />
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Application ID</th>
                  <th className="px-4 py-3">Customer Name</th>
                  <th className="px-4 py-3">Loan Type</th>
                  <th className="px-4 py-3">Requested Amount</th>
                  <th className="px-4 py-3">Rate / Tenure</th>
                  <th className="px-4 py-3">Application Date</th>
                  <th className="px-4 py-3">Assigned Officer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#10243A]">{l.id}</td>
                    <td className="px-4 py-3 font-medium text-[#10243A]">{l.customerName}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{l.loanType}</td>
                    <td className="px-4 py-3 font-bold text-[#10243A]">{formatCurrency(l.requestedAmount)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{l.interestRate}% / {l.tenureMonths}m</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(l.applicationDate)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{l.assignedOfficerName}</td>
                    <td className="px-4 py-3"><Badge label={l.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(l)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-[#0F9D8D] px-2.5 py-1.5 text-xs font-semibold text-[#10243A]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Review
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

      {/* Multi-Step New Loan Application Wizard */}
      <Modal
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        title="New Loan Application Wizard"
        subtitle={`Step ${wizardStep} of 5 — Intake & Automated Eligibility Assessment`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          {/* Stepper Header */}
          <div className="grid grid-cols-5 gap-2">
            {['1. Customer', '2. Loan Details', '3. Income', '4. Documents', '5. Eligibility'].map((label, idx) => {
              const s = idx + 1;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setWizardStep(s)}
                  className={`rounded-lg px-2 py-2 text-[11px] font-semibold text-center border transition-colors ${
                    wizardStep === s
                      ? 'border-[#13B8A6] bg-teal-50 text-[#0F9D8D]'
                      : wizardStep > s
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {wizardStep === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Select Existing Customer *</label>
                <select
                  value={loanForm.customerId}
                  onChange={(e) => setLoanForm({ ...loanForm, customerId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.id}) — {c.customerType} • KYC {c.kycStatus}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Purpose of Loan</label>
                <input
                  type="text"
                  value={loanForm.purpose}
                  onChange={(e) => setLoanForm({ ...loanForm, purpose: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {wizardStep === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Loan Category</label>
                <select
                  value={loanForm.loanType}
                  onChange={(e) => setLoanForm({ ...loanForm, loanType: e.target.value as LoanApplication['loanType'] })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="Personal Loan">Personal Loan</option>
                  <option value="Home Loan">Home Loan</option>
                  <option value="Vehicle Loan">Vehicle Loan</option>
                  <option value="Business Loan">Business Loan</option>
                  <option value="Education Loan">Education Loan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Requested Amount ($)</label>
                <input
                  type="number"
                  min={1000}
                  value={loanForm.requestedAmount}
                  onChange={(e) => setLoanForm({ ...loanForm, requestedAmount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                <input
                  type="number"
                  step="0.1"
                  min={1}
                  value={loanForm.interestRate}
                  onChange={(e) => setLoanForm({ ...loanForm, interestRate: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tenure (Months)</label>
                <input
                  type="number"
                  min={6}
                  max={360}
                  value={loanForm.tenureMonths}
                  onChange={(e) => setLoanForm({ ...loanForm, tenureMonths: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {wizardStep === 3 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Employment Type</label>
                <select
                  value={loanForm.employmentType}
                  onChange={(e) => setLoanForm({ ...loanForm, employmentType: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option>Salaried</option>
                  <option>Self-Employed / Business</option>
                  <option>Corporate Executive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Employer / Business Name</label>
                <input
                  type="text"
                  value={loanForm.employerName}
                  onChange={(e) => setLoanForm({ ...loanForm, employerName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Monthly Net Income ($)</label>
                <input
                  type="number"
                  min={500}
                  value={loanForm.monthlyIncome}
                  onChange={(e) => setLoanForm({ ...loanForm, monthlyIncome: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Existing Monthly EMIs ($)</label>
                <input
                  type="number"
                  min={0}
                  value={loanForm.existingEmis}
                  onChange={(e) => setLoanForm({ ...loanForm, existingEmis: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Simulated Credit Score (300-900)</label>
                <input
                  type="number"
                  min={300}
                  max={900}
                  value={loanForm.creditScore}
                  onChange={(e) => setLoanForm({ ...loanForm, creditScore: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {wizardStep === 4 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">Select supporting verification documents attached to this application:</p>
              {[
                'Identity & KYC Pack',
                'Income / Tax Statements (6M)',
                'Bank Statements (12M)',
                'Collateral / Asset Valuation',
                'Business Registration & Financials',
              ].map((doc) => {
                const checked = loanForm.documentsSubmitted.includes(doc);
                return (
                  <label
                    key={doc}
                    className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setLoanForm((prev) => ({
                          ...prev,
                          documentsSubmitted: checked
                            ? prev.documentsSubmitted.filter((d) => d !== doc)
                            : [...prev.documentsSubmitted, doc],
                        }));
                      }}
                      className="rounded text-[#13B8A6]"
                    />
                    <FileCheck className="h-4 w-4 text-[#13B8A6]" />
                    <span className="text-sm font-medium text-[#10243A]">{doc}</span>
                  </label>
                );
              })}
            </div>
          )}

          {wizardStep === 5 && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-5 space-y-3">
              <h4 className="text-sm font-bold text-[#10243A]">Automated Pre-Underwriting Eligibility Assessment</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg bg-white p-3 border border-slate-200">
                  <span className="text-slate-400 block">Estimated Monthly EMI</span>
                  <span className="text-base font-bold text-[#10243A]">{formatCurrency(previewEmi)}</span>
                </div>
                <div className="rounded-lg bg-white p-3 border border-slate-200">
                  <span className="text-slate-400 block">Debt-to-Income Ratio</span>
                  <span className="text-base font-bold text-[#10243A]">{Math.round(previewDti * 100)}%</span>
                </div>
                <div className="rounded-lg bg-white p-3 border border-slate-200">
                  <span className="text-slate-400 block">Eligibility Score</span>
                  <span className="text-base font-bold text-[#0F9D8D]">{previewScore} / 100</span>
                </div>
                <div className="rounded-lg bg-white p-3 border border-slate-200">
                  <span className="text-slate-400 block">Recommendation</span>
                  <Badge
                    label={previewScore >= 65 && previewDti <= 0.55 ? 'Eligible' : previewScore >= 45 ? 'Conditional' : 'Ineligible'}
                    className="mt-1"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Note: Eligibility assessment is advisory only. Steps 6–8 (Officer Review, Approval/Rejection, and Disbursement) require authorized human review.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={wizardStep === 1}
              onClick={() => setWizardStep((s) => s - 1)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40"
            >
              Previous
            </button>
            {wizardStep < 5 ? (
              <button
                type="button"
                onClick={() => setWizardStep((s) => s + 1)}
                className="rounded-lg bg-[#10243A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#163250]"
              >
                Next Step &rarr;
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitApplication}
                className="rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] px-5 py-2 text-xs font-semibold text-white"
              >
                {submitting ? 'Submitting...' : 'Submit Application'}
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* EMI & Eligibility Calculator Modal */}
      <Modal
        open={calcOpen}
        onClose={() => setCalcOpen(false)}
        title="Loan EMI & Eligibility Calculator"
        subtitle="Instant amortization and affordability modeling"
        maxWidth="max-w-xl"
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Principal ($)</label>
              <input
                type="number"
                min={1000}
                value={emiPrincipal}
                onChange={(e) => setEmiPrincipal(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Interest Rate (% p.a.)</label>
              <input
                type="number"
                step="0.1"
                min={0.5}
                value={emiRate}
                onChange={(e) => setEmiRate(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tenure (Months)</label>
              <input
                type="number"
                min={6}
                max={360}
                value={emiTenure}
                onChange={(e) => setEmiTenure(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#10243A] text-white p-4">
            <div>
              <span className="text-[11px] text-slate-300 block">Monthly EMI</span>
              <span className="text-xl font-bold text-[#13B8A6]">{formatCurrency(calcEmi)}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-300 block">Total Interest</span>
              <span className="text-lg font-bold">{formatCurrency(calcTotalInterest)}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-300 block">Total Payable</span>
              <span className="text-lg font-bold">{formatCurrency(calcTotalPayable)}</span>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Affordability Check</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Monthly Income ($)</label>
                <input
                  type="number"
                  value={eligIncome}
                  onChange={(e) => setEligIncome(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Existing EMIs ($)</label>
                <input
                  type="number"
                  value={eligExisting}
                  onChange={(e) => setEligExisting(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-center justify-between text-xs">
              <span>Max Recommended Monthly EMI (50% DTI cap): <strong>{formatCurrency(calcMaxAffordableEmi)}</strong></span>
              <Badge label={calcEmi <= calcMaxAffordableEmi ? 'Eligible' : 'Ineligible'} />
            </div>
          </div>
        </div>
      </Modal>

      {/* Loan Detail, Workflow Actions & Repayment Schedule Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={`Loan Underwriting — ${detailData?.loan.id}`}
        subtitle={`${detailData?.loan.customerName} • ${detailData?.loan.loanType}`}
        maxWidth="max-w-4xl"
      >
        {detailData && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100 text-xs">
              <div>
                <span className="text-slate-400 block">Requested / Approved</span>
                <span className="font-bold text-[#10243A]">
                  {formatCurrency(detailData.loan.requestedAmount)} / {formatCurrency(detailData.loan.approvedAmount)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Monthly EMI</span>
                <span className="font-bold text-[#10243A]">{formatCurrency(detailData.loan.monthlyEmi)}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Credit / Eligibility</span>
                <span className="font-bold text-[#0F9D8D]">
                  {detailData.loan.creditScore} ({detailData.loan.eligibilityStatus})
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Current Status</span>
                <Badge label={detailData.loan.status} className="mt-0.5" />
              </div>
            </div>

            {/* 8-Step Visual Timeline */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                8-Step Loan Application Timeline
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {detailData.loan.timeline.map((step) => (
                  <div
                    key={step.step}
                    className={`rounded-lg border p-3 text-xs ${
                      step.status === 'completed'
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : step.status === 'current'
                        ? 'border-[#13B8A6] bg-teal-50'
                        : step.status === 'rejected'
                        ? 'border-rose-200 bg-rose-50'
                        : 'border-slate-200 bg-white opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#10243A]">Step {step.step}</span>
                      <Badge
                        label={step.status}
                        tone={
                          step.status === 'completed'
                            ? 'success'
                            : step.status === 'current'
                            ? 'teal'
                            : step.status === 'rejected'
                            ? 'danger'
                            : 'neutral'
                        }
                      />
                    </div>
                    <p className="font-semibold text-[#10243A] mt-1">{step.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{step.note}</p>
                    {step.timestamp && (
                      <p className="text-[10px] text-slate-400 mt-1">{formatDateTime(step.timestamp)}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Documents & Underwriting Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Verification Documents</h4>
                {detailData.loan.documents.map((doc) => (
                  <div key={doc.name} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-b-0">
                    <span className="font-medium text-[#10243A]">{doc.name}</span>
                    <Badge label={doc.status} />
                  </div>
                ))}
              </div>

              {(canReview || canApprove) &&
                !['Disbursed', 'Rejected'].includes(detailData.loan.status) && (
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Officer Workflow Action</h4>
                    <textarea
                      rows={2}
                      value={actionNotes}
                      onChange={(e) => setActionNotes(e.target.value)}
                      placeholder="Add underwriting or verification notes..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      {canReview && ['Submitted', 'Document Verification'].includes(detailData.loan.status) && (
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => handleLoanAction('verify_documents')}
                          className="rounded-lg bg-[#10243A] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Verify Docs &amp; Review
                        </button>
                      )}
                      {canApprove && ['Submitted', 'Document Verification', 'Under Review'].includes(detailData.loan.status) && (
                        <>
                          <button
                            type="button"
                            disabled={acting}
                            onClick={() => handleLoanAction('approve')}
                            className="rounded-lg bg-[#13B8A6] hover:bg-[#0F9D8D] px-3.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Approve Loan
                          </button>
                          <button
                            type="button"
                            disabled={acting}
                            onClick={() => handleLoanAction('reject')}
                            className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Reject Loan
                          </button>
                        </>
                      )}
                      {canReview && detailData.loan.status === 'Approved' && (
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => handleLoanAction('disburse')}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white"
                        >
                          Simulate Loan Disbursement
                        </button>
                      )}
                    </div>
                  </div>
                )}
            </div>

            {/* Repayment Schedule */}
            {detailData.repayments.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Loan Repayment Schedule (First {detailData.repayments.length} Installments)
                </h4>
                <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Due Date</th>
                        <th className="px-3 py-2">Principal</th>
                        <th className="px-3 py-2">Interest</th>
                        <th className="px-3 py-2">EMI</th>
                        <th className="px-3 py-2">Balance</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailData.repayments.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-mono">{r.installmentNumber}</td>
                          <td className="px-3 py-2">{formatDate(r.dueDate)}</td>
                          <td className="px-3 py-2">{formatCurrency(r.principalComponent)}</td>
                          <td className="px-3 py-2">{formatCurrency(r.interestComponent)}</td>
                          <td className="px-3 py-2 font-semibold">{formatCurrency(r.totalEmi)}</td>
                          <td className="px-3 py-2">{formatCurrency(r.outstandingBalance)}</td>
                          <td className="px-3 py-2"><Badge label={r.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
