import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, sanitizeUser, signSessionToken } from '../middleware/auth.js';
import { getDb, persistCollectionItem, recordAuditLog } from '../services/db.js';

const router = Router();

router.get('/demo-accounts', async (_req, res) => {
  const db = await getDb();
  const demoUsers = db.users
    .filter((u) => u.isDemo && u.status === 'Active')
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      department: u.department,
      branch: u.branch,
      avatarInitials: u.avatarInitials,
    }));
  res.json({ environment: db.systemConfig.environmentLabel, accounts: demoUsers });
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password (minimum 6 characters).' });
    return;
  }

  const db = await getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
  if (!user || !bcrypt.compareSync(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.status !== 'Active') {
    res.status(403).json({ error: 'This account is inactive. Contact your administrator.' });
    return;
  }

  user.lastLogin = new Date().toISOString();
  await persistCollectionItem('users', user.id, user);
  const roleDef = db.roles.find((r) => r.name === user.role);
  const token = signSessionToken(user);

  await recordAuditLog({
    actor: user,
    action: 'USER_LOGIN',
    module: 'Authentication',
    targetId: user.id,
    details: `Signed in via email/password (${user.role}).`,
  });

  res.json({
    token,
    user: sanitizeUser(user),
    permissions: roleDef?.permissions || [],
  });
});

router.post('/demo-login', async (req, res) => {
  const { userId } = req.body as { userId?: string };
  if (!userId) {
    res.status(400).json({ error: 'Demo userId is required.' });
    return;
  }

  const db = await getDb();
  const user = db.users.find((u) => u.id === userId && u.isDemo);
  if (!user) {
    res.status(404).json({ error: 'Demo account not found.' });
    return;
  }
  if (user.status !== 'Active') {
    res.status(403).json({ error: 'Demo account is currently deactivated.' });
    return;
  }

  user.lastLogin = new Date().toISOString();
  await persistCollectionItem('users', user.id, user);
  const roleDef = db.roles.find((r) => r.name === user.role);
  const token = signSessionToken(user);

  await recordAuditLog({
    actor: user,
    action: 'DEMO_LOGIN',
    module: 'Authentication',
    targetId: user.id,
    details: `Stakeholder demo sign-in as ${user.role}.`,
  });

  res.json({
    token,
    user: sanitizeUser(user),
    permissions: roleDef?.permissions || [],
  });
});

router.post('/forgot-password', async (req, res) => {
  const { email } = req.body as { email?: string };
  if (!email || !z.string().email().safeParse(email).success) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  res.json({
    message: `If an account exists for ${email}, a password reset link has been queued (DEMO simulation).`,
  });
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  res.json({
    user: req.user,
    permissions: req.permissions || [],
  });
});

router.post('/logout', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'USER_LOGOUT',
      module: 'Authentication',
      targetId: req.user.id,
      details: `Signed out (${req.user.role}).`,
    });
  }
  res.json({ ok: true });
});

export default router;
