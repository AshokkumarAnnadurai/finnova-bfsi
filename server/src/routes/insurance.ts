import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb, persistCollectionItem, pushNotification, recordAuditLog } from '../services/db.js';
import { InsuranceClaim, InsurancePolicy } from '../types.js';

const router = Router();

const CLAIM_STAGES = [
  'Claim Registration',
  'Document Submission',
  'Verification',
  'Assessment',
  'Approval or Rejection',
  'Claim Settlement Simulation',
];

router.get('/', requireAuth, requirePermission('insurance:read'), async (req, res) => {
  const db = await getDb();
  const q = ((req.query.q as string) || '').trim().toLowerCase();
  const insuranceType = (req.query.insuranceType as string) || '';
  const status = (req.query.status as string) || '';

  const policies = db.insurancePolicies.filter((p) => {
    if (insuranceType && p.insuranceType !== insuranceType) return false;
    if (status && p.status !== status) return false;
    if (q) {
      const hay = `${p.id} ${p.policyNumber} ${p.customerName} ${p.planName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const claims = db.insuranceClaims.filter((c) => {
    if (insuranceType && c.insuranceType !== insuranceType) return false;
    if (q) {
      const hay = `${c.id} ${c.claimNumber} ${c.policyNumber} ${c.customerName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const all = db.insurancePolicies;
  const kpis = {
    totalPolicies: all.length,
    activePolicies: all.filter((p) => p.status === 'Active').length,
    expiredPolicies: all.filter((p) => p.status === 'Expired').length,
    pendingRenewals: all.filter((p) => p.status === 'Pending Renewal').length,
    totalPremiumCollection: all.filter((p) => p.status !== 'Cancelled').reduce((s, p) => s + p.premiumAmount, 0),
    pendingClaims: db.insuranceClaims.filter((c) => !['Settled', 'Rejected'].includes(c.status)).length,
  };

  res.json({ policies, claims, kpis });
});

const createPolicySchema = z.object({
  customerId: z.string().min(1),
  insuranceType: z.enum(['Life Insurance', 'Health Insurance', 'Vehicle Insurance', 'Property Insurance', 'Business Insurance']),
  planName: z.string().min(3),
  premiumAmount: z.coerce.number().positive(),
  premiumFrequency: z.enum(['Monthly', 'Quarterly', 'Annual']).default('Annual'),
  coverageAmount: z.coerce.number().positive(),
  startDate: z.string().min(8),
  expiryDate: z.string().min(8),
  nomineeName: z.string().min(2),
});

router.post('/policies', requireAuth, requirePermission('insurance:write'), async (req: AuthenticatedRequest, res) => {
  const parsed = createPolicySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid policy data.', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const customer = db.customers.find((c) => c.id === parsed.data.customerId);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const nextNum = 5001 + db.insurancePolicies.length;
  const policy: InsurancePolicy = {
    id: `POL-${nextNum}`,
    policyNumber: `FNV-POL-${50000 + db.insurancePolicies.length + 1}`,
    customerId: customer.id,
    customerName: customer.fullName,
    insuranceType: parsed.data.insuranceType,
    planName: parsed.data.planName,
    premiumAmount: parsed.data.premiumAmount,
    premiumFrequency: parsed.data.premiumFrequency,
    coverageAmount: parsed.data.coverageAmount,
    startDate: parsed.data.startDate,
    expiryDate: parsed.data.expiryDate,
    status: 'Active',
    assignedOfficerName: req.user?.name || 'Sofia Lindqvist',
    nomineeName: parsed.data.nomineeName,
    renewalHistory: [{ date: parsed.data.startDate, amount: parsed.data.premiumAmount, note: 'Policy issued' }],
  };

  db.insurancePolicies.unshift(policy);
  await persistCollectionItem('insurancePolicies', policy.id, policy);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'POLICY_CREATED',
      module: 'Insurance Management',
      targetId: policy.id,
      details: `Issued ${policy.insuranceType} (${policy.policyNumber}) for ${customer.fullName}.`,
    });
  }

  res.status(201).json({ policy });
});

router.put('/policies/:id', requireAuth, requirePermission('insurance:write'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const idx = db.insurancePolicies.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Policy not found.' });
    return;
  }
  const existing = db.insurancePolicies[idx];
  const updated: InsurancePolicy = {
    ...existing,
    ...(req.body as Partial<InsurancePolicy>),
    id: existing.id,
    policyNumber: existing.policyNumber,
  };
  db.insurancePolicies[idx] = updated;
  await persistCollectionItem('insurancePolicies', updated.id, updated);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'POLICY_UPDATED',
      module: 'Insurance Management',
      targetId: updated.id,
      details: `Updated policy ${updated.policyNumber} (Status: ${updated.status}).`,
    });
  }

  res.json({ policy: updated });
});

router.post('/policies/:id/renew', requireAuth, requirePermission('insurance:write'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const policy = db.insurancePolicies.find((p) => p.id === req.params.id);
  if (!policy) {
    res.status(404).json({ error: 'Policy not found.' });
    return;
  }

  const nextExp = new Date(policy.expiryDate);
  if (nextExp.getTime() < Date.now()) {
    nextExp.setTime(Date.now());
  }
  nextExp.setFullYear(nextExp.getFullYear() + 1);

  policy.expiryDate = nextExp.toISOString().slice(0, 10);
  policy.status = 'Active';
  policy.renewalHistory.unshift({
    date: new Date().toISOString().slice(0, 10),
    amount: policy.premiumAmount,
    note: `Renewed for 1 year by ${req.user?.name || 'Officer'}`,
  });

  await persistCollectionItem('insurancePolicies', policy.id, policy);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'POLICY_RENEWED',
      module: 'Insurance Management',
      targetId: policy.id,
      details: `Renewed policy ${policy.policyNumber} through ${policy.expiryDate}.`,
    });
  }

  res.json({ policy });
});

const createClaimSchema = z.object({
  policyId: z.string().min(1),
  claimAmount: z.coerce.number().positive(),
  incidentDate: z.string().min(8),
  description: z.string().min(5),
});

router.post('/claims', requireAuth, requirePermission('insurance:claims'), async (req: AuthenticatedRequest, res) => {
  const parsed = createClaimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid claim payload.', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const policy = db.insurancePolicies.find((p) => p.id === parsed.data.policyId);
  if (!policy) {
    res.status(404).json({ error: 'Referenced policy not found.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const nextNum = 6001 + db.insuranceClaims.length;
  const claim: InsuranceClaim = {
    id: `CLM-${nextNum}`,
    claimNumber: `FNV-CLM-${8000 + db.insuranceClaims.length + 1}`,
    policyId: policy.id,
    policyNumber: policy.policyNumber,
    customerId: policy.customerId,
    customerName: policy.customerName,
    insuranceType: policy.insuranceType,
    claimAmount: parsed.data.claimAmount,
    approvedAmount: 0,
    incidentDate: parsed.data.incidentDate,
    filedDate: nowIso.slice(0, 10),
    description: parsed.data.description,
    currentStage: 2,
    status: 'Documents Pending',
    documents: [
      { name: 'Claim Intimation Form', status: 'Verified' },
      { name: 'Supporting Incident Evidence', status: 'Pending' },
    ],
    assessorNotes: 'Claim registered; awaiting document verification.',
    timeline: CLAIM_STAGES.map((title, idx) => {
      const stageNum = idx + 1;
      const st = stageNum === 1 ? 'completed' : stageNum === 2 ? 'current' : 'pending';
      return {
        stage: stageNum,
        title,
        status: st,
        timestamp: st !== 'pending' ? nowIso : '',
        actor: req.user?.name || 'Insurance Intake',
        note: `${title} (${st})`,
      };
    }),
  };

  db.insuranceClaims.unshift(claim);
  await persistCollectionItem('insuranceClaims', claim.id, claim);

  await pushNotification({
    title: 'Insurance claim registered',
    message: `Claim ${claim.claimNumber} filed under ${policy.policyNumber} ($${claim.claimAmount.toLocaleString()}).`,
    category: 'Insurance',
    severity: 'info',
    link: '/insurance',
  });

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'CLAIM_REGISTERED',
      module: 'Insurance Management',
      targetId: claim.id,
      details: `Registered claim ${claim.claimNumber} for ${policy.customerName}.`,
    });
  }

  res.status(201).json({ claim });
});

router.post('/claims/:id/action', requireAuth, requirePermission('insurance:claims'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const claim = db.insuranceClaims.find((c) => c.id === req.params.id);
  if (!claim) {
    res.status(404).json({ error: 'Insurance claim not found.' });
    return;
  }

  const { action, notes, approvedAmount } = req.body as {
    action: 'verify_docs' | 'assess' | 'approve' | 'reject' | 'settle';
    notes?: string;
    approvedAmount?: number;
  };
  const nowIso = new Date().toISOString();
  const actorName = req.user?.name || 'Sofia Lindqvist';

  if (action === 'verify_docs') {
    claim.documents = claim.documents.map((d) => ({ ...d, status: 'Verified' }));
    claim.currentStage = 3;
    claim.status = 'Under Verification';
    claim.assessorNotes = notes || 'All claim documents verified.';
  } else if (action === 'assess') {
    claim.currentStage = 4;
    claim.status = 'Assessment';
    claim.assessorNotes = notes || 'Loss assessment completed and ready for approval decision.';
  } else if (action === 'approve') {
    claim.currentStage = 5;
    claim.status = 'Approved';
    claim.approvedAmount = approvedAmount && approvedAmount > 0 ? approvedAmount : claim.claimAmount;
    claim.assessorNotes = notes || 'Claim approved for simulated settlement.';
  } else if (action === 'reject') {
    claim.currentStage = 5;
    claim.status = 'Rejected';
    claim.approvedAmount = 0;
    claim.assessorNotes = notes || 'Claim declined per policy coverage terms.';
  } else if (action === 'settle') {
    if (claim.status !== 'Approved') {
      res.status(400).json({ error: 'Claim must be Approved before settlement simulation.' });
      return;
    }
    claim.currentStage = 6;
    claim.status = 'Settled';
    claim.assessorNotes = notes || 'Simulated claim settlement payout processed.';
  } else {
    res.status(400).json({ error: 'Unsupported claim action.' });
    return;
  }

  claim.timeline = CLAIM_STAGES.map((title, idx) => {
    const stageNum = idx + 1;
    let st: 'completed' | 'current' | 'pending' | 'rejected' = 'pending';
    if (claim.status === 'Rejected' && stageNum === 5) st = 'rejected';
    else if (claim.status === 'Settled' || stageNum < claim.currentStage) st = 'completed';
    else if (stageNum === claim.currentStage) st = 'current';
    return {
      stage: stageNum,
      title,
      status: st,
      timestamp: st !== 'pending' ? nowIso : '',
      actor: actorName,
      note: st === 'current' || st === 'rejected' ? claim.assessorNotes : `${title} (${st})`,
    };
  });

  await persistCollectionItem('insuranceClaims', claim.id, claim);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: `CLAIM_${action.toUpperCase()}`,
      module: 'Insurance Management',
      targetId: claim.id,
      details: `${actorName} updated claim ${claim.claimNumber} to ${claim.status}.`,
    });
  }

  res.json({ claim });
});

export default router;
