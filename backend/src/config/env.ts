import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root API.env first (so its OPENAI_API_KEY isn't shadowed by placeholder values in .env),
// then root .env, then local backend .env — never overwriting OS/AWS Secrets Manager runtime env vars.
dotenv.config({ path: path.resolve(__dirname, '../../../API.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  BACKEND_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  FIELD_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'FIELD_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)'),
  MCP_SERVER_URL: z.string().url().default('http://localhost:3002/mcp'),
  MCP_SERVICE_TOKEN: z.string().min(16, 'MCP_SERVICE_TOKEN must be at least 16 characters'),
  MCP_USER_CONTEXT_SECRET: z.string().min(16, 'MCP_USER_CONTEXT_SECRET must be at least 16 characters'),
  MCP_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  COOKIE_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4.1-mini'),
  OPENAI_MAX_TOOL_ITERATIONS: z.coerce.number().int().min(1).max(12).default(6),
  APP_TIMEZONE: z.string().default('Asia/Kolkata'),
  APP_CURRENCY: z.string().default('INR'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  AI_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid backend environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export function isOpenAiConfigured(): boolean {
  const key = env.OPENAI_API_KEY?.trim() ?? '';
  return (
    key.length > 20 &&
    !key.includes('REPLACE_WITH_YOUR_OWN') &&
    !key.includes('your_openai_api_key')
  );
}
