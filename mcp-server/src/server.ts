import express, { type Request, type Response } from 'express';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { disconnectPrisma, prisma } from './config/prisma.js';
import { verifyMcpRequest } from './middleware/auth.js';
import { createConfiguredMcpServer } from './tools/registerTools.js';

interface SessionEntry {
  transport: StreamableHTTPServerTransport;
  userId: string;
  lastActivityAt: number;
}

const sessions = new Map<string, SessionEntry>();
const SESSION_IDLE_MS = 15 * 60 * 1000;

// Periodically reap idle MCP sessions
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of sessions.entries()) {
    if (now - entry.lastActivityAt > SESSION_IDLE_MS) {
      entry.transport.close().catch(() => undefined);
      sessions.delete(id);
      logger.debug({ sessionId: id }, 'Closed idle MCP session');
    }
  }
}, 60_000);
cleanupTimer.unref();

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '1mb' }));

// Health check for Docker / AWS ALB / ECS
app.get('/health', async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      service: 'sugar-factory-mcp-server',
      transport: 'streamable-http',
      toolsCount: 15,
      activeSessions: sessions.size,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    logger.error({ err }, 'MCP health check failed');
    res.status(503).json({ status: 'error', service: 'sugar-factory-mcp-server' });
  }
});

// Streamable HTTP MCP Endpoint (protected by service token + signed user context JWT)
app.all('/mcp', verifyMcpRequest, async (req: Request, res: Response) => {
  const userContext = req.mcpUser!;
  try {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    let transport: StreamableHTTPServerTransport;

    if (sessionId && sessions.has(sessionId)) {
      const entry = sessions.get(sessionId)!;
      // Prevent cross-user session reuse
      if (entry.userId !== userContext.userId) {
        logger.warn({ sessionId, caller: userContext.userId }, 'Blocked cross-user MCP session reuse');
        res.status(403).json({
          jsonrpc: '2.0',
          error: { code: -32003, message: 'Forbidden: session belongs to a different user' },
          id: null,
        });
        return;
      }
      entry.lastActivityAt = Date.now();
      transport = entry.transport;
    } else if (!sessionId && req.method === 'POST' && isInitializeRequest(req.body)) {
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (initializedId: string) => {
          sessions.set(initializedId, {
            transport,
            userId: userContext.userId,
            lastActivityAt: Date.now(),
          });
          logger.info(
            { sessionId: initializedId, userId: userContext.userId, role: userContext.role },
            'Initialized MCP Streamable HTTP session'
          );
        },
      });

      transport.onclose = () => {
        if (transport.sessionId) {
          sessions.delete(transport.sessionId);
          logger.info({ sessionId: transport.sessionId }, 'MCP session closed');
        }
      };

      const mcpServer = createConfiguredMcpServer(userContext);
      await mcpServer.connect(transport);
    } else {
      res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Bad Request: No valid MCP session ID provided or not an initialize request',
        },
        id: null,
      });
      return;
    }

    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    logger.error({ err }, 'Unhandled error in /mcp endpoint');
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error' },
        id: null,
      });
    }
  }
});

const server = app.listen(env.MCP_PORT, () => {
  logger.info(`Sugar Factory MCP Server running on http://localhost:${env.MCP_PORT}/mcp`);
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down MCP server...');
  clearInterval(cleanupTimer);
  for (const [, entry] of sessions.entries()) {
    await entry.transport.close().catch(() => undefined);
  }
  sessions.clear();
  server.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
