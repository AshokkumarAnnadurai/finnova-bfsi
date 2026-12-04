import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth.js';
import { getDb, persistCollectionItem, pushNotification, recordAuditLog } from '../services/db.js';
import { BankAccount, Transaction } from '../types.js';

const router = Router();

router.get('/', requireAuth, requirePermission('accounts:read'), async (req, res) => {
  const db = await getDb();
  const q = ((req.query.q as string) || '').trim().toLowerCase();
  const accountType = (req.query.accountType as string) || '';
  const status = (req.query.status as string) || '';

  const accounts = db.accounts.filter((a) => {
    if (accountType && a.accountType !== accountType) return false;
    if (status && a.status !== status) return false;
    if (q) {
      const hay = `${a.id} ${a.accountNumber} ${a.customerName} ${a.branch}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  res.json({ accounts, total: accounts.length });
});

router.get('/:id', requireAuth, requirePermission('accounts:read'), async (req, res) => {
  const db = await getDb();
  const account = db.accounts.find((a) => a.id === req.params.id);
  if (!account) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const transactions = db.transactions.filter((t) => t.accountId === account.id || t.accountNumber === account.accountNumber);
  const customer = db.customers.find((c) => c.id === account.customerId);
  res.json({ account, customer, transactions });
});

const createAccountSchema = z.object({
  customerId: z.string().min(1),
  accountType: z.enum(['Savings Account', 'Current Account', 'Fixed Deposit', 'Recurring Deposit']),
  initialDeposit: z.coerce.number().min(0).default(0),
  branch: z.string().min(2),
  nomineeName: z.string().default('Primary Family Nominee'),
});

router.post('/', requireAuth, requirePermission('accounts:write'), async (req: AuthenticatedRequest, res) => {
  const parsed = createAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid account details.', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const customer = db.customers.find((c) => c.id === parsed.data.customerId);
  if (!customer) {
    res.status(404).json({ error: 'Selected customer not found.' });
    return;
  }

  const nextId = `ACC-${2001 + db.accounts.length}`;
  const acctNum = `FNV-${2001 + db.accounts.length}-${Math.floor(1000 + Math.random() * 8999)}`;
  const interestRate =
    parsed.data.accountType === 'Fixed Deposit' ? 6.8 :
    parsed.data.accountType === 'Recurring Deposit' ? 6.2 :
    parsed.data.accountType === 'Savings Account' ? 3.5 : 0.5;

  const account: BankAccount = {
    id: nextId,
    accountNumber: acctNum,
    customerId: customer.id,
    customerName: customer.fullName,
    accountType: parsed.data.accountType,
    balance: parsed.data.initialDeposit,
    currency: 'USD',
    branch: parsed.data.branch,
    status: 'Active',
    openingDate: new Date().toISOString().slice(0, 10),
    interestRate,
    routingCode: 'FNV-SIM-01',
    nomineeName: parsed.data.nomineeName,
  };

  db.accounts.unshift(account);
  await persistCollectionItem('accounts', account.id, account);

  if (parsed.data.initialDeposit > 0) {
    const txn: Transaction = {
      id: `TXN-${3001 + db.transactions.length}`,
      transactionDate: new Date().toISOString(),
      customerId: customer.id,
      customerName: customer.fullName,
      accountId: account.id,
      accountNumber: account.accountNumber,
      type: 'Deposit',
      direction: 'Credit',
      amount: parsed.data.initialDeposit,
      paymentMethod: 'Deposit',
      status: 'Successful',
      referenceNumber: `REF${Date.now().toString().slice(-8)}`,
      description: `Opening deposit for ${account.accountType} (Simulated)`,
      branch: account.branch,
      flagged: false,
      timeline: [
        { stage: 'Initiated', timestamp: new Date().toISOString(), status: 'completed', note: 'Account opening credit' },
        { stage: 'Settled', timestamp: new Date().toISOString(), status: 'completed', note: 'Demo ledger updated' },
      ],
    };
    db.transactions.unshift(txn);
    await persistCollectionItem('transactions', txn.id, txn);
  }

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'ACCOUNT_CREATED',
      module: 'Banking & Accounts',
      targetId: account.id,
      details: `Opened ${account.accountType} (${account.accountNumber}) for ${customer.fullName}.`,
    });
  }

  res.status(201).json({ account });
});

router.put('/:id', requireAuth, requirePermission('accounts:write'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const idx = db.accounts.findIndex((a) => a.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const existing = db.accounts[idx];
  const { branch, status, nomineeName, interestRate } = req.body as Partial<BankAccount>;
  const updated: BankAccount = {
    ...existing,
    branch: branch ?? existing.branch,
    status: status ?? existing.status,
    nomineeName: nomineeName ?? existing.nomineeName,
    interestRate: interestRate ?? existing.interestRate,
  };
  db.accounts[idx] = updated;
  await persistCollectionItem('accounts', updated.id, updated);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'ACCOUNT_UPDATED',
      module: 'Banking & Accounts',
      targetId: updated.id,
      details: `Updated account ${updated.accountNumber} (Status: ${updated.status}).`,
    });
  }

  res.json({ account: updated });
});

const simulateTxnSchema = z.object({
  operation: z.enum(['Deposit', 'Withdrawal', 'Internal Transfer']),
  sourceAccountId: z.string().min(1),
  destinationAccountId: z.string().optional(),
  amount: z.coerce.number().positive(),
  description: z.string().optional(),
});

router.post('/simulate-transaction', requireAuth, requirePermission('accounts:transact'), async (req: AuthenticatedRequest, res) => {
  const parsed = simulateTxnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid transaction simulation inputs.', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  const { operation, sourceAccountId, destinationAccountId, amount, description } = parsed.data;
  const source = db.accounts.find((a) => a.id === sourceAccountId);
  if (!source) {
    res.status(404).json({ error: 'Source account not found.' });
    return;
  }
  if (source.status !== 'Active') {
    res.status(400).json({ error: `Source account ${source.accountNumber} is ${source.status}. Only Active accounts can transact.` });
    return;
  }

  if ((operation === 'Withdrawal' || operation === 'Internal Transfer') && source.balance < amount) {
    res.status(400).json({ error: 'Insufficient simulated balance in source account.' });
    return;
  }

  let destination: BankAccount | undefined;
  if (operation === 'Internal Transfer') {
    if (!destinationAccountId || destinationAccountId === sourceAccountId) {
      res.status(400).json({ error: 'Select a valid destination account different from source account.' });
      return;
    }
    destination = db.accounts.find((a) => a.id === destinationAccountId);
    if (!destination || destination.status !== 'Active') {
      res.status(400).json({ error: 'Destination account must exist and be Active.' });
      return;
    }
  }

  const nowIso = new Date().toISOString();
  const highValueFlag = amount >= db.systemConfig.autoFlagAmlThreshold;

  if (operation === 'Deposit') {
    source.balance += amount;
  } else if (operation === 'Withdrawal') {
    source.balance -= amount;
  } else if (operation === 'Internal Transfer' && destination) {
    source.balance -= amount;
    destination.balance += amount;
    await persistCollectionItem('accounts', destination.id, destination);
  }
  await persistCollectionItem('accounts', source.id, source);

  const primaryTxn: Transaction = {
    id: `TXN-${3001 + db.transactions.length}`,
    transactionDate: nowIso,
    customerId: source.customerId,
    customerName: source.customerName,
    accountId: source.id,
    accountNumber: source.accountNumber,
    type: operation === 'Deposit' ? 'Deposit' : operation === 'Withdrawal' ? 'Withdrawal' : 'NEFT',
    direction: operation === 'Deposit' ? 'Credit' : 'Debit',
    amount,
    paymentMethod: operation === 'Internal Transfer' ? 'Internal Transfer (Simulated)' : operation,
    status: highValueFlag ? 'Under Review' : 'Successful',
    referenceNumber: `SIM${Date.now().toString().slice(-8)}`,
    description:
      description ||
      (operation === 'Internal Transfer' && destination
        ? `Simulated internal transfer to ${destination.accountNumber}`
        : `Simulated ${operation.toLowerCase()} at ${source.branch}`),
    branch: source.branch,
    flagged: highValueFlag,
    timeline: [
      { stage: 'Initiated', timestamp: nowIso, status: 'completed', note: `${operation} simulated by ${req.user?.name}` },
      { stage: 'Risk Check', timestamp: nowIso, status: highValueFlag ? 'review' : 'completed', note: highValueFlag ? 'Exceeded high-value threshold' : 'Passed simulated check' },
      { stage: highValueFlag ? 'Under Review' : 'Settled', timestamp: nowIso, status: highValueFlag ? 'review' : 'completed', note: 'Simulated ledger updated' },
    ],
  };

  db.transactions.unshift(primaryTxn);
  await persistCollectionItem('transactions', primaryTxn.id, primaryTxn);

  if (operation === 'Internal Transfer' && destination) {
    const creditTxn: Transaction = {
      ...primaryTxn,
      id: `TXN-${3001 + db.transactions.length}`,
      customerId: destination.customerId,
      customerName: destination.customerName,
      accountId: destination.id,
      accountNumber: destination.accountNumber,
      direction: 'Credit',
      description: `Simulated internal transfer received from ${source.accountNumber}`,
      branch: destination.branch,
    };
    db.transactions.unshift(creditTxn);
    await persistCollectionItem('transactions', creditTxn.id, creditTxn);
  }

  if (highValueFlag) {
    await pushNotification({
      title: 'Suspicious transaction detected',
      message: `High-value simulated ${operation} of $${amount.toLocaleString()} flagged on ${source.accountNumber}.`,
      category: 'Compliance',
      severity: 'critical',
      link: '/compliance',
    });
  }

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'SIMULATED_ACCOUNT_TRANSACTION',
      module: 'Banking & Accounts',
      targetId: primaryTxn.id,
      details: `${operation} of $${amount.toLocaleString()} on ${source.accountNumber}.`,
    });
  }

  res.status(201).json({ transaction: primaryTxn, sourceAccount: source, destinationAccount: destination });
});

export default router;
