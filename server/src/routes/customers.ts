import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb, persistCollectionItem, pushNotification, recordAuditLog } from '../services/db.js';
import { Customer } from '../types.js';

const router = Router();

const customerCreateSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(6),
  customerType: z.enum(['Retail', 'HNI', 'SME', 'Corporate']),
  kycStatus: z.enum(['Verified', 'Pending', 'Rejected', 'Under Review']).default('Pending'),
  riskCategory: z.enum(['Low', 'Medium', 'High', 'Critical']).default('Low'),
  dateOfBirth: z.string().default('1990-01-01'),
  taxId: z.string().default('TAX-NEW-0000'),
  occupation: z.string().default('Professional'),
  annualIncome: z.coerce.number().min(0).default(85000),
  address: z.object({
    street: z.string().min(2),
    city: z.string().min(2),
    state: z.string().min(2),
    postalCode: z.string().min(3),
    country: z.string().default('United States'),
  }),
  relationshipManagerName: z.string().optional(),
});

router.get('/', requireAuth, requirePermission('customers:read'), async (req, res) => {
  const db = await getDb();
  const q = ((req.query.q as string) || '').trim().toLowerCase();
  const customerType = (req.query.customerType as string) || '';
  const kycStatus = (req.query.kycStatus as string) || '';
  const riskCategory = (req.query.riskCategory as string) || '';
  const status = (req.query.status as string) || '';

  const filtered = db.customers.filter((c) => {
    if (customerType && c.customerType !== customerType) return false;
    if (kycStatus && c.kycStatus !== kycStatus) return false;
    if (riskCategory && c.riskCategory !== riskCategory) return false;
    if (status && c.status !== status) return false;
    if (q) {
      const hay = `${c.id} ${c.fullName} ${c.email} ${c.phone} ${c.primaryAccountNumber}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  res.json({ customers: filtered, total: filtered.length });
});

router.get('/:id', requireAuth, requirePermission('customers:read'), async (req, res) => {
  const db = await getDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const accounts = db.accounts.filter((a) => a.customerId === customer.id);
  const transactions = db.transactions.filter((t) => t.customerId === customer.id).slice(0, 50);
  const loanApplications = db.loanApplications.filter((l) => l.customerId === customer.id);
  const insurancePolicies = db.insurancePolicies.filter((p) => p.customerId === customer.id);
  const insuranceClaims = db.insuranceClaims.filter((c) => c.customerId === customer.id);
  const complianceCases = db.complianceCases.filter((c) => c.customerId === customer.id);

  res.json({
    customer,
    accounts,
    transactions,
    loanApplications,
    insurancePolicies,
    insuranceClaims,
    complianceCases,
  });
});

router.post('/', requireAuth, requirePermission('customers:write'), async (req: AuthenticatedRequest, res) => {
  const parsed = customerCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid customer data.', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const nextNum = 1001 + db.customers.length;
  const id = `CUST-${nextNum}`;
  const acctNum = `FNV-${nextNum}-${Math.floor(1000 + Math.random() * 9000)}`;
  const today = new Date().toISOString().slice(0, 10);
  const riskScore =
    parsed.data.riskCategory === 'Low' ? 20 :
    parsed.data.riskCategory === 'Medium' ? 48 :
    parsed.data.riskCategory === 'High' ? 74 : 92;

  const newCustomer: Customer = {
    id,
    fullName: parsed.data.fullName,
    email: parsed.data.email,
    phone: parsed.data.phone,
    customerType: parsed.data.customerType,
    primaryAccountNumber: acctNum,
    kycStatus: parsed.data.kycStatus,
    riskCategory: parsed.data.riskCategory,
    riskScore,
    registrationDate: today,
    status: 'Active',
    dateOfBirth: parsed.data.dateOfBirth,
    taxId: parsed.data.taxId,
    occupation: parsed.data.occupation,
    annualIncome: parsed.data.annualIncome,
    address: parsed.data.address,
    relationshipManagerId: req.user?.id || 'USR-03',
    relationshipManagerName: parsed.data.relationshipManagerName || req.user?.name || 'Priya Nair',
    kycDocuments: [
      {
        id: `DOC-${nextNum}-1`,
        type: 'Government Photo ID',
        documentNumber: `ID-${Math.floor(100000 + Math.random() * 899999)}`,
        status: parsed.data.kycStatus === 'Verified' ? 'Verified' : 'Pending',
        uploadedAt: today,
      },
    ],
    activityTimeline: [
      {
        id: `ACT-${Date.now()}`,
        action: 'Customer Registered',
        description: `Onboarded as ${parsed.data.customerType} customer.`,
        timestamp: new Date().toISOString(),
        actor: req.user?.name || 'System',
      },
    ],
  };

  db.customers.unshift(newCustomer);
  await persistCollectionItem('customers', newCustomer.id, newCustomer);

  // Also create primary account automatically so Customer 360 has a working account
  const newAccount = {
    id: `ACC-${2001 + db.accounts.length}`,
    accountNumber: acctNum,
    customerId: newCustomer.id,
    customerName: newCustomer.fullName,
    accountType: (parsed.data.customerType === 'SME' || parsed.data.customerType === 'Corporate'
      ? 'Current Account'
      : 'Savings Account') as 'Savings Account' | 'Current Account',
    balance: 0,
    currency: 'USD',
    branch: req.user?.branch || 'HQ - Manhattan Central',
    status: 'Active' as const,
    openingDate: today,
    interestRate: parsed.data.customerType === 'Retail' ? 3.5 : 0.5,
    routingCode: 'FNV-NYC-01',
    nomineeName: 'Pending Nominee',
  };
  db.accounts.unshift(newAccount);
  await persistCollectionItem('accounts', newAccount.id, newAccount);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'CUSTOMER_CREATED',
      module: 'Customer 360',
      targetId: newCustomer.id,
      details: `Created customer ${newCustomer.fullName} (${newCustomer.customerType}).`,
    });
  }

  await pushNotification({
    title: 'New customer registered',
    message: `${newCustomer.fullName} (${newCustomer.id}) registered with KYC status ${newCustomer.kycStatus}.`,
    category: 'Customer',
    severity: 'success',
    link: `/customers/${newCustomer.id}`,
  });

  res.status(201).json({ customer: newCustomer, primaryAccount: newAccount });
});

router.put('/:id', requireAuth, requirePermission('customers:write'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const existing = db.customers[idx];
  const body = req.body as Partial<Customer>;
  const updated: Customer = {
    ...existing,
    ...body,
    id: existing.id,
    address: body.address ? { ...existing.address, ...body.address } : existing.address,
    activityTimeline: [
      {
        id: `ACT-${Date.now()}`,
        action: 'Profile Updated',
        description: `Customer record updated by ${req.user?.name || 'Officer'}.`,
        timestamp: new Date().toISOString(),
        actor: req.user?.name || 'Officer',
      },
      ...existing.activityTimeline,
    ],
  };

  db.customers[idx] = updated;
  await persistCollectionItem('customers', updated.id, updated);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'CUSTOMER_UPDATED',
      module: 'Customer 360',
      targetId: updated.id,
      details: `Updated customer ${updated.fullName} (KYC: ${updated.kycStatus}, Status: ${updated.status}).`,
    });
  }

  res.json({ customer: updated });
});

router.patch('/:id/status', requireAuth, requirePermission('customers:write'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const nextStatus = req.body.status === 'Inactive' ? 'Inactive' : 'Active';
  customer.status = nextStatus;
  customer.activityTimeline.unshift({
    id: `ACT-${Date.now()}`,
    action: `Customer ${nextStatus === 'Active' ? 'Activated' : 'Deactivated'}`,
    description: `Account status changed to ${nextStatus}.`,
    timestamp: new Date().toISOString(),
    actor: req.user?.name || 'Officer',
  });

  await persistCollectionItem('customers', customer.id, customer);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'CUSTOMER_STATUS_CHANGED',
      module: 'Customer 360',
      targetId: customer.id,
      details: `Changed ${customer.fullName} status to ${nextStatus}.`,
    });
  }

  res.json({ customer });
});

export default router;
