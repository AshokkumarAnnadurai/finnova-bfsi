import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb } from '../services/db.js';

const router = Router();

interface BucketData {
  key: string;
  month: string;
  deposits: number;
  withdrawals: number;
  netFlow: number;
  revenue: number;
  interestIncome: number;
  premiumIncome: number;
  feeIncome: number;
  txnCount: number;
  flaggedCount: number;
  customers: number;
}

function pctDelta(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

router.get('/', requireAuth, requirePermission('dashboard:view'), async (req, res) => {
  const db = await getDb();
  const range = (req.query.range as string) || '12m';
  const dateFromParam = (req.query.dateFrom as string) || '';
  const dateToParam = (req.query.dateTo as string) || '';

  const latestTxnTs = db.transactions.reduce((mx, t) => Math.max(mx, new Date(t.transactionDate).getTime()), 0);
  const anchorMs = Math.max(Date.now(), latestTxnTs, new Date('2026-12-05T23:59:59Z').getTime());

  let startMs: number;
  let endMs: number;

  if (dateFromParam || dateToParam) {
    startMs = dateFromParam ? new Date(`${dateFromParam}T00:00:00Z`).getTime() : 0;
    endMs = dateToParam ? new Date(`${dateToParam}T23:59:59Z`).getTime() : anchorMs;
  } else if (range === 'all') {
    const earliestCust = db.customers.reduce((mn, c) => Math.min(mn, new Date(c.registrationDate).getTime()), anchorMs);
    const earliestTxn = db.transactions.reduce((mn, t) => Math.min(mn, new Date(t.transactionDate).getTime()), anchorMs);
    const earliestPol = db.insurancePolicies.reduce((mn, p) => Math.min(mn, new Date(p.startDate).getTime()), anchorMs);
    const earliestLoan = db.loanApplications.reduce((mn, l) => Math.min(mn, new Date(l.applicationDate).getTime()), anchorMs);
    startMs = Math.min(earliestCust, earliestTxn, earliestPol, earliestLoan);
    endMs = anchorMs;
  } else {
    const cutoffDays = range === '30d' ? 30 : range === '90d' ? 90 : range === '6m' ? 180 : 365;
    endMs = anchorMs;
    startMs = endMs - cutoffDays * 86400000;
  }

  const windowSpanMs = Math.max(86400000, endMs - startMs);
  const prevStartMs = startMs - windowSpanMs;
  const prevEndMs = startMs - 1;

  const inRange = (iso: string) => {
    const ts = new Date(iso).getTime();
    return ts >= startMs && ts <= endMs;
  };
  const inPrevRange = (iso: string) => {
    const ts = new Date(iso).getTime();
    return ts >= prevStartMs && ts <= prevEndMs;
  };

  const filteredTxns = db.transactions.filter((t) => inRange(t.transactionDate));
  const prevTxns = db.transactions.filter((t) => inPrevRange(t.transactionDate));

  const filteredLoans = db.loanApplications.filter((l) => inRange(l.applicationDate));
  const filteredCustomers = db.customers.filter((c) => inRange(c.registrationDate));
  const prevCustomers = db.customers.filter((c) => inPrevRange(c.registrationDate));

  const filteredRepayments = db.loanRepayments.filter((r) => r.status === 'Paid' && r.paidAt && inRange(r.paidAt));
  const prevRepayments = db.loanRepayments.filter((r) => r.status === 'Paid' && r.paidAt && inPrevRange(r.paidAt));

  const filteredPolicies = db.insurancePolicies.filter((p) => p.status !== 'Cancelled' && inRange(p.startDate));
  const prevPolicies = db.insurancePolicies.filter((p) => p.status !== 'Cancelled' && inPrevRange(p.startDate));

  // Only show period-over-period delta when a meaningful prior baseline exists (e.g. 30d, 90d, 6m)
  const hasPriorBaseline = !dateFromParam && !dateToParam && ['30d', '90d', '6m'].includes(range);

  // KPI calculations
  const totalCustomers = db.customers.length;
  const newCustomersInPeriod = filteredCustomers.length;
  const customerGrowthDeltaPct = hasPriorBaseline ? pctDelta(filteredCustomers.length, prevCustomers.length) : null;

  const nonClosedAccounts = db.accounts.filter((a) => a.status !== 'Closed');
  const totalDeposits = nonClosedAccounts.reduce((sum, a) => sum + a.balance, 0);
  const periodCreditVolume = filteredTxns
    .filter((t) => t.status === 'Successful' && t.direction === 'Credit')
    .reduce((s, t) => s + t.amount, 0);
  const periodDebitVolume = filteredTxns
    .filter((t) => t.status === 'Successful' && t.direction === 'Debit')
    .reduce((s, t) => s + t.amount, 0);
  const netDepositFlow = periodCreditVolume - periodDebitVolume;

  const allDisbursedOrApproved = db.loanApplications.filter((l) => l.status === 'Disbursed' || l.status === 'Approved');
  const totalLoans = allDisbursedOrApproved.reduce((sum, l) => sum + (l.approvedAmount || l.requestedAmount), 0);

  const periodApprovedOrDisbursed = filteredLoans.filter((l) => l.status === 'Disbursed' || l.status === 'Approved');
  const periodRejected = filteredLoans.filter((l) => l.status === 'Rejected');
  const periodDecided = periodApprovedOrDisbursed.length + periodRejected.length;
  const allRejected = db.loanApplications.filter((l) => l.status === 'Rejected').length;
  const allDecided = allDisbursedOrApproved.length + allRejected;

  const loanApprovalRate =
    periodDecided > 0
      ? Math.round((periodApprovedOrDisbursed.length / periodDecided) * 1000) / 10
      : allDecided > 0
      ? Math.round((allDisbursedOrApproved.length / allDecided) * 1000) / 10
      : 0;

  const activeAccounts = db.accounts.filter((a) => a.status === 'Active').length;
  const totalAccounts = db.accounts.length;

  const totalTransactions = filteredTxns.length;
  const successfulTxnsInPeriod = filteredTxns.filter((t) => t.status === 'Successful');
  const txnVolumeInPeriod = successfulTxnsInPeriod.reduce((s, t) => s + t.amount, 0);
  const prevTxnVolume = prevTxns.filter((t) => t.status === 'Successful').reduce((s, t) => s + t.amount, 0);
  const txnVolumeDeltaPct = hasPriorBaseline ? pctDelta(txnVolumeInPeriod, prevTxnVolume) : null;
  const txnSuccessRate = totalTransactions > 0 ? Math.round((successfulTxnsInPeriod.length / totalTransactions) * 1000) / 10 : 0;

  const pendingLoansAll = db.loanApplications.filter((l) =>
    ['Submitted', 'Document Verification', 'Under Review'].includes(l.status)
  );
  const pendingLoanApplications = pendingLoansAll.length;
  const pendingLoanAmount = pendingLoansAll.reduce((s, l) => s + l.requestedAmount, 0);

  const activePoliciesList = db.insurancePolicies.filter((p) => p.status === 'Active');
  const activeInsurancePolicies = activePoliciesList.length;
  const expiringSoonCount = db.insurancePolicies.filter((p) => {
    if (p.status === 'Pending Renewal') return true;
    const exp = new Date(p.expiryDate).getTime();
    return p.status === 'Active' && exp >= anchorMs && exp <= anchorMs + 35 * 86400000;
  }).length;

  const interestRevenue = Math.round(filteredRepayments.reduce((sum, r) => sum + r.interestComponent, 0));
  const premiumRevenue = Math.round(filteredPolicies.reduce((sum, p) => sum + p.premiumAmount, 0));
  const txnFeeRevenue = successfulTxnsInPeriod.reduce((sum, t) => sum + Math.round(t.amount * 0.0025), 0);
  const totalRevenue = interestRevenue + premiumRevenue + txnFeeRevenue;

  const prevInterestRev = Math.round(prevRepayments.reduce((sum, r) => sum + r.interestComponent, 0));
  const prevPremiumRev = Math.round(prevPolicies.reduce((sum, p) => sum + p.premiumAmount, 0));
  const prevFeeRev = prevTxns.filter((t) => t.status === 'Successful').reduce((sum, t) => sum + Math.round(t.amount * 0.0025), 0);
  const prevTotalRevenue = prevInterestRev + prevPremiumRev + prevFeeRev;
  const revenueDeltaPct = hasPriorBaseline ? pctDelta(totalRevenue, prevTotalRevenue) : null;

  const npaLoans = db.loanApplications.filter((l) => l.npaFlag);
  const npaAmount = npaLoans.reduce((sum, l) => sum + (l.approvedAmount || l.requestedAmount), 0);
  const npaRatio = totalLoans > 0 ? Math.round((npaAmount / totalLoans) * 1000) / 10 : 0;

  // Adaptive time-series bucketing
  const spanDays = Math.ceil(windowSpanMs / 86400000);
  const useWeeklyBuckets = spanDays <= 45;
  const buckets = new Map<string, BucketData>();

  const makeEmptyBucket = (key: string, label: string): BucketData => ({
    key,
    month: label,
    deposits: 0,
    withdrawals: 0,
    netFlow: 0,
    revenue: 0,
    interestIncome: 0,
    premiumIncome: 0,
    feeIncome: 0,
    txnCount: 0,
    flaggedCount: 0,
    customers: 0,
  });

  if (useWeeklyBuckets) {
    const weekCount = Math.max(4, Math.ceil(spanDays / 7));
    for (let w = weekCount - 1; w >= 0; w--) {
      const wStart = new Date(endMs - (w + 1) * 7 * 86400000 + 1);
      const label = wStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      const key = `W-${weekCount - w}`;
      buckets.set(key, makeEmptyBucket(key, label));
    }
  } else {
    const startDt = new Date(startMs);
    const endDt = new Date(endMs);
    const cursor = new Date(Date.UTC(startDt.getUTCFullYear(), startDt.getUTCMonth(), 1));
    const endCursor = new Date(Date.UTC(endDt.getUTCFullYear(), endDt.getUTCMonth(), 1));
    while (cursor <= endCursor) {
      const key = cursor.toISOString().slice(0, 7);
      const label = cursor.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      buckets.set(key, makeEmptyBucket(key, label));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }

  const bucketKeys = Array.from(buckets.keys());
  const resolveBucketKey = (iso: string): string | null => {
    if (!useWeeklyBuckets) return iso.slice(0, 7);
    const ts = new Date(iso).getTime();
    if (ts < startMs || ts > endMs) return null;
    const ratio = (ts - startMs) / Math.max(1, endMs - startMs);
    const idx = Math.min(bucketKeys.length - 1, Math.max(0, Math.floor(ratio * bucketKeys.length)));
    return bucketKeys[idx] || null;
  };

  for (const t of filteredTxns) {
    const key = resolveBucketKey(t.transactionDate);
    if (!key) continue;
    const b = buckets.get(key);
    if (!b) continue;
    b.txnCount += 1;
    if (t.flagged || t.status === 'Under Review') b.flaggedCount += 1;
    if (t.status === 'Successful') {
      if (t.direction === 'Credit') b.deposits += t.amount;
      else b.withdrawals += t.amount;
      const fee = Math.round(t.amount * 0.0025);
      b.feeIncome += fee;
      b.revenue += fee;
    }
    b.netFlow = b.deposits - b.withdrawals;
  }

  for (const c of filteredCustomers) {
    const key = resolveBucketKey(c.registrationDate);
    if (!key) continue;
    const b = buckets.get(key);
    if (b) b.customers += 1;
  }

  for (const r of filteredRepayments) {
    if (!r.paidAt) continue;
    const key = resolveBucketKey(r.paidAt);
    if (!key) continue;
    const b = buckets.get(key);
    if (b) {
      b.interestIncome += r.interestComponent;
      b.revenue += r.interestComponent;
    }
  }

  for (const p of filteredPolicies) {
    const key = resolveBucketKey(p.startDate);
    if (!key) continue;
    const b = buckets.get(key);
    if (b) {
      b.premiumIncome += p.premiumAmount;
      b.revenue += p.premiumAmount;
    }
  }

  const timeSeries = Array.from(buckets.values());
  let runningCustomers = db.customers.filter((c) => new Date(c.registrationDate).getTime() < startMs).length;
  const customerAcquisition = timeSeries.map((t) => {
    runningCustomers += t.customers;
    return { month: t.month, customers: t.customers, cumulative: runningCustomers };
  });

  const loanSource = filteredLoans.length > 0 ? filteredLoans : db.loanApplications;
  const loanCatMap = new Map<string, { category: string; loanType: string; count: number; amount: number }>();
  for (const l of loanSource) {
    const curr = loanCatMap.get(l.loanType) || {
      category: l.loanType.replace(' Loan', ''),
      loanType: l.loanType,
      count: 0,
      amount: 0,
    };
    curr.count += 1;
    curr.amount += l.approvedAmount || l.requestedAmount;
    loanCatMap.set(l.loanType, curr);
  }

  const loanStatusMap = new Map<string, { count: number; amount: number }>();
  for (const l of loanSource) {
    const curr = loanStatusMap.get(l.status) || { count: 0, amount: 0 };
    curr.count += 1;
    curr.amount += l.approvedAmount || l.requestedAmount;
    loanStatusMap.set(l.status, curr);
  }

  const insSource = filteredPolicies.length > 0 ? filteredPolicies : db.insurancePolicies;
  const insMap = new Map<string, { category: string; insuranceType: string; count: number; coverage: number; premium: number }>();
  for (const p of insSource) {
    const curr = insMap.get(p.insuranceType) || {
      category: p.insuranceType.replace(' Insurance', ''),
      insuranceType: p.insuranceType,
      count: 0,
      coverage: 0,
      premium: 0,
    };
    curr.count += 1;
    curr.coverage += p.coverageAmount;
    curr.premium += p.premiumAmount;
    insMap.set(p.insuranceType, curr);
  }

  const recentTransactions = (filteredTxns.length > 0 ? filteredTxns : db.transactions).slice(0, 10);
  const pendingApprovals = pendingLoansAll.slice(0, 8);
  const recentRegistrations = [...(filteredCustomers.length > 0 ? filteredCustomers : db.customers)]
    .sort((a, b) => b.registrationDate.localeCompare(a.registrationDate))
    .slice(0, 6);
  const unreadNotifications = db.notifications.filter((n) => !n.read);
  const recentAlerts = (unreadNotifications.length > 0 ? unreadNotifications : db.notifications).slice(0, 8);

  res.json({
    range,
    window: {
      startDate: new Date(startMs).toISOString().slice(0, 10),
      endDate: new Date(endMs).toISOString().slice(0, 10),
      granularity: useWeeklyBuckets ? 'weekly' : 'monthly',
      filteredLoanCount: filteredLoans.length,
    },
    kpis: {
      totalCustomers,
      newCustomersInPeriod,
      customerGrowthDeltaPct,
      totalDeposits,
      netDepositFlow,
      totalLoans,
      loansInPeriodCount: filteredLoans.length,
      activeAccounts,
      totalAccounts,
      totalTransactions,
      txnVolumeInPeriod,
      txnVolumeDeltaPct,
      txnSuccessRate,
      loanApprovalRate,
      pendingLoanApplications,
      pendingLoanAmount,
      activeInsurancePolicies,
      expiringSoonCount,
      totalRevenue,
      revenueBreakdown: {
        interestIncome: interestRevenue,
        premiumIncome: premiumRevenue,
        feeIncome: txnFeeRevenue,
      },
      revenueDeltaPct,
      npaAmount,
      npaRatio,
      npaCount: npaLoans.length,
    },
    charts: {
      monthlyRevenue: timeSeries.map((t) => ({
        month: t.month,
        revenue: t.revenue,
        interestIncome: t.interestIncome,
        premiumIncome: t.premiumIncome,
        feeIncome: t.feeIncome,
      })),
      depositVsWithdrawal: timeSeries.map((t) => ({
        month: t.month,
        deposits: t.deposits,
        withdrawals: t.withdrawals,
        netFlow: t.netFlow,
      })),
      loanByCategory: Array.from(loanCatMap.values()),
      customerAcquisition,
      loanStatusDistribution: Array.from(loanStatusMap.entries()).map(([status, v]) => ({
        status,
        count: v.count,
        amount: v.amount,
      })),
      insuranceDistribution: Array.from(insMap.values()),
      transactionVolume: timeSeries.map((t) => ({
        month: t.month,
        volume: t.deposits + t.withdrawals,
        count: t.txnCount,
        flaggedCount: t.flaggedCount,
      })),
    },
    lists: {
      recentTransactions,
      pendingApprovals,
      recentRegistrations,
      recentAlerts,
      unreadAlertsCount: unreadNotifications.length,
      openComplianceCases: db.complianceCases.filter((c) => c.status === 'Open' || c.status === 'Escalated').slice(0, 5),
    },
  });
});

export default router;
