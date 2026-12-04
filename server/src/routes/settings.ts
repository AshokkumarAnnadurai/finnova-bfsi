import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission, sanitizeUser } from '../middleware/auth.js';
import { getDb, persistCollectionItem, recordAuditLog, resetDemoDatabase, saveLocalDb } from '../services/db.js';
import { UserAccount } from '../types.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const perms = req.permissions || [];
  const canManage = perms.includes('*') || perms.includes('settings:manage');
  const canViewAudit = perms.includes('*') || perms.includes('audit:view');

  res.json({
    users: canManage ? db.users.map(sanitizeUser) : db.users.filter((u) => u.id === req.user?.id).map(sanitizeUser),
    roles: db.roles,
    branches: db.branches,
    departments: db.departments,
    systemConfig: db.systemConfig,
    auditLogs: canViewAudit ? db.auditLogs.slice(0, 60) : [],
  });
});

const createUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  role: z.enum([
    'Super Admin',
    'Bank Administrator',
    'Relationship Manager',
    'Loan Officer',
    'Insurance Officer',
    'Compliance Officer',
    'Management / Auditor',
  ]),
  department: z.string().min(2),
  branch: z.string().min(2),
  password: z.string().min(6).default('FinNovaUser!2026'),
});

router.post('/users', requireAuth, requirePermission('settings:manage'), async (req: AuthenticatedRequest, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user details.', details: parsed.error.flatten() });
    return;
  }

  const db = await getDb();
  if (db.users.some((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase())) {
    res.status(409).json({ error: 'A user with this email already exists.' });
    return;
  }

  const initials = parsed.data.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const newUser: UserAccount = {
    id: `USR-${String(db.users.length + 1).padStart(2, '0')}`,
    name: parsed.data.name,
    email: parsed.data.email,
    role: parsed.data.role,
    department: parsed.data.department,
    branch: parsed.data.branch,
    status: 'Active',
    passwordHash: bcrypt.hashSync(parsed.data.password, 8),
    isDemo: false,
    avatarInitials: initials || 'FN',
    lastLogin: '',
    createdAt: new Date().toISOString().slice(0, 10),
  };

  db.users.push(newUser);
  await persistCollectionItem('users', newUser.id, newUser);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'USER_CREATED',
      module: 'Settings & Admin',
      targetId: newUser.id,
      details: `Created user ${newUser.name} (${newUser.role}).`,
    });
  }

  res.status(201).json({ user: sanitizeUser(newUser) });
});

router.patch('/users/:id', requireAuth, requirePermission('settings:manage'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const { role, status, department, branch } = req.body as Partial<UserAccount>;
  if (role) user.role = role;
  if (status) user.status = status;
  if (department) user.department = department;
  if (branch) user.branch = branch;

  await persistCollectionItem('users', user.id, user);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'USER_UPDATED',
      module: 'Settings & Admin',
      targetId: user.id,
      details: `Updated ${user.name} (Role: ${user.role}, Status: ${user.status}).`,
    });
  }

  res.json({ user: sanitizeUser(user) });
});

router.put('/roles/:id', requireAuth, requirePermission('settings:manage'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const role = db.roles.find((r) => r.id === req.params.id);
  if (!role) {
    res.status(404).json({ error: 'Role not found.' });
    return;
  }
  const { permissions, description } = req.body as { permissions?: string[]; description?: string };
  if (permissions) role.permissions = permissions;
  if (description) role.description = description;
  await persistCollectionItem('roles', role.id, role);

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'ROLE_PERMISSIONS_UPDATED',
      module: 'Settings & Admin',
      targetId: role.id,
      details: `Updated permissions for role ${role.name}.`,
    });
  }
  res.json({ role });
});

router.post('/branches', requireAuth, requirePermission('settings:manage'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const { code, name, city, manager } = req.body as { code: string; name: string; city: string; manager: string };
  if (!code || !name || !city) {
    res.status(400).json({ error: 'Branch code, name, and city are required.' });
    return;
  }
  const branch = {
    id: `BR-${String(db.branches.length + 1).padStart(2, '0')}`,
    code,
    name,
    city,
    manager: manager || 'Branch Manager',
    status: 'Active' as const,
  };
  db.branches.push(branch);
  await persistCollectionItem('branches', branch.id, branch);
  res.status(201).json({ branch });
});

router.put('/config', requireAuth, requirePermission('settings:manage'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  db.systemConfig = {
    ...db.systemConfig,
    ...req.body,
    environmentLabel: 'DEMO',
  };
  saveLocalDb();

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'SYSTEM_CONFIG_UPDATED',
      module: 'Settings & Admin',
      targetId: 'systemConfig',
      details: 'Updated system thresholds and platform settings.',
    });
  }

  res.json({ systemConfig: db.systemConfig });
});

router.put('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const user = db.users.find((u) => u.id === req.user?.id);
  if (!user) {
    res.status(404).json({ error: 'Profile not found.' });
    return;
  }
  const { name, department, branch } = req.body as { name?: string; department?: string; branch?: string };
  if (name) user.name = name;
  if (department) user.department = department;
  if (branch) user.branch = branch;
  await persistCollectionItem('users', user.id, user);
  res.json({ user: sanitizeUser(user) });
});

router.post('/reset-demo', requireAuth, requirePermission('settings:manage'), async (_req, res) => {
  await resetDemoDatabase();
  res.json({ ok: true, message: 'Demo dataset restored to initial seeded records.' });
});

export default router;
