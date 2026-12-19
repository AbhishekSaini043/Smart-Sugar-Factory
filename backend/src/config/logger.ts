import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.accessToken',
      '*.refreshToken',
      '*.aadhaar',
      '*.aadhaarNumber',
      '*.aadhaarEncrypted',
      '*.bankAccount',
      '*.bankAccountNumber',
      '*.bankAccountEncrypted',
      '*.OPENAI_API_KEY',
    ],
    censor: '[REDACTED]',
  },
  base: { service: 'sugar-factory-backend' },
});
