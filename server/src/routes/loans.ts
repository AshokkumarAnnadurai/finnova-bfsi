import { Router } from 'express';
import { z } from 'zod';
import { calculateMonthlyEmi, generateRepaymentSchedule } from '../data/seed.js';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb, persistCollectionItem, pushNotification, recordAuditLog } from '../services/db.js';
import { LoanApplication, Transaction } from '../types.js';

const router = Router();

const LOAN_WORKFLOW_STEPS = [
  'Customer Information',
  'Loan Details',
  'Income & Employment',
  'Document Upload',
  'Eligibility Assessment',
  'Loan Officer Review',
  'Approval or Rejection',
  'Loan Disbursement Simulation',
];

router.get('/', requireAuth, requirePermission('loans:read'), async (req, res) => {
  const db = await getDb();
  const q = ((req.query.q as string) || '').trim().toLowerCase();
  const status = (req.query.status as string) || '';
  const loanType = (req.query.loanType as string) || '';

  const filtered = db.loanApplications.filter((l) => {
    if (status && l.status !== status) return false;
    if (loanType && l.loanType !== loanType) return false;
    if (q) {
      const hay = `${l.id} ${l.customerName} ${l.loanType} ${l.assignedOfficerName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const all = db.loanApplications;
  const approvedOrDisbursed = all.filter((l) => l.status === 'Approved' || l.status === 'Disbursed');
  const disbursed = all.filter((l) => l.status === 'Disbursed');
  const pending = all.filter((l) => ['Submitted', 'Document Verification', 'Under Review'].includes(l.status));
  const rejected = all.filter((l) => l.status === 'Rejected');

  const kpis = {
    totalLoanPortfolio: approvedOrDisbursed.reduce((s, l) => s + (l.approvedAmount || l.requestedAmount), 0),
    pendingApplications: pending.length,
    approvedLoans: approvedOrDisbursed.length,
    rejectedLoans: rejected.length,
    disbursedAmount: disbursed.reduce((s, l) => s + (l.approvedAmount || l.requestedAmount), 0),
    averageInterestRate:
      all.length > 0 ? Math.round((all.reduce((s, l) => s + l.interestRate, 0) / all.length) * 100) / 100 : 0,
  };

  res.json({ loans: filtered, kpis });
});

router.get('/:id', requireAuth, requirePermission('loans:read'), async (req, res) => {
  const db = await getDb();
  const loan = db.loanApplications.find((l) => l.id === req.params.id);
  if (!loan) {
    res.status(404).json({ error: 'Loan application not found.' });
    return;
  }
  const repayments = db.loanRepayments.filter((r) => r.loanId === loan.id);
  const customer = db.customers.find((c) => c.id === loan.customerId);
  res.json({ loan, repayments, customer });
});

const createLoanSchema = z.object({
  customerId: z.string().min(1),
  loanType: z.enum(['Personal Loan', 'Home Loan', 'Vehicle Loan', 'Business Loan', 'Education Loan']),
  requestedAmount: z.coerce.number().positive(),
  interestRate: z.coerce.number().positive(),
  tenureMonths: z.coerce.number().int().min(6).max(360),
  employmentType: z.string().min(2),
  employerName: z.string().min(2),
  monthlyIncome: z.coerce.number().positive(),
  existingEmis: z.coerce.number().min(0).default(0),
  creditScore: z.coerce.number().int().min(300).max(900).default(720),
  purpose: z.string().min(3),
  documentsSubmitted: z.array(z.string()).default(['Identity & KYC Pack', 'Income / Tax Statements (6M)']),
});

router.post('/', requireAuth, requirePermission('loans:apply'), async (req: AuthenticatedRequest, res) => {
  const parsed = createLoanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid loan application payload.', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const customer = db.customers.find((c) => c.id === parsed.data.customerId);
  if (!customer) {
    res.status(404).json({ error: 'Selected customer not found.' });
    return;
  }

  const monthlyEmi = calculateMonthlyEmi(parsed.data.requestedAmount, parsed.data.interestRate, parsed.data.tenureMonths);
  const totalObligations = parsed.data.existingEmis + monthlyEmi;
  const dti = parsed.data.monthlyIncome > 0 ? totalObligations / parsed.data.monthlyIncome : 1;
  const eligibilityScore = Math.min(
    99,
    Math.max(20, Math.round((parsed.data.creditScore - 480) / 3.2 - dti * 20))
  );
  const eligibilityStatus: LoanApplication['eligibilityStatus'] =
    eligibilityScore >= 65 && dti <= 0.55 ? 'Eligible' : eligibilityScore >= 45 ? 'Conditional' : 'Ineligible';

  const nowIso = new Date().toISOString();
  const id = `LN-${4001 + db.loanApplications.length}`;

  const loan: LoanApplication = {
    id,
    customerId: customer.id,
    customerName: customer.fullName,
    loanType: parsed.data.loanType,
    requestedAmount: parsed.data.requestedAmount,
    approvedAmount: 0,
    interestRate: parsed.data.interestRate,
    tenureMonths: parsed.data.tenureMonths,
    monthlyEmi,
    applicationDate: nowIso.slice(0, 10),
    assignedOfficerId: 'USR-04',
    assignedOfficerName: 'David Thorne',
    status: 'Document Verification',
    currentStep: 5,
    employmentType: parsed.data.employmentType,
    employerName: parsed.data.employerName,
    monthlyIncome: parsed.data.monthlyIncome,
    existingEmis: parsed.data.existingEmis,
    creditScore: parsed.data.creditScore,
    purpose: parsed.data.purpose,
    eligibilityScore,
    eligibilityStatus,
    documents: parsed.data.documentsSubmitted.map((d) => ({
      name: d,
      status: 'Pending',
      uploadedAt: nowIso.slice(0, 10),
    })),
    reviewNotes: 'Application submitted via FinNova Loan Origination wizard.',
    npaFlag: false,
    timeline: LOAN_WORKFLOW_STEPS.map((title, idx) => {
      const stepNum = idx + 1;
      const st = stepNum < 5 ? 'completed' : stepNum === 5 ? 'current' : 'pending';
      return {
        step: stepNum,
        title,
        status: st,
        timestamp: st === 'completed' || st === 'current' ? nowIso : '',
        actor: req.user?.name || 'Loan Intake',
        note: st === 'completed' ? `${title} captured` : st === 'current' ? 'Automated eligibility calculated' : 'Awaiting next stage',
      };
    }),
  };

  db.loanApplications.unshift(loan);
  await persistCollectionItem('loanApplications', loan.id, loan);

  await pushNotification({
    title: 'New loan application received',
    message: `${loan.id} for ${customer.fullName} ($${loan.requestedAmount.toLocaleString()} ${loan.loanType}) awaits officer review.`,
    category: 'Loan',
    severity: 'info',
    link: `/loans`,
  });

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'LOAN_APPLICATION_CREATED',
      module: 'Loan Management',
      targetId: loan.id,
      details: `Submitted ${loan.loanType} application for ${customer.fullName} ($${loan.requestedAmount.toLocaleString()}).`,
    });
  }

  res.status(201).json({ loan });
});

router.post('/:id/action', requireAuth, requirePermission('loans:review'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const loan = db.loanApplications.find((l) => l.id === req.params.id);
  if (!loan) {
    res.status(404).json({ error: 'Loan application not found.' });
    return;
  }

  const { action, notes, approvedAmount } = req.body as {
    action: 'verify_documents' | 'start_review' | 'approve' | 'reject' | 'disburse';
    notes?: string;
    approvedAmount?: number;
  };
  const nowIso = new Date().toISOString();
  const actorName = req.user?.name || 'Loan Officer';

  if (action === 'verify_documents') {
    loan.documents = loan.documents.map((d) => ({ ...d, status: 'Verified' }));
    loan.status = 'Under Review';
    loan.currentStep = 6;
    loan.reviewNotes = notes || 'Documents verified by officer.';
  } else if (action === 'start_review') {
    loan.status = 'Under Review';
    loan.currentStep = 6;
    loan.reviewNotes = notes || 'Underwriting review in progress.';
  } else if (action === 'approve') {
    const perms = req.permissions || [];
    if (!perms.includes('*') && !perms.includes('loans:approve')) {
      res.status(403).json({ error: 'Only authorized Loan Officers or Admins can approve loans.' });
      return;
    }
    loan.status = 'Approved';
    loan.currentStep = 7;
    loan.approvedAmount = approvedAmount && approvedAmount > 0 ? approvedAmount : loan.requestedAmount;
    loan.monthlyEmi = calculateMonthlyEmi(loan.approvedAmount, loan.interestRate, loan.tenureMonths);
    loan.reviewNotes = notes || 'Approved subject to standard disbursement covenants.';
  } else if (action === 'reject') {
    const perms = req.permissions || [];
    if (!perms.includes('*') && !perms.includes('loans:approve')) {
      res.status(403).json({ error: 'Only authorized Loan Officers or Admins can reject loans.' });
      return;
    }
    loan.status = 'Rejected';
    loan.currentStep = 7;
    loan.approvedAmount = 0;
    loan.reviewNotes = notes || 'Application declined during underwriting review.';
  } else if (action === 'disburse') {
    if (loan.status !== 'Approved') {
      res.status(400).json({ error: 'Loan must be Approved before simulated disbursement.' });
      return;
    }
    loan.status = 'Disbursed';
    loan.currentStep = 8;
    loan.disbursedAt = nowIso.slice(0, 10);
    loan.reviewNotes = notes || 'Loan disbursement simulated to customer primary account.';

    // Credit primary customer account in simulation
    const primaryAcc = db.accounts.find((a) => a.customerId === loan.customerId && a.status === 'Active');
    if (primaryAcc) {
      primaryAcc.balance += loan.approvedAmount;
      await persistCollectionItem('accounts', primaryAcc.id, primaryAcc);

      const txn: Transaction = {
        id: `TXN-${3001 + db.transactions.length}`,
        transactionDate: nowIso,
        customerId: loan.customerId,
        customerName: loan.customerName,
        accountId: primaryAcc.id,
        accountNumber: primaryAcc.accountNumber,
        type: 'Deposit',
        direction: 'Credit',
        amount: loan.approvedAmount,
        paymentMethod: 'Loan Disbursement (Simulated)',
        status: 'Successful',
        referenceNumber: `DISB-${loan.id}`,
        description: `Simulated disbursement for ${loan.loanType} (${loan.id})`,
        branch: primaryAcc.branch,
        flagged: false,
        timeline: [
          { stage: 'Disbursement Approved', timestamp: nowIso, status: 'completed', note: `Authorized by ${actorName}` },
          { stage: 'Credited (Simulated)', timestamp: nowIso, status: 'completed', note: `Account ${primaryAcc.accountNumber} credited` },
        ],
      };
      db.transactions.unshift(txn);
      await persistCollectionItem('transactions', txn.id, txn);
    }

    // Generate repayment schedule
    const existingReps = db.loanRepayments.filter((r) => r.loanId === loan.id);
    if (existingReps.length === 0) {
      const schedule = generateRepaymentSchedule(loan);
      db.loanRepayments.push(...schedule);
      for (const rep of schedule) {
        await persistCollectionItem('loanRepayments', rep.id, rep);
      }
    }
  } else {
    res.status(400).json({ error: 'Unsupported loan workflow action.' });
    return;
  }

  // Rebuild timeline cleanly
  loan.timeline = LOAN_WORKFLOW_STEPS.map((title, idx) => {
    const stepNum = idx + 1;
    let st: 'completed' | 'current' | 'pending' | 'rejected' = 'pending';
    if (loan.status === 'Rejected' && stepNum === 7) st = 'rejected';
    else if (loan.status === 'Disbursed' || stepNum < loan.currentStep) st = 'completed';
    else if (stepNum === loan.currentStep) st = 'current';
    return {
      step: stepNum,
      title,
      status: st,
      timestamp: st !== 'pending' ? nowIso : '',
      actor: actorName,
      note: st === 'current' || st === 'rejected' ? loan.reviewNotes : st === 'completed' ? `${title} completed` : 'Pending',
    };
  });

  await persistCollectionItem('loanApplications', loan.id, loan);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: `LOAN_${action.toUpperCase()}`,
      module: 'Loan Management',
      targetId: loan.id,
      details: `${actorName} performed ${action} on ${loan.id} (${loan.customerName}).`,
    });
  }

  const repayments = db.loanRepayments.filter((r) => r.loanId === loan.id);
  res.json({ loan, repayments });
});

export default router;
