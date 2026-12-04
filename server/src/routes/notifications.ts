import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getDb, persistCollectionItem } from '../services/db.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  const db = await getDb();
  const category = (req.query.category as string) || '';
  const unreadOnly = req.query.unreadOnly === 'true';

  const notifications = db.notifications.filter((n) => {
    if (category && n.category !== category) return false;
    if (unreadOnly && n.read) return false;
    return true;
  });

  const unreadCount = db.notifications.filter((n) => !n.read).length;
  const recentActivities = db.auditLogs.slice(0, 20);

  res.json({ notifications, unreadCount, recentActivities });
});

router.patch('/:id/read', requireAuth, async (req, res) => {
  const db = await getDb();
  const n = db.notifications.find((item) => item.id === req.params.id);
  if (!n) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  n.read = req.body.read !== undefined ? Boolean(req.body.read) : true;
  await persistCollectionItem('notifications', n.id, n);
  res.json({ notification: n });
});

router.post('/mark-all-read', requireAuth, async (_req, res) => {
  const db = await getDb();
  for (const n of db.notifications) {
    if (!n.read) {
      n.read = true;
      await persistCollectionItem('notifications', n.id, n);
    }
  }
  res.json({ ok: true });
});

export default router;
