import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.aadhaar',
      '*.aadhaarEncrypted',
      '*.bankAccount',
      '*.bankAccountEncrypted',
      '*.authorization',
      'req.headers.authorization',
      'req.headers["x-mcp-service-token"]',
      'req.headers["x-user-context"]',
    ],
    censor: '[REDACTED]',
  },
  base: { service: 'sugar-factory-mcp-server' },
});
