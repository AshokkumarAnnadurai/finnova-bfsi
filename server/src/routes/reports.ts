import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb } from '../services/db.js';

const router = Router();

router.get('/', requireAuth, requirePermission('reports:view'), async (req, res) => {
  const db = await getDb();
  const reportType = (req.query.type as string) || 'Customer Growth Report';
  const dateFrom = (req.query.dateFrom as string) || '';
  const dateTo = (req.query.dateTo as string) || '';
  const category = (req.query.category as string) || '';

  const inRange = (d: string) => {
    const day = d.slice(0, 10);
    if (dateFrom && day < dateFrom) return false;
    if (dateTo && day > dateTo) return false;
    return true;
  };

  if (reportType === 'Customer Growth Report') {
    const filtered = db.customers.filter((c) => inRange(c.registrationDate) && (!category || c.customerType === category));
    const byMonth = new Map<string, number>();
    filtered.forEach((c) => {
      const m = c.registrationDate.slice(0, 7);
      byMonth.set(m, (byMonth.get(m) || 0) + 1);
    });
    const chartData = Array.from(byMonth.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, value]) => ({ name, value }));

    res.json({
      reportType,
      summary: {
        totalRecords: filtered.length,
        verifiedKyc: filtered.filter((c) => c.kycStatus === 'Verified').length,
        activeCustomers: filtered.filter((c) => c.status === 'Active').length,
      },
      chartData,
      columns: ['Customer ID', 'Full Name', 'Segment', 'KYC Status', 'Risk', 'Registration Date'],
      rows: filtered.map((c) => [c.id, c.fullName, c.customerType, c.kycStatus, c.riskCategory, c.registrationDate]),
    });
    return;
  }

  if (reportType === 'Deposit Report') {
    const filtered = db.accounts.filter((a) => inRange(a.openingDate) && (!category || a.accountType === category));
    const byType = new Map<string, number>();
    filtered.forEach((a) => byType.set(a.accountType, (byType.get(a.accountType) || 0) + a.balance));
    res.json({
      reportType,
      summary: {
        totalRecords: filtered.length,
        totalBalance: filtered.reduce((s, a) => s + a.balance, 0),
        activeAccounts: filtered.filter((a) => a.status === 'Active').length,
      },
      chartData: Array.from(byType.entries()).map(([name, value]) => ({ name, value })),
      columns: ['Account Number', 'Customer', 'Type', 'Branch', 'Balance', 'Status'],
      rows: filtered.map((a) => [a.accountNumber, a.customerName, a.accountType, a.branch, a.balance, a.status]),
    });
    return;
  }

  if (reportType === 'Transaction Report') {
    const filtered = db.transactions.filter((t) => inRange(t.transactionDate) && (!category || t.type === category));
    const byType = new Map<string, number>();
    filtered.forEach((t) => byType.set(t.type, (byType.get(t.type) || 0) + t.amount));
    res.json({
      reportType,
      summary: {
        totalRecords: filtered.length,
        totalVolume: filtered.reduce((s, t) => s + t.amount, 0),
        successfulCount: filtered.filter((t) => t.status === 'Successful').length,
      },
      chartData: Array.from(byType.entries()).map(([name, value]) => ({ name, value })),
      columns: ['Transaction ID', 'Date', 'Customer', 'Type', 'Amount', 'Status'],
      rows: filtered.slice(0, 100).map((t) => [t.id, t.transactionDate.slice(0, 10), t.customerName, t.type, t.amount, t.status]),
    });
    return;
  }

  if (reportType === 'Loan Portfolio Report' || reportType === 'Loan Approval Report') {
    const filtered = db.loanApplications.filter((l) => inRange(l.applicationDate) && (!category || l.loanType === category));
    const byKey = new Map<string, number>();
    filtered.forEach((l) => {
      const k = reportType === 'Loan Portfolio Report' ? l.loanType : l.status;
      const val = reportType === 'Loan Portfolio Report' ? l.approvedAmount || l.requestedAmount : 1;
      byKey.set(k, (byKey.get(k) || 0) + val);
    });
    res.json({
      reportType,
      summary: {
        totalRecords: filtered.length,
        totalRequested: filtered.reduce((s, l) => s + l.requestedAmount, 0),
        approvedCount: filtered.filter((l) => l.status === 'Approved' || l.status === 'Disbursed').length,
      },
      chartData: Array.from(byKey.entries()).map(([name, value]) => ({ name, value })),
      columns: ['Application ID', 'Customer', 'Loan Type', 'Requested', 'Approved', 'Status'],
      rows: filtered.map((l) => [l.id, l.customerName, l.loanType, l.requestedAmount, l.approvedAmount, l.status]),
    });
    return;
  }

  if (reportType === 'Insurance Portfolio Report') {
    const filtered = db.insurancePolicies.filter((p) => inRange(p.startDate) && (!category || p.insuranceType === category));
    const byType = new Map<string, number>();
    filtered.forEach((p) => byType.set(p.insuranceType, (byType.get(p.insuranceType) || 0) + p.premiumAmount));
    res.json({
      reportType,
      summary: {
        totalRecords: filtered.length,
        totalPremium: filtered.reduce((s, p) => s + p.premiumAmount, 0),
        activeCount: filtered.filter((p) => p.status === 'Active').length,
      },
      chartData: Array.from(byType.entries()).map(([name, value]) => ({ name, value })),
      columns: ['Policy Number', 'Customer', 'Type', 'Premium', 'Coverage', 'Status'],
      rows: filtered.map((p) => [p.policyNumber, p.customerName, p.insuranceType, p.premiumAmount, p.coverageAmount, p.status]),
    });
    return;
  }

  if (reportType === 'Claims Report') {
    const filtered = db.insuranceClaims.filter((c) => inRange(c.filedDate) && (!category || c.insuranceType === category));
    const byStatus = new Map<string, number>();
    filtered.forEach((c) => byStatus.set(c.status, (byStatus.get(c.status) || 0) + 1));
    res.json({
      reportType,
      summary: {
        totalRecords: filtered.length,
        totalClaimed: filtered.reduce((s, c) => s + c.claimAmount, 0),
        settledCount: filtered.filter((c) => c.status === 'Settled').length,
      },
      chartData: Array.from(byStatus.entries()).map(([name, value]) => ({ name, value })),
      columns: ['Claim Number', 'Policy', 'Customer', 'Claimed Amount', 'Approved', 'Status'],
      rows: filtered.map((c) => [c.claimNumber, c.policyNumber, c.customerName, c.claimAmount, c.approvedAmount, c.status]),
    });
    return;
  }

  // Risk and Compliance Report
  const filtered = db.complianceCases.filter((c) => inRange(c.createdAt) && (!category || c.riskCategory === category));
  const byRisk = new Map<string, number>();
  filtered.forEach((c) => byRisk.set(c.riskCategory, (byRisk.get(c.riskCategory) || 0) + 1));
  res.json({
    reportType: 'Risk and Compliance Report',
    summary: {
      totalRecords: filtered.length,
      openCases: filtered.filter((c) => ['Open', 'Under Investigation', 'Escalated'].includes(c.status)).length,
      resolvedCases: filtered.filter((c) => c.status === 'Resolved' || c.status === 'Dismissed').length,
    },
    chartData: Array.from(byRisk.entries()).map(([name, value]) => ({ name, value })),
    columns: ['Case ID', 'Customer', 'Alert Type', 'Risk Category', 'Score', 'Status'],
    rows: filtered.map((c) => [c.id, c.customerName, c.alertType, c.riskCategory, c.riskScore, c.status]),
  });
});

export default router;
