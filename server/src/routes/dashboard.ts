import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb } from '../services/db.js';

const router = Router();

router.get('/', requireAuth, requirePermission('dashboard:view'), async (req, res) => {
  const db = await getDb();
  const range = (req.query.range as string) || '12m';

  const cutoffDays =
    range === '30d' ? 30 : range === '90d' ? 90 : range === '6m' ? 180 : range === '12m' ? 365 : 9999;
  const anchor = new Date('2026-12-05T23:59:59Z').getTime();
  const cutoffTime = anchor - cutoffDays * 86400000;

  const filteredTxns = db.transactions.filter((t) => new Date(t.transactionDate).getTime() >= cutoffTime);
  const filteredLoans = db.loanApplications.filter((l) => new Date(l.applicationDate).getTime() >= cutoffTime);
  const filteredCustomers = db.customers.filter((c) => new Date(c.registrationDate).getTime() >= cutoffTime);

  const totalCustomers = db.customers.length;
  const totalDeposits = db.accounts
    .filter((a) => a.status !== 'Closed')
    .reduce((sum, a) => sum + a.balance, 0);

  const disbursedOrApprovedLoans = db.loanApplications.filter(
    (l) => l.status === 'Disbursed' || l.status === 'Approved'
  );
  const totalLoans = disbursedOrApprovedLoans.reduce(
    (sum, l) => sum + (l.approvedAmount || l.requestedAmount),
    0
  );
  const activeAccounts = db.accounts.filter((a) => a.status === 'Active').length;
  const totalTransactions = filteredTxns.length;

  const rejectedLoans = db.loanApplications.filter((l) => l.status === 'Rejected').length;
  const decidedCount = disbursedOrApprovedLoans.length + rejectedLoans;
  const loanApprovalRate = decidedCount > 0 ? Math.round((disbursedOrApprovedLoans.length / decidedCount) * 1000) / 10 : 0;

  const pendingLoanApplications = db.loanApplications.filter((l) =>
    ['Submitted', 'Document Verification', 'Under Review'].includes(l.status)
  ).length;

  const activeInsurancePolicies = db.insurancePolicies.filter((p) => p.status === 'Active').length;

  // Revenue derived from loan interest income + insurance premiums + transaction service fees
  const interestRevenue = Math.round(
    db.loanRepayments
      .filter((r) => r.status === 'Paid')
      .reduce((sum, r) => sum + r.interestComponent, 0)
  );
  const premiumRevenue = db.insurancePolicies
    .filter((p) => p.status !== 'Cancelled')
    .reduce((sum, p) => sum + p.premiumAmount, 0);
  const txnFeeRevenue = Math.round(
    filteredTxns.filter((t) => t.status === 'Successful').reduce((sum, t) => sum + t.amount * 0.0025, 0)
  );
  const totalRevenue = interestRevenue + premiumRevenue + txnFeeRevenue;

  const npaLoans = db.loanApplications.filter((l) => l.npaFlag);
  const npaAmount = npaLoans.reduce((sum, l) => sum + (l.approvedAmount || l.requestedAmount), 0);
  const npaRatio = totalLoans > 0 ? Math.round((npaAmount / totalLoans) * 1000) / 10 : 0;

  // Build monthly time series (last 12 months)
  const monthBuckets = new Map<
    string,
    { month: string; deposits: number; withdrawals: number; revenue: number; txnCount: number; customers: number }
  >();

  for (let m = 11; m >= 0; m--) {
    const dt = new Date('2026-12-01T00:00:00Z');
    dt.setUTCMonth(dt.getUTCMonth() - m);
    const key = dt.toISOString().slice(0, 7);
    const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    monthBuckets.set(key, { month: label, deposits: 0, withdrawals: 0, revenue: 0, txnCount: 0, customers: 0 });
  }

  for (const t of filteredTxns) {
    const key = t.transactionDate.slice(0, 7);
    const b = monthBuckets.get(key);
    if (!b) continue;
    b.txnCount += 1;
    if (t.status === 'Successful') {
      if (t.direction === 'Credit') {
        b.deposits += t.amount;
      } else {
        b.withdrawals += t.amount;
      }
      b.revenue += Math.round(t.amount * 0.014);
    }
  }

  for (const c of filteredCustomers) {
    const key = c.registrationDate.slice(0, 7);
    const b = monthBuckets.get(key);
    if (b) b.customers += 1;
  }

  for (const p of db.insurancePolicies) {
    const key = p.startDate.slice(0, 7);
    const b = monthBuckets.get(key);
    if (b && p.status !== 'Cancelled') b.revenue += p.premiumAmount;
  }

  const timeSeries = Array.from(monthBuckets.values());

  // Loan distribution by category
  const loanCatMap = new Map<string, { category: string; count: number; amount: number }>();
  for (const l of filteredLoans) {
    const curr = loanCatMap.get(l.loanType) || { category: l.loanType.replace(' Loan', ''), count: 0, amount: 0 };
    curr.count += 1;
    curr.amount += l.approvedAmount || l.requestedAmount;
    loanCatMap.set(l.loanType, curr);
  }

  // Loan status distribution
  const loanStatusMap = new Map<string, number>();
  for (const l of db.loanApplications) {
    loanStatusMap.set(l.status, (loanStatusMap.get(l.status) || 0) + 1);
  }

  // Insurance policy distribution
  const insMap = new Map<string, { category: string; count: number; coverage: number }>();
  for (const p of db.insurancePolicies) {
    const curr = insMap.get(p.insuranceType) || { category: p.insuranceType.replace(' Insurance', ''), count: 0, coverage: 0 };
    curr.count += 1;
    curr.coverage += p.coverageAmount;
    insMap.set(p.insuranceType, curr);
  }

  // Recent records & pending approvals
  const recentTransactions = db.transactions.slice(0, 8);
  const pendingApprovals = db.loanApplications
    .filter((l) => ['Submitted', 'Document Verification', 'Under Review'].includes(l.status))
    .slice(0, 6);
  const recentRegistrations = [...db.customers]
    .sort((a, b) => b.registrationDate.localeCompare(a.registrationDate))
    .slice(0, 6);
  const recentAlerts = db.notifications.filter((n) => !n.read).slice(0, 6);

  res.json({
    range,
    kpis: {
      totalCustomers,
      totalDeposits,
      totalLoans,
      activeAccounts,
      totalTransactions,
      loanApprovalRate,
      pendingLoanApplications,
      activeInsurancePolicies,
      totalRevenue,
      npaAmount,
      npaRatio,
      npaCount: npaLoans.length,
    },
    charts: {
      monthlyRevenue: timeSeries.map((t) => ({ month: t.month, revenue: t.revenue })),
      depositVsWithdrawal: timeSeries.map((t) => ({ month: t.month, deposits: t.deposits, withdrawals: t.withdrawals })),
      loanByCategory: Array.from(loanCatMap.values()),
      customerAcquisition: timeSeries.map((t) => ({ month: t.month, customers: t.customers })),
      loanStatusDistribution: Array.from(loanStatusMap.entries()).map(([status, count]) => ({ status, count })),
      insuranceDistribution: Array.from(insMap.values()),
      transactionVolume: timeSeries.map((t) => ({ month: t.month, volume: t.deposits + t.withdrawals, count: t.txnCount })),
    },
    lists: {
      recentTransactions,
      pendingApprovals,
      recentRegistrations,
      recentAlerts,
      openComplianceCases: db.complianceCases.filter((c) => c.status === 'Open' || c.status === 'Escalated').slice(0, 5),
    },
  });
});

export default router;
