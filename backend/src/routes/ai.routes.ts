import { Router, type NextFunction, type Request, type Response } from 'express';
import { env, isOpenAiConfigured } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import {
  executeConfirmedAiTool,
  runAiAgentStream,
  TOOL_PERMISSION_MAP,
} from '../services/aiAgentService.js';
import { checkMcpHealth } from '../services/mcpClient.js';
import { AppError } from '../utils/errors.js';
import { aiChatBodySchema, uuidParamSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate, requirePermission('ai:use'));

// GET /api/ai/status
router.get('/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const mcp = await checkMcpHealth();
    const user = req.user!;
    const availableTools = Object.entries(TOOL_PERMISSION_MAP)
      .filter(([, meta]) => user.role === 'SUPER_ADMIN' || user.permissions.includes(meta.permission))
      .map(([name, meta]) => ({ name, isMutation: meta.isMutation }));

    res.json({
      openAiConfigured: isOpenAiConfigured(),
      model: env.OPENAI_MODEL,
      mcpServer: mcp,
      authorizedToolsCount: availableTools.length,
      authorizedTools: availableTools,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/chat (SSE Streaming Responses API + MCP Tools)
router.post(
  '/chat',
  aiLimiter,
  validate({ body: aiChatBodySchema }),
  async (req: Request, res: Response) => {
    const { message, previousResponseId } = req.body as {
      message: string;
      previousResponseId?: string | null;
    };

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (data: unknown) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      await runAiAgentStream({
        user: req.user!,
        message,
        previousResponseId,
        ipAddress: req.ip,
        emit: sendEvent,
      });
    } catch (err) {
      logger.error({ err }, 'Error in AI SSE chat stream');
      sendEvent({
        type: 'error',
        code: 'AI_AGENT_ERROR',
        message:
          'Unable to complete the AI request. Verify that the MCP server is running and OPENAI_API_KEY is valid.',
      });
    } finally {
      res.end();
    }
  }
);

// GET /api/ai/confirmations
router.get('/confirmations', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await prisma.aiPendingConfirmation.findMany({
      where: {
        userId: req.user!.id,
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json({ data: items });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/confirmations/:id/confirm
router.post(
  '/confirmations/:id/confirm',
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const outcome = await executeConfirmedAiTool({
        user: req.user!,
        confirmationId: String(req.params.id),
        ipAddress: req.ip,
      });
      res.json({ data: outcome });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/ai/confirmations/:id/cancel
router.post(
  '/confirmations/:id/cancel',
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const record = await prisma.aiPendingConfirmation.findUnique({ where: { id: String(req.params.id) } });
      if (!record) throw new AppError(404, 'NOT_FOUND', 'Confirmation request not found');
      if (record.userId !== req.user!.id && req.user!.role !== 'SUPER_ADMIN') {
        throw new AppError(403, 'FORBIDDEN', 'Not authorized to cancel this request');
      }
      await prisma.aiPendingConfirmation.update({
        where: { id: record.id },
        data: { status: 'CANCELLED', resolvedAt: new Date() },
      });
      res.json({ message: 'Pending AI action cancelled.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
