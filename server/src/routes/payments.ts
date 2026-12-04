import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb, persistCollectionItem, pushNotification, recordAuditLog } from '../services/db.js';
import { PaymentRecord } from '../types.js';

const router = Router();

router.get('/', requireAuth, requirePermission('payments:read'), async (req, res) => {
  const db = await getDb();
  const category = (req.query.category as string) || '';
  const status = (req.query.status as string) || '';
  const method = (req.query.method as string) || '';
  const q = ((req.query.q as string) || '').trim().toLowerCase();

  const payments = db.payments.filter((p) => {
    if (category && p.category !== category) return false;
    if (status && p.status !== status) return false;
    if (method && p.method !== method) return false;
    if (q) {
      const hay = `${p.id} ${p.customerName} ${p.beneficiaryName} ${p.referenceNumber}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const all = db.payments;
  const kpis = {
    totalProcessedVolume: all.filter((p) => p.status === 'Completed').reduce((s, p) => s + p.amount, 0),
    completedCount: all.filter((p) => p.status === 'Completed').length,
    scheduledCount: all.filter((p) => p.status === 'Scheduled').length,
    recurringCount: all.filter((p) => p.category === 'Recurring').length,
    failedCount: all.filter((p) => p.status === 'Failed').length,
    pendingRequests: all.filter((p) => p.status === 'Pending').length,
  };

  res.json({ payments, kpis });
});

const createPaymentSchema = z.object({
  customerId: z.string().min(1),
  fromAccountNumber: z.string().min(3),
  beneficiaryName: z.string().min(2),
  beneficiaryAccount: z.string().min(3),
  amount: z.coerce.number().positive(),
  method: z.enum(['UPI', 'NEFT', 'RTGS', 'IMPS', 'Debit Card', 'Credit Card']),
  category: z.enum(['One-Time', 'Request', 'Scheduled', 'Recurring']),
  frequency: z.enum(['Once', 'Weekly', 'Monthly', 'Quarterly']).default('Once'),
  scheduledDate: z.string().min(8),
});

router.post('/', requireAuth, requirePermission('payments:write'), async (req: AuthenticatedRequest, res) => {
  const parsed = createPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment instruction.', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const customer = db.customers.find((c) => c.id === parsed.data.customerId);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const status: PaymentRecord['status'] =
    parsed.data.category === 'Scheduled'
      ? 'Scheduled'
      : parsed.data.category === 'Request'
      ? 'Pending'
      : 'Completed';

  const payment: PaymentRecord = {
    id: `PAY-${7001 + db.payments.length}`,
    customerId: customer.id,
    customerName: customer.fullName,
    fromAccountNumber: parsed.data.fromAccountNumber,
    beneficiaryName: parsed.data.beneficiaryName,
    beneficiaryAccount: parsed.data.beneficiaryAccount,
    amount: parsed.data.amount,
    method: parsed.data.method,
    category: parsed.data.category,
    frequency: parsed.data.frequency,
    scheduledDate: parsed.data.scheduledDate,
    executedAt: status === 'Completed' ? new Date().toISOString() : undefined,
    status,
    referenceNumber: `PAYREF-${Date.now().toString().slice(-6)}`,
  };

  db.payments.unshift(payment);
  await persistCollectionItem('payments', payment.id, payment);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'PAYMENT_SIMULATED',
      module: 'Payments',
      targetId: payment.id,
      details: `${payment.category} ${payment.method} payment of $${payment.amount.toLocaleString()} to ${payment.beneficiaryName}.`,
    });
  }

  res.status(201).json({ payment });
});

router.post('/:id/retry', requireAuth, requirePermission('payments:write'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const payment = db.payments.find((p) => p.id === req.params.id);
  if (!payment) {
    res.status(404).json({ error: 'Payment not found.' });
    return;
  }

  payment.status = 'Completed';
  payment.failureReason = undefined;
  payment.executedAt = new Date().toISOString();
  await persistCollectionItem('payments', payment.id, payment);

  await pushNotification({
    title: 'Payment retry succeeded (Simulated)',
    message: `Payment ${payment.id} ($${payment.amount.toLocaleString()} via ${payment.method}) completed on retry.`,
    category: 'Payment',
    severity: 'success',
    link: '/payments',
  });

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'PAYMENT_RETRY_COMPLETED',
      module: 'Payments',
      targetId: payment.id,
      details: `Retried failed payment ${payment.id} successfully (Simulated).`,
    });
  }

  res.json({ payment });
});

export default router;
