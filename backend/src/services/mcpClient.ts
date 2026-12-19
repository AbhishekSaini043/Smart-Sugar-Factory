import jwt from 'jsonwebtoken';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { AuthUser } from '../middleware/auth.js';

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
}

function buildUserContextJwt(user: AuthUser, ipAddress?: string): string {
  return jwt.sign(
    {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      permissions: user.permissions,
      assignedModules: user.assignedModules,
      ipAddress,
    },
    env.MCP_USER_CONTEXT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '2m',
      issuer: 'sugar-factory-backend',
      audience: 'sugar-factory-mcp',
    }
  );
}

export async function withMcpClient<T>(
  user: AuthUser,
  ipAddress: string | undefined,
  fn: (client: Client) => Promise<T>
): Promise<T> {
  const userContextToken = buildUserContextJwt(user, ipAddress);
  const transport = new StreamableHTTPClientTransport(new URL(env.MCP_SERVER_URL), {
    requestInit: {
      headers: {
        'X-MCP-Service-Token': env.MCP_SERVICE_TOKEN,
        'X-User-Context': userContextToken,
      },
    },
  });

  const client = new Client(
    { name: 'sugar-factory-backend-mcp-client', version: '1.0.0' },
    { capabilities: {} }
  );

  try {
    await client.connect(transport);
    return await fn(client);
  } catch (err) {
    logger.error({ err, mcpUrl: env.MCP_SERVER_URL }, 'MCP client communication error');
    throw err;
  } finally {
    await client.close().catch(() => undefined);
  }
}

export async function checkMcpHealth(): Promise<{ reachable: boolean; toolsCount?: number }> {
  try {
    const healthUrl = env.MCP_SERVER_URL.replace(/\/mcp\/?$/, '/health');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(healthUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { reachable: false };
    const data = (await res.json()) as { toolsCount?: number };
    return { reachable: true, toolsCount: data.toolsCount };
  } catch {
    return { reachable: false };
  }
}
