# Smart Sugar Factory Management System with AI Agent

A production-oriented, AI-powered Sugar Factory and Farmer Management Web Application designed for **Kopargaon Taluka, Ahilyanagar District, Maharashtra, India** (INR `₹`, metric tonnes `MT`, acres, `Asia/Kolkata` timezone — all configurable from Settings).

## Key Features

- **Full-Stack Architecture:** React + TypeScript + Vite + Tailwind CSS frontend, Node.js + Express + TypeScript REST API, PostgreSQL 16 + Prisma ORM, and a standalone **MCP Server** (`@modelcontextprotocol/sdk`, Streamable HTTP).
- **AI Factory Assistant:** Uses the official OpenAI SDK **Responses API** with streaming Server-Sent Events (SSE) and authorized tool calling through the MCP server. Zero unrestricted SQL execution; mutating tools (`create_farmer`, `update_farmer`) pause for explicit user confirmation persisted in PostgreSQL.
- **10 Complete Modules:** Dashboard (8 live KPI cards + 5 interactive Recharts charts), AI Assistant, Farmers (with individual 8-section profile page & soft delete), Sugarcane Supply, Weighment Records (`Net = Gross - Tare`), Payments (`Decimal` INR ledger & transactional payouts), Land & Crop Management, Reports (formula-safe CSV exports + Audit Logs), Factory Employees (RBAC), and Settings.
- **Security & Auth:** `bcryptjs` password hashing, short-lived JWT access tokens (15m) + rotating SHA-256-hashed `httpOnly` refresh tokens, 5-role RBAC (`SUPER_ADMIN`, `FACTORY_ADMIN`, `ACCOUNTS_MANAGER`, `DATA_ENTRY_OPERATOR`, `EMPLOYEE`), AES-256-GCM field encryption & masking for Aadhaar/bank accounts, Helmet, strict CORS, rate limiting, Pino redaction, and audit logs.
- **10 Synthetic Alphabetical Farmers:** Seeded via `npm run db:seed` (Ajay Bhosale through Sunil Chavan) with fictional Kopargaon villages, deliveries, weighments, land plots, and payment records.
- **Docker & AWS Ready:** Multi-stage Dockerfiles, `docker-compose.yml`, CloudFormation stack (VPC, private RDS PostgreSQL, ECS Fargate, ALB HTTPS/ACM, Secrets Manager, CloudWatch, S3 + CloudFront, IAM least privilege).

## Project Structure

```
├── frontend/          # React + TypeScript + Vite + Tailwind CSS + Recharts
├── backend/           # Express + TypeScript + Prisma + OpenAI Responses API + MCP Client
├── mcp-server/        # Official @modelcontextprotocol/sdk Streamable HTTP Server (15 tools)
├── database/          # Prisma schema, migrations, SQL DDL, and SQL seed reference
├── infrastructure/    # Docker Nginx config + AWS CloudFormation & ECS task definitions
├── docs/              # Architecture, Database ER Diagram, MCP Tools, Security, Deployment
├── .env.example       # Placeholder environment variables (copy to .env)
└── docker-compose.yml # Local multi-service stack
```

## Quick Start (Local)

```bash
# 1. Configure environment
cp .env.example .env
# Edit .env: set strong secrets, PostgreSQL URL, and your own OPENAI_API_KEY

# 2. Install dependencies for all 3 packages
npm run install:all

# 3. Generate Prisma Client
npm run prisma:generate

# 4. Run database migrations & seed 10 alphabetical sample farmers + roles + users
npm run prisma:migrate
npm run db:seed

# 5. Start services (separate terminals)
npm run dev --prefix mcp-server   # http://localhost:3002/mcp
npm run dev --prefix backend      # http://localhost:3001/api
npm run dev --prefix frontend     # http://localhost:5173
```

## Documentation

- [Architecture](docs/architecture.md)
- [Database Schema & ER Diagram](docs/database.md)
- [MCP Server & 15 Authorized Tools](docs/mcp-tools.md)
- [Security Checklist](docs/security.md)
- [Local, Docker & AWS Deployment Guide](docs/deployment.md)

## Testing

```bash
npm test
```

Runs Vitest suites across `mcp-server`, `backend`, and `frontend`.
