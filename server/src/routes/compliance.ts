import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb, persistCollectionItem, recordAuditLog } from '../services/db.js';
import { ComplianceCase } from '../types.js';

const router = Router();

router.get('/', requireAuth, requirePermission('compliance:read'), async (req, res) => {
  const db = await getDb();
  const riskCategory = (req.query.riskCategory as string) || '';
  const status = (req.query.status as string) || '';
  const q = ((req.query.q as string) || '').trim().toLowerCase();

  const cases = db.complianceCases.filter((c) => {
    if (riskCategory && c.riskCategory !== riskCategory) return false;
    if (status && c.status !== status) return false;
    if (q) {
      const hay = `${c.id} ${c.title} ${c.customerName} ${c.alertType}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const kpis = {
    totalFlaggedTransactions: db.transactions.filter((t) => t.flagged || t.status === 'Under Review').length,
    pendingKycVerifications: db.customers.filter((c) => c.kycStatus === 'Pending' || c.kycStatus === 'Under Review').length,
    highRiskCustomers: db.customers.filter((c) => c.riskCategory === 'High' || c.riskCategory === 'Critical').length,
    openComplianceCases: db.complianceCases.filter((c) => ['Open', 'Under Investigation', 'Escalated'].includes(c.status)).length,
    resolvedComplianceCases: db.complianceCases.filter((c) => c.status === 'Resolved' || c.status === 'Dismissed').length,
  };

  const pendingKycCustomers = db.customers.filter((c) => c.kycStatus !== 'Verified');
  const flaggedTransactions = db.transactions.filter((t) => t.flagged || t.status === 'Under Review');
  const auditLogs = db.auditLogs.slice(0, 40);

  res.json({ cases, kpis, pendingKycCustomers, flaggedTransactions, auditLogs });
});

const createCaseSchema = z.object({
  title: z.string().min(4),
  alertType: z.enum([
    'AML Structuring',
    'High-Value Velocity',
    'KYC Discrepancy',
    'Dormant Account Reactivation',
    'Cross-Border Anomaly',
    'Identity Mismatch',
  ]),
  customerId: z.string().min(1),
  riskCategory: z.enum(['Low', 'Medium', 'High', 'Critical']),
  description: z.string().min(5),
});

router.post('/cases', requireAuth, requirePermission('compliance:write'), async (req: AuthenticatedRequest, res) => {
  const parsed = createCaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid compliance case inputs.', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const customer = db.customers.find((c) => c.id === parsed.data.customerId);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const score =
    parsed.data.riskCategory === 'Critical' ? 92 :
    parsed.data.riskCategory === 'High' ? 76 :
    parsed.data.riskCategory === 'Medium' ? 52 : 24;

  const newCase: ComplianceCase = {
    id: `CMP-${8001 + db.complianceCases.length}`,
    title: parsed.data.title,
    alertType: parsed.data.alertType,
    customerId: customer.id,
    customerName: customer.fullName,
    riskCategory: parsed.data.riskCategory,
    riskScore: score,
    status: 'Open',
    assignedTo: req.user?.name || 'Arjun Kapoor',
    createdAt: nowIso,
    updatedAt: nowIso,
    description: parsed.data.description,
    resolutionNotes: '',
    auditTrail: [
      { timestamp: nowIso, actor: req.user?.name || 'Compliance Officer', action: 'Compliance case manually opened' },
    ],
  };

  db.complianceCases.unshift(newCase);
  await persistCollectionItem('complianceCases', newCase.id, newCase);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'COMPLIANCE_CASE_CREATED',
      module: 'Risk & Compliance',
      targetId: newCase.id,
      details: `Opened ${newCase.riskCategory} compliance case for ${customer.fullName}.`,
    });
  }

  res.status(201).json({ caseItem: newCase });
});

router.patch('/cases/:id', requireAuth, requirePermission('compliance:write'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const item = db.complianceCases.find((c) => c.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Compliance case not found.' });
    return;
  }

  const { status, riskCategory, resolutionNotes } = req.body as {
    status?: ComplianceCase['status'];
    riskCategory?: ComplianceCase['riskCategory'];
    resolutionNotes?: string;
  };
  const nowIso = new Date().toISOString();
  if (status) item.status = status;
  if (riskCategory) item.riskCategory = riskCategory;
  if (resolutionNotes !== undefined) item.resolutionNotes = resolutionNotes;
  item.updatedAt = nowIso;
  item.auditTrail.push({
    timestamp: nowIso,
    actor: req.user?.name || 'Compliance Officer',
    action: `Updated status=${item.status}, risk=${item.riskCategory}`,
  });

  await persistCollectionItem('complianceCases', item.id, item);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'COMPLIANCE_CASE_UPDATED',
      module: 'Risk & Compliance',
      targetId: item.id,
      details: `Updated case ${item.id} to ${item.status} (${item.riskCategory}).`,
    });
  }

  res.json({ caseItem: item });
});

router.patch('/kyc/:customerId', requireAuth, requirePermission('compliance:write'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const customer = db.customers.find((c) => c.id === req.params.customerId);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const { kycStatus, riskCategory } = req.body as {
    kycStatus: 'Verified' | 'Pending' | 'Rejected' | 'Under Review';
    riskCategory?: 'Low' | 'Medium' | 'High' | 'Critical';
  };
  customer.kycStatus = kycStatus;
  if (riskCategory) {
    customer.riskCategory = riskCategory;
    customer.riskScore =
      riskCategory === 'Low' ? 22 : riskCategory === 'Medium' ? 49 : riskCategory === 'High' ? 75 : 91;
  }
  customer.kycDocuments = customer.kycDocuments.map((d) => ({
    ...d,
    status: kycStatus === 'Verified' ? 'Verified' : kycStatus === 'Rejected' ? 'Rejected' : 'Pending',
    verifiedBy: req.user?.name,
  }));
  customer.activityTimeline.unshift({
    id: `ACT-${Date.now()}`,
    action: `KYC ${kycStatus}`,
    description: `Compliance KYC review updated to ${kycStatus}.`,
    timestamp: new Date().toISOString(),
    actor: req.user?.name || 'Compliance Officer',
  });

  await persistCollectionItem('customers', customer.id, customer);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'KYC_DECISION_RECORDED',
      module: 'Risk & Compliance',
      targetId: customer.id,
      details: `Set KYC=${kycStatus} for ${customer.fullName}.`,
    });
  }

  res.json({ customer });
});

export default router;
