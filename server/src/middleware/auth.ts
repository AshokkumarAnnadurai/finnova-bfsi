import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getDb, getFirebaseAuth } from '../services/db.js';
import { UserAccount } from '../types.js';

export interface AuthenticatedRequest extends Request {
  user?: Omit<UserAccount, 'passwordHash'>;
  permissions?: string[];
}

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'finnova-demo-session-secret-change-in-production';
}

export function sanitizeUser(user: UserAccount): Omit<UserAccount, 'passwordHash'> {
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}

export function signSessionToken(user: UserAccount): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    getJwtSecret(),
    { expiresIn: '12h' }
  );
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  const db = await getDb();

  // 1. Try Firebase ID token verification if Firebase Admin is configured
  const fbAuth = getFirebaseAuth();
  if (fbAuth && token.length > 250) {
    try {
      const decoded = await fbAuth.verifyIdToken(token);
      const matched = db.users.find((u) => u.email.toLowerCase() === (decoded.email || '').toLowerCase());
      if (matched && matched.status === 'Active') {
        const roleDef = db.roles.find((r) => r.name === matched.role);
        req.user = sanitizeUser(matched);
        req.permissions = roleDef?.permissions || [];
        next();
        return;
      }
    } catch {
      // Fall through to local JWT verification
    }
  }

  // 2. Verify server-issued session JWT
  try {
    const payload = jwt.verify(token, getJwtSecret()) as { sub: string; email: string };
    const matched = db.users.find((u) => u.id === payload.sub);
    if (!matched || matched.status !== 'Active') {
      res.status(401).json({ error: 'Invalid or deactivated user session.' });
      return;
    }
    const roleDef = db.roles.find((r) => r.name === matched.role);
    req.user = sanitizeUser(matched);
    req.permissions = roleDef?.permissions || [];
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid token.' });
  }
}

export function requirePermission(permission: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const perms = req.permissions || [];
    if (perms.includes('*') || perms.includes(permission)) {
      next();
      return;
    }
    res.status(403).json({
      error: `Access denied. Role '${req.user?.role || 'Unknown'}' lacks permission '${permission}'.`,
    });
  };
}
