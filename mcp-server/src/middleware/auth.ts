import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { McpUserContext } from '../types/context.js';

const userContextSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string().min(1),
  role: z.enum([
    'SUPER_ADMIN',
    'FACTORY_ADMIN',
    'EMPLOYEE',
    'ACCOUNTS_MANAGER',
    'DATA_ENTRY_OPERATOR',
  ]),
  permissions: z.array(z.string()),
  assignedModules: z.array(z.string()).default([]),
  ipAddress: z.string().optional(),
});

declare global {
  namespace Express {
    interface Request {
      mcpUser?: McpUserContext;
    }
  }
}

function safeTokenCompare(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyMcpRequest(req: Request, res: Response, next: NextFunction): void {
  const serviceToken = req.headers['x-mcp-service-token'];
  if (typeof serviceToken !== 'string' || !safeTokenCompare(serviceToken, env.MCP_SERVICE_TOKEN)) {
    logger.warn({ ip: req.ip }, 'Rejected MCP request with invalid service token');
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Unauthorized: invalid MCP service token' },
      id: null,
    });
    return;
  }

  const userContextToken = req.headers['x-user-context'];
  if (typeof userContextToken !== 'string' || !userContextToken) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Unauthorized: missing user context token' },
      id: null,
    });
    return;
  }

  try {
    const decoded = jwt.verify(userContextToken, env.MCP_USER_CONTEXT_SECRET, {
      algorithms: ['HS256'],
      audience: 'sugar-factory-mcp',
      issuer: 'sugar-factory-backend',
    });
    const parsed = userContextSchema.safeParse(decoded);
    if (!parsed.success) {
      res.status(403).json({
        jsonrpc: '2.0',
        error: { code: -32003, message: 'Forbidden: malformed user context' },
        id: null,
      });
      return;
    }
    req.mcpUser = parsed.data;
    next();
  } catch {
    logger.warn({ ip: req.ip }, 'Rejected MCP request with invalid/expired user context JWT');
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Unauthorized: invalid or expired user context' },
      id: null,
    });
  }
}
