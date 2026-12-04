import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth.js';
import { askFinNovaAssistant } from '../services/ai.js';
import { recordAuditLog } from '../services/db.js';

const router = Router();

const chatSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    )
    .default([]),
});

router.post('/chat', requireAuth, requirePermission('ai:use'), async (req: AuthenticatedRequest, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid question for FinNova AI.' });
    return;
  }

  const result = await askFinNovaAssistant({
    message: parsed.data.message,
    history: parsed.data.history,
    userRole: req.user?.role || 'Viewer',
    userName: req.user?.name || 'User',
  });

  if (req.user) {
    await recordAuditLog({
      actor: req.user,
      action: 'AI_ASSISTANT_QUERY',
      module: 'FinNova AI',
      targetId: result.mode,
      details: `Queried FinNova AI (${result.model}): "${parsed.data.message.slice(0, 80)}"`,
    });
  }

  res.json(result);
});

export default router;
