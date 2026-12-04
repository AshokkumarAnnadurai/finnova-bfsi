import { GoogleGenAI } from '@google/genai';
import { DatabaseSchema } from '../types.js';
import { getDb } from './db.js';

function fmtCurrency(n: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
}

export interface GroundedSnapshot {
  generatedAt: string;
  environment: string;
  totals: {
    customers: number;
    activeCustomers: number;
    accounts: number;
    totalDeposits: number;
    totalLoansRequested: number;
    disbursedLoanPortfolio: number;
    approvedOrDisbursedLoans: number;
    pendingLoanApplications: number;
    rejectedLoans: number;
    loanApprovalRatePct: number;
    npaLoansCount: number;
    npaExposure: number;
    totalTransactions: number;
    successfulTxnVolume: number;
    flaggedTransactionsCount: number;
    totalPolicies: number;
    activePolicies: number;
    expiringSoonPoliciesCount: number;
    totalPremiumCollection: number;
    pendingClaimsCount: number;
    openComplianceCasesCount: number;
    highOrCriticalRiskCustomersCount: number;
  };
  pendingLoans: { id: string; customerName: string; loanType: string; requestedAmount: number; status: string; creditScore: number; assignedOfficerName: string }[];
  highRiskCustomers: { id: string; fullName: string; customerType: string; riskCategory: string; riskScore: number; kycStatus: string }[];
  expiringPolicies: { policyNumber: string; customerName: string; insuranceType: string; expiryDate: string; premiumAmount: number; status: string }[];
  unusualTransactions: { id: string; customerName: string; type: string; amount: number; status: string; transactionDate: string; description: string }[];
  monthlyAcquisition: { month: string; customersAdded: number }[];
  monthlyPerformance: { month: string; deposits: number; withdrawals: number; txnCount: number }[];
}

export function buildGroundedSnapshot(db: DatabaseSchema): GroundedSnapshot {
  const activeAccounts = db.accounts.filter((a) => a.status === 'Active');
  const totalDeposits = db.accounts
    .filter((a) => a.status !== 'Closed')
    .reduce((sum, a) => sum + a.balance, 0);

  const pendingLoanStatuses = new Set(['Submitted', 'Document Verification', 'Under Review']);
  const pendingLoansList = db.loanApplications.filter((l) => pendingLoanStatuses.has(l.status));
  const approvedOrDisbursed = db.loanApplications.filter((l) => l.status === 'Approved' || l.status === 'Disbursed');
  const disbursedLoans = db.loanApplications.filter((l) => l.status === 'Disbursed');
  const rejectedLoans = db.loanApplications.filter((l) => l.status === 'Rejected');
  const decidedCount = approvedOrDisbursed.length + rejectedLoans.length;
  const loanApprovalRatePct = decidedCount > 0 ? Math.round((approvedOrDisbursed.length / decidedCount) * 1000) / 10 : 0;

  const npaLoans = db.loanApplications.filter((l) => l.npaFlag);
  const npaExposure = npaLoans.reduce((sum, l) => sum + (l.approvedAmount || l.requestedAmount), 0);

  const disbursedLoanPortfolio = disbursedLoans.reduce((sum, l) => sum + (l.approvedAmount || l.requestedAmount), 0);
  const totalLoansRequested = db.loanApplications.reduce((sum, l) => sum + l.requestedAmount, 0);

  const successfulTxns = db.transactions.filter((t) => t.status === 'Successful');
  const successfulTxnVolume = successfulTxns.reduce((sum, t) => sum + t.amount, 0);
  const flaggedTxns = db.transactions.filter((t) => t.flagged || t.status === 'Under Review');

  const activePolicies = db.insurancePolicies.filter((p) => p.status === 'Active');
  const now = Date.now();
  const in30Days = now + 35 * 86400000;
  const expiringSoon = db.insurancePolicies.filter((p) => {
    if (p.status === 'Pending Renewal') return true;
    const exp = new Date(p.expiryDate).getTime();
    return p.status === 'Active' && exp >= now && exp <= in30Days;
  });

  const totalPremiumCollection = db.insurancePolicies
    .filter((p) => p.status !== 'Cancelled')
    .reduce((sum, p) => sum + p.premiumAmount, 0);

  const pendingClaimsCount = db.insuranceClaims.filter((c) => !['Settled', 'Rejected'].includes(c.status)).length;
  const openComplianceCasesCount = db.complianceCases.filter((c) => ['Open', 'Under Investigation', 'Escalated'].includes(c.status)).length;
  const highRiskCustomersList = db.customers.filter((c) => c.riskCategory === 'High' || c.riskCategory === 'Critical');

  // Monthly customer acquisition (last 6 months sorted)
  const acqMap = new Map<string, number>();
  for (const c of db.customers) {
    const m = c.registrationDate.slice(0, 7);
    acqMap.set(m, (acqMap.get(m) || 0) + 1);
  }
  const monthlyAcquisition = Array.from(acqMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([month, customersAdded]) => ({ month, customersAdded }));

  // Monthly transaction flows (last 6 months)
  const perfMap = new Map<string, { deposits: number; withdrawals: number; txnCount: number }>();
  for (const t of db.transactions) {
    const m = t.transactionDate.slice(0, 7);
    const curr = perfMap.get(m) || { deposits: 0, withdrawals: 0, txnCount: 0 };
    if (t.status === 'Successful') {
      if (t.direction === 'Credit') curr.deposits += t.amount;
      else curr.withdrawals += t.amount;
    }
    curr.txnCount += 1;
    perfMap.set(m, curr);
  }
  const monthlyPerformance = Array.from(perfMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([month, v]) => ({ month, ...v }));

  return {
    generatedAt: new Date().toISOString(),
    environment: 'DEMO',
    totals: {
      customers: db.customers.length,
      activeCustomers: db.customers.filter((c) => c.status === 'Active').length,
      accounts: activeAccounts.length,
      totalDeposits,
      totalLoansRequested,
      disbursedLoanPortfolio,
      approvedOrDisbursedLoans: approvedOrDisbursed.length,
      pendingLoanApplications: pendingLoansList.length,
      rejectedLoans: rejectedLoans.length,
      loanApprovalRatePct,
      npaLoansCount: npaLoans.length,
      npaExposure,
      totalTransactions: db.transactions.length,
      successfulTxnVolume,
      flaggedTransactionsCount: flaggedTxns.length,
      totalPolicies: db.insurancePolicies.length,
      activePolicies: activePolicies.length,
      expiringSoonPoliciesCount: expiringSoon.length,
      totalPremiumCollection,
      pendingClaimsCount,
      openComplianceCasesCount,
      highOrCriticalRiskCustomersCount: highRiskCustomersList.length,
    },
    pendingLoans: pendingLoansList.slice(0, 10).map((l) => ({
      id: l.id,
      customerName: l.customerName,
      loanType: l.loanType,
      requestedAmount: l.requestedAmount,
      status: l.status,
      creditScore: l.creditScore,
      assignedOfficerName: l.assignedOfficerName,
    })),
    highRiskCustomers: highRiskCustomersList
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, 12)
      .map((c) => ({
        id: c.id,
        fullName: c.fullName,
        customerType: c.customerType,
        riskCategory: c.riskCategory,
        riskScore: c.riskScore,
        kycStatus: c.kycStatus,
      })),
    expiringPolicies: expiringSoon.slice(0, 10).map((p) => ({
      policyNumber: p.policyNumber,
      customerName: p.customerName,
      insuranceType: p.insuranceType,
      expiryDate: p.expiryDate,
      premiumAmount: p.premiumAmount,
      status: p.status,
    })),
    unusualTransactions: flaggedTxns.slice(0, 10).map((t) => ({
      id: t.id,
      customerName: t.customerName,
      type: t.type,
      amount: t.amount,
      status: t.status,
      transactionDate: t.transactionDate.slice(0, 10),
      description: t.description,
    })),
    monthlyAcquisition,
    monthlyPerformance,
  };
}

function buildGroundedFallbackAnswer(prompt: string, snap: GroundedSnapshot): string {
  const q = prompt.toLowerCase();
  const disclaimer =
    '\n\n> *Advisory Note (DEMO Mode): Figures are computed strictly from the active FinNova sample dataset. All credit, insurance, and compliance actions require authorized human review.*';

  if (q.includes('loan portfolio') || (q.includes('total') && q.includes('loan'))) {
    return [
      `### Loan Portfolio Summary`,
      `- **Disbursed Loan Portfolio:** ${fmtCurrency(snap.totals.disbursedLoanPortfolio)}`,
      `- **Total Requested Volume (All ${snap.totals.approvedOrDisbursedLoans + snap.totals.pendingLoanApplications + snap.totals.rejectedLoans} Applications):** ${fmtCurrency(snap.totals.totalLoansRequested)}`,
      `- **Approved / Disbursed Loans:** ${snap.totals.approvedOrDisbursedLoans} applications (${snap.totals.loanApprovalRatePct}% approval rate among decided applications)`,
      `- **Pending Applications:** ${snap.totals.pendingLoanApplications} awaiting verification or review`,
      `- **Flagged NPA Exposure:** ${snap.totals.npaLoansCount} loans totaling ${fmtCurrency(snap.totals.npaExposure)}`,
    ].join('\n') + disclaimer;
  }

  if (q.includes('pending') && q.includes('loan')) {
    const rows = snap.pendingLoans
      .map(
        (l) =>
          `- **${l.id}** — ${l.customerName} | ${l.loanType} | ${fmtCurrency(l.requestedAmount)} | Status: *${l.status}* (Credit Score: ${l.creditScore}, Officer: ${l.assignedOfficerName})`
      )
      .join('\n');
    return [
      `### Pending Loan Applications (${snap.totals.pendingLoanApplications} total)`,
      rows || 'No loan applications are currently pending.',
      `\n*Note: Final underwriting approval or rejection remains subject to Loan Officer review.*`,
    ].join('\n') + disclaimer;
  }

  if (q.includes('high-risk') || q.includes('high risk') || q.includes('risk profile')) {
    const rows = snap.highRiskCustomers
      .map(
        (c) =>
          `- **${c.id}** (${c.fullName}) — ${c.customerType} | Risk: **${c.riskCategory}** (Score: ${c.riskScore}/100) | KYC: ${c.kycStatus}`
      )
      .join('\n');
    return [
      `### High & Critical Risk Customers (${snap.totals.highOrCriticalRiskCustomersCount} total in sample dataset)`,
      rows || 'No high-risk customers found.',
      `\n*Open Compliance Cases:* ${snap.totals.openComplianceCasesCount}. Please route any escalated profiles to a Compliance Officer for manual review.`,
    ].join('\n') + disclaimer;
  }

  if (q.includes('financial performance') || q.includes('this month') || q.includes('summary')) {
    const latest = snap.monthlyPerformance[snap.monthlyPerformance.length - 1];
    return [
      `### Financial Performance Overview`,
      `- **Total Deposits Held:** ${fmtCurrency(snap.totals.totalDeposits)} across ${snap.totals.accounts} active accounts`,
      `- **Disbursed Loan Portfolio:** ${fmtCurrency(snap.totals.disbursedLoanPortfolio)} (Approval rate: ${snap.totals.loanApprovalRatePct}%)`,
      `- **Cumulative Settled Transaction Volume:** ${fmtCurrency(snap.totals.successfulTxnVolume)} across ${snap.totals.totalTransactions} transactions`,
      `- **Insurance Premium Book:** ${fmtCurrency(snap.totals.totalPremiumCollection)} (${snap.totals.activePolicies} active policies)`,
      latest
        ? `- **Latest Active Month (${latest.month}):** Inflows ${fmtCurrency(latest.deposits)} vs Outflows ${fmtCurrency(latest.withdrawals)} (${latest.txnCount} transactions)`
        : '- **Latest Month:** No transaction records found for the current month.',
    ].join('\n') + disclaimer;
  }

  if (q.includes('expir') || q.includes('insurance') || q.includes('renewal')) {
    const rows = snap.expiringPolicies
      .map(
        (p) =>
          `- **${p.policyNumber}** — ${p.customerName} | ${p.insuranceType} | Expiry: **${p.expiryDate}** | Premium: ${fmtCurrency(p.premiumAmount)} (${p.status})`
      )
      .join('\n');
    return [
      `### Insurance Policies Expiring Soon / Pending Renewal (${snap.totals.expiringSoonPoliciesCount})`,
      rows || 'No policies are currently flagged for imminent expiry.',
      `\nRecommended action: An Insurance Officer or Relationship Manager may initiate renewal outreach.`,
    ].join('\n') + disclaimer;
  }

  if (q.includes('unusual') || q.includes('transaction pattern') || q.includes('suspicious') || q.includes('aml')) {
    const rows = snap.unusualTransactions
      .map(
        (t) =>
          `- **${t.id}** (${t.transactionDate}) — ${t.customerName} | ${t.type} ${fmtCurrency(t.amount)} | Status: **${t.status}** — *${t.description}*`
      )
      .join('\n');
    return [
      `### Flagged & Unusual Transaction Patterns (${snap.totals.flaggedTransactionsCount} flagged in dataset)`,
      rows || 'No unusual transactions are currently flagged.',
      `\n*Note: These alerts represent simulated threshold triggers and require Compliance Officer investigation.*`,
    ].join('\n') + disclaimer;
  }

  if (q.includes('acquisition') || q.includes('customer growth') || q.includes('trend')) {
    const rows = snap.monthlyAcquisition
      .map((m) => `- **${m.month}:** ${m.customersAdded} new customer registrations`)
      .join('\n');
    return [
      `### Customer Acquisition Trends (${snap.totals.customers} total customers, ${snap.totals.activeCustomers} active)`,
      rows || 'No recent acquisition records available.',
    ].join('\n') + disclaimer;
  }

  // General grounded executive response
  return [
    `### FinNova AI — Portfolio & Operations Snapshot`,
    `Here is what is currently verified in the FinNova dataset:`,
    `- **Customers:** ${snap.totals.customers} total (${snap.totals.activeCustomers} active, ${snap.totals.highOrCriticalRiskCustomersCount} High/Critical risk)`,
    `- **Deposits & Accounts:** ${fmtCurrency(snap.totals.totalDeposits)} across ${snap.totals.accounts} active accounts`,
    `- **Loans:** ${fmtCurrency(snap.totals.disbursedLoanPortfolio)} disbursed portfolio, ${snap.totals.pendingLoanApplications} pending applications`,
    `- **Insurance:** ${snap.totals.activePolicies} active policies (${snap.totals.expiringSoonPoliciesCount} expiring/pending renewal), ${snap.totals.pendingClaimsCount} open claims`,
    `- **Compliance:** ${snap.totals.openComplianceCasesCount} open compliance cases and ${snap.totals.flaggedTransactionsCount} flagged transactions`,
    `\nIf you need a deeper breakdown on a specific customer, loan application, or compliance alert not shown above, please provide the exact ID or ask one of the suggested portfolio questions.`,
  ].join('\n') + disclaimer;
}

export async function askFinNovaAssistant(params: {
  message: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  userRole: string;
  userName: string;
}): Promise<{ reply: string; mode: 'gemini' | 'grounded-local'; model: string }> {
  const db = await getDb();
  const snapshot = buildGroundedSnapshot(db);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const modelName = db.systemConfig.aiModelName || 'gemini-2.5-flash';

  if (!apiKey) {
    return {
      reply: buildGroundedFallbackAnswer(params.message, snapshot),
      mode: 'grounded-local',
      model: 'finnova-grounded-analytics',
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const systemInstruction = `You are FinNova AI, an enterprise BFSI (Banking, Financial Services, and Insurance) analytical assistant operating in a stakeholder DEMO environment.
Current signed-in user: ${params.userName} (Role: ${params.userRole}).

STRICT OPERATING RULES:
1. NEVER invent, estimate, or hallucinate any financial figures, customer names, account numbers, policy IDs, or metrics. Use ONLY the verified JSON data provided in the GROUNDED_DATASET below.
2. If the user asks for information that is not present in GROUNDED_DATASET, clearly state that the requested information is not available in the current authorized dataset.
3. NEVER make autonomous lending, underwriting, investment, insurance settlement, or compliance decisions. Always explicitly note that decisions remain subject to authorized human officer review.
4. Keep responses concise, structured with clear markdown bullet points or short summaries, and executive-ready.

GROUNDED_DATASET:
${JSON.stringify(snapshot)}`;

    const recentHistory = params.history
      .slice(-6)
      .map((h) => `${h.role === 'user' ? 'User' : 'FinNova AI'}: ${h.content}`)
      .join('\n');

    const prompt = recentHistory
      ? `Conversation History:\n${recentHistory}\n\nUser Question: ${params.message}`
      : params.message;

    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.2,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Empty response from Gemini API');
    }

    return {
      reply: text,
      mode: 'gemini',
      model: modelName,
    };
  } catch (err) {
    console.warn('[FinNova AI] Gemini API call failed, using grounded local analyzer:', err);
    return {
      reply: buildGroundedFallbackAnswer(params.message, snapshot),
      mode: 'grounded-local',
      model: 'finnova-grounded-fallback',
    };
  }
}
