import { describe, expect, it, beforeAll } from 'vitest';
import request from 'supertest';

// Inject safe test environment variables before importing app
beforeAll(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test_db?schema=public';
  process.env.JWT_ACCESS_SECRET = 'a'.repeat(64);
  process.env.JWT_REFRESH_SECRET = 'b'.repeat(64);
  process.env.FIELD_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  process.env.MCP_SERVICE_TOKEN = 'test-mcp-service-token-12345';
  process.env.MCP_USER_CONTEXT_SECRET = 'test-mcp-user-context-secret-12345';
  process.env.OPENAI_API_KEY = '';
});

describe('Security, Auth, Crypto & Validation Tests', () => {
  it('encrypts and decrypts sensitive Aadhaar/bank identifiers cleanly with AES-256-GCM', async () => {
    const { encryptSensitive, decryptSensitive, maskWithLast4, extractLast4 } = await import('../src/utils/crypto.js');
    const fakeAadhaar = '000000000101';
    const cipher = encryptSensitive(fakeAadhaar);
    expect(cipher).not.toContain(fakeAadhaar);
    expect(cipher.split(':').length).toBe(3);
    expect(decryptSensitive(cipher)).toBe(fakeAadhaar);
    expect(maskWithLast4(extractLast4(fakeAadhaar))).toBe('XXXX-XXXX-0101');
  });

  it('rejects unauthenticated requests to all protected routes', async () => {
    const { createApp } = await import('../src/app.js');
    const app = createApp();

    const endpoints = [
      '/api/farmers',
      '/api/dashboard/stats',
      '/api/supply',
      '/api/weighments',
      '/api/payments',
      '/api/lands',
      '/api/reports/farmer-supply',
      '/api/users',
      '/api/ai/status',
    ];

    for (const ep of endpoints) {
      const res = await request(app).get(ep);
      expect(res.status).toBe(401);
      expect(res.body.error?.code).toBe('UNAUTHORIZED');
    }
  });

  it('validates login payloads and safely rejects SQL injection strings', async () => {
    const { createApp } = await import('../src/app.js');
    const app = createApp();

    const res = await request(app).post('/api/auth/login').send({
      email: "admin@test.com' OR 1=1 --",
      password: 'x',
    });
    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('VALIDATION_ERROR');
  });

  it('validates weighment schema to prevent negative net weight', async () => {
    const { createWeighmentBodySchema } = await import('../src/validators/schemas.js');
    const bad = createWeighmentBodySchema.safeParse({
      farmerId: '11111111-1111-4111-8111-111111111111',
      vehicleNumber: 'MH-17-T-1234',
      grossWeightTonnes: 10,
      tareWeightTonnes: 14,
      weighmentDate: '2026-12-19',
      weighbridgeRef: 'WB-1',
    });
    expect(bad.success).toBe(false);
  });

  it('validates farmer creation schema against invalid PIN and mobile', async () => {
    const { createFarmerBodySchema } = await import('../src/validators/schemas.js');
    const bad = createFarmerBodySchema.safeParse({
      fullName: 'Test Farmer',
      fatherName: 'Father',
      mobileNumber: 'abc',
      address: 'Road 1',
      villageName: 'Kopargaon',
      pinCode: '123',
      landAreaAcres: -2,
      sugarcaneVariety: 'Co-86032',
    });
    expect(bad.success).toBe(false);
  });

  it('detects missing or placeholder OPENAI_API_KEY honestly', async () => {
    const { isOpenAiConfigured } = await import('../src/config/env.js');
    expect(isOpenAiConfigured()).toBe(false);
  });
});
