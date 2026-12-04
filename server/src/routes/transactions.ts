import { Router } from 'express';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb, persistCollectionItem, recordAuditLog } from '../services/db.js';

const router = Router();

router.get('/', requireAuth, requirePermission('transactions:read'), async (req, res) => {
  const db = await getDb();
  const q = ((req.query.q as string) || '').trim().toLowerCase();
  const status = (req.query.status as string) || '';
  const type = (req.query.type as string) || '';
  const dateFrom = (req.query.dateFrom as string) || '';
  const dateTo = (req.query.dateTo as string) || '';
  const minAmount = req.query.minAmount ? Number(req.query.minAmount) : undefined;
  const maxAmount = req.query.maxAmount ? Number(req.query.maxAmount) : undefined;

  const filtered = db.transactions.filter((t) => {
    if (status && t.status !== status) return false;
    if (type && t.type !== type) return false;
    const d = t.transactionDate.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    if (minAmount !== undefined && !Number.isNaN(minAmount) && t.amount < minAmount) return false;
    if (maxAmount !== undefined && !Number.isNaN(maxAmount) && t.amount > maxAmount) return false;
    if (q) {
      const hay = `${t.id} ${t.customerName} ${t.referenceNumber} ${t.accountNumber} ${t.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  res.json({ transactions: filtered, total: filtered.length });
});

router.get('/export/csv', requireAuth, requirePermission('transactions:read'), async (_req, res) => {
  const db = await getDb();
  const headers = ['Transaction ID', 'Date', 'Customer', 'Account', 'Type', 'Direction', 'Amount', 'Method', 'Status', 'Reference'];
  const rows = db.transactions.map((t) => [
    t.id,
    t.transactionDate,
    `"${t.customerName.replace(/"/g, '""')}"`,
    t.accountNumber,
    t.type,
    t.direction,
    t.amount,
    t.paymentMethod,
    t.status,
    t.referenceNumber,
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="finnova-transactions-demo.csv"');
  res.send(csv);
});

router.patch('/:id/status', requireAuth, requirePermission('compliance:write'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const txn = db.transactions.find((t) => t.id === req.params.id);
  if (!txn) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }

  const nextStatus = req.body.status as 'Successful' | 'Pending' | 'Failed' | 'Under Review';
  if (!['Successful', 'Pending', 'Failed', 'Under Review'].includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid transaction status.' });
    return;
  }

  txn.status = nextStatus;
  txn.flagged = nextStatus === 'Under Review';
  txn.timeline.push({
    stage: `Officer Review: ${nextStatus}`,
    timestamp: new Date().toISOString(),
    status: nextStatus === 'Successful' ? 'completed' : nextStatus === 'Failed' ? 'failed' : 'review',
    note: `Status updated by ${req.user?.name || 'Officer'}`,
  });

  await persistCollectionItem('transactions', txn.id, txn);
  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'TRANSACTION_STATUS_UPDATED',
      module: 'Transactions',
      targetId: txn.id,
      details: `Updated ${txn.id} status to ${nextStatus}.`,
    });
  }

  res.json({ transaction: txn });
});

export default router;
