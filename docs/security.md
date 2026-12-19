# Security Checklist & Controls

## Implemented Controls

- [x] **OpenAI API key isolation:** Stored strictly on backend (`OPENAI_API_KEY`); never sent to frontend or prompts.
- [x] **Password hashing:** `bcryptjs` with cost factor 12.
- [x] **Authentication:** Short-lived HS256 JWT access tokens (15m) + rotating SHA-256-hashed refresh tokens stored in PostgreSQL and served via `httpOnly`, `SameSite`, `Secure` (prod) cookies.
- [x] **RBAC:** 5 roles (`SUPER_ADMIN`, `FACTORY_ADMIN`, `ACCOUNTS_MANAGER`, `DATA_ENTRY_OPERATOR`, `EMPLOYEE`) enforced on both REST API and MCP Server.
- [x] **Field-level encryption & masking:** Aadhaar and bank account numbers encrypted at rest using AES-256-GCM (`FIELD_ENCRYPTION_KEY`) and returned masked (`XXXX-XXXX-NNNN`).
- [x] **SQL injection protection:** Strict Prisma parameterized queries everywhere; zero raw string SQL.
- [x] **AI guardrails:** No unrestricted SQL tool, prompt-injection-resistant system prompt, per-user tool filtering, explicit DB-backed confirmation required for `create_farmer` and `update_farmer`, audit logging.
- [x] **HTTP & transport security:** Helmet security headers, strict CORS allowlist, `1mb` request body limit, rate limiting (general/auth/AI), HTTPS via ALB/ACM + CloudFront in AWS, Nginx CSP header.
- [x] **CSV export protection:** Neutralizes formula injection (`=`, `+`, `-`, `@`).
- [x] **Safe logging & errors:** Pino log redaction for passwords/tokens/PII/keys; generic 500 error responses hiding internals.
- [x] **Audit logging:** Login attempts, farmer CRUD/soft-delete, weighments, payments/transactions, settings updates, and AI actions recorded in `audit_logs`.
- [x] **No secrets in Git:** `.gitignore` ignores `.env` and all secret/state files; `.env.example` contains placeholders only.

## Pre-Production Checklist

1. Generate unique 64-hex secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `FIELD_ENCRYPTION_KEY`, `MCP_SERVICE_TOKEN`, and `MCP_USER_CONTEXT_SECRET`.
2. Store all production secrets in **AWS Secrets Manager** (never in ECS plaintext env vars).
3. Enable `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none` (or host frontend & API under same parent domain with `lax`).
4. Ensure RDS PostgreSQL stays in **private subnets** with `PubliclyAccessible: false` and `DeletionProtection: true`.
5. Restrict MCP Server security group to accept port `3002` **only** from the Backend security group.
6. Enable automated RDS backups (7+ days), CloudWatch alarms on 5xx errors and CPU, and ECR image scanning.
