import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth } from './middleware/auth.js';
import accountsRouter from './routes/accounts.js';
import aiRouter from './routes/ai.js';
import authRouter from './routes/auth.js';
import complianceRouter from './routes/compliance.js';
import customersRouter from './routes/customers.js';
import dashboardRouter from './routes/dashboard.js';
import insuranceRouter from './routes/insurance.js';
import loansRouter from './routes/loans.js';
import notificationsRouter from './routes/notifications.js';
import paymentsRouter from './routes/payments.js';
import reportsRouter from './routes/reports.js';
import settingsRouter from './routes/settings.js';
import transactionsRouter from './routes/transactions.js';
import { getDb, isFirestoreEnabled } from './services/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', async (_req, res) => {
  const db = await getDb();
  res.json({
    status: 'ok',
    environment: db.systemConfig.environmentLabel,
    firestoreConnected: isFirestoreEnabled(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    counts: {
      customers: db.customers.length,
      accounts: db.accounts.length,
      transactions: db.transactions.length,
      loanApplications: db.loanApplications.length,
      insurancePolicies: db.insurancePolicies.length,
      insuranceClaims: db.insuranceClaims.length,
      complianceCases: db.complianceCases.length,
      notifications: db.notifications.length,
    },
  });
});

app.get('/api/search', requireAuth, async (req, res) => {
  const q = ((req.query.q as string) || '').trim().toLowerCase();
  if (q.length < 2) {
    res.json({ results: [] });
    return;
  }
  const db = await getDb();
  const results: { type: string; id: string; title: string; subtitle: string; link: string }[] = [];

  for (const c of db.customers) {
    if (`${c.id} ${c.fullName} ${c.email} ${c.primaryAccountNumber}`.toLowerCase().includes(q)) {
      results.push({
        type: 'Customer',
        id: c.id,
        title: c.fullName,
        subtitle: `${c.id} • ${c.customerType} • KYC ${c.kycStatus}`,
        link: `/customers/${c.id}`,
      });
    }
    if (results.length >= 6) break;
  }

  for (const a of db.accounts) {
    if (`${a.accountNumber} ${a.customerName} ${a.accountType}`.toLowerCase().includes(q)) {
      results.push({
        type: 'Account',
        id: a.id,
        title: `${a.accountNumber} (${a.accountType})`,
        subtitle: `${a.customerName} • $${a.balance.toLocaleString()}`,
        link: `/accounts`,
      });
    }
    if (results.length >= 10) break;
  }

  for (const l of db.loanApplications) {
    if (`${l.id} ${l.customerName} ${l.loanType}`.toLowerCase().includes(q)) {
      results.push({
        type: 'Loan',
        id: l.id,
        title: `${l.id} — ${l.loanType}`,
        subtitle: `${l.customerName} • $${l.requestedAmount.toLocaleString()} • ${l.status}`,
        link: `/loans`,
      });
    }
    if (results.length >= 14) break;
  }

  for (const p of db.insurancePolicies) {
    if (`${p.policyNumber} ${p.customerName} ${p.insuranceType}`.toLowerCase().includes(q)) {
      results.push({
        type: 'Policy',
        id: p.id,
        title: `${p.policyNumber} — ${p.insuranceType}`,
        subtitle: `${p.customerName} • ${p.status}`,
        link: `/insurance`,
      });
    }
    if (results.length >= 18) break;
  }

  res.json({ results });
});

app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/customers', customersRouter);
app.use('/api/accounts', accountsRouter);
app.use('/api/transactions', transactionsRouter);
app.use('/api/loans', loansRouter);
app.use('/api/insurance', insuranceRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/compliance', complianceRouter);
app.use('/api/ai', aiRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/settings', settingsRouter);

// Serve built client in production if present
const clientDist = path.resolve(__dirname, '../../client/dist');
app.use(express.static(clientDist));
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    res.status(404).json({ error: 'API endpoint not found.' });
    return;
  }
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) next();
  });
});

app.listen(PORT, () => {
  console.log(`[FinNova Server] Listening on http://localhost:${PORT} (DEMO environment)`);
});
