# System Architecture — Smart Sugar Factory Management System

## High-Level Architecture

```mermaid
flowchart TB
    User["Factory Staff (Browser / Tablet / Mobile)"]
    CF["Amazon CloudFront + S3 (React + Vite + Tailwind)"]
    ALB["Application Load Balancer (HTTPS / TLS 1.3)"]
    BE["Backend API (Node.js + Express + TS)\nECS Fargate :3001"]
    OAI["OpenAI Responses API\n(Streaming + Tool Calling)"]
    MCP["MCP Server (Streamable HTTP)\n@modelcontextprotocol/sdk\nECS Fargate :3002 (Private)"]
    DB["Amazon RDS PostgreSQL 16\n(Private Subnet, Encrypted)"]
    SM["AWS Secrets Manager"]
    CW["Amazon CloudWatch Logs"]

    User -->|HTTPS| CF
    User -->|HTTPS REST & SSE| ALB
    ALB --> BE
    BE -->|Responses API| OAI
    BE -->|Streamable HTTP + Service Token + Signed User Context JWT| MCP
    BE -->|Prisma ORM| DB
    MCP -->|Parameterized Prisma Only| DB
    BE -.->|Secrets| SM
    MCP -.->|Secrets| SM
    BE -.->|Structured JSON Logs| CW
    MCP -.->|Structured JSON Logs| CW
```

## AI Agent Execution Flow

1. Authenticated staff member submits a natural-language question via `POST /api/ai/chat` (SSE stream).
2. Backend verifies JWT + RBAC (`ai:use`), checks `OPENAI_API_KEY` is configured, and opens an authenticated session to the MCP Server using `StreamableHTTPClientTransport`.
3. Backend attaches two headers on every MCP request:
   - `X-MCP-Service-Token`: shared internal secret (constant-time verified)
   - `X-User-Context`: short-lived HS256 JWT containing `{ userId, email, role, permissions, assignedModules }`
4. Backend lists MCP tools, filters to ONLY the tools authorized for the user's role, and passes them as `function` tools to OpenAI's **Responses API** (`client.responses.create({ stream: true })`).
5. **Read-only tool calls** execute immediately through the MCP Server and return live PostgreSQL results as `function_call_output` back to OpenAI.
6. **Mutating tool calls (`create_farmer`, `update_farmer`)** NEVER execute directly during an LLM turn. The backend persists a pending request in `ai_pending_confirmations` and streams a `confirmation_required` card to the frontend. Execution occurs only after the authenticated user clicks **Confirm & Execute** (`POST /api/ai/confirmations/:id/confirm`), which re-verifies RBAC and writes an audit log.
7. Text deltas stream live to the UI as SSE events.

## Regional Defaults

- **Location:** Kopargaon Taluka, Ahilyanagar District, Maharashtra, India
- **Currency:** Indian Rupee (`INR`, `₹`)
- **Units:** Metric tonnes (`MT`) for sugarcane/weighment, Acres (`ac`) for land
- **Timezone:** `Asia/Kolkata` (`IST`)
- Fully configurable from the **Settings** module (`factory_settings` table).
