# MCP Server & Authorized Tools Reference

The standalone MCP Server (`mcp-server/`) uses the official `@modelcontextprotocol/sdk` with **Streamable HTTP transport** (`POST/GET/DELETE /mcp`) and `GET /health`.

## Security Controls

- Requires `X-MCP-Service-Token` (constant-time comparison).
- Requires short-lived HS256 `X-User-Context` JWT signed by the backend.
- Enforces session-to-user ownership (blocks cross-user session reuse).
- **Zero raw SQL access** — every tool calls predefined, parameterized Prisma ORM methods.
- All PII (`aadhaar_last4`, `bank_account_last4`) is masked (`XXXX-XXXX-NNNN`).
- Every mutating call and sensitive report/financial read logs to `audit_logs`.

## Registered Tools (15)

| # | Tool Name | Permission | Type | Description |
|---|---|---|---|---|
| 1 | `get_all_farmers` | `farmers:read` | Read | Alphabetical paginated farmer listing with status/land filters |
| 2 | `get_farmer_by_id` | `farmers:read` | Read | Detailed profile + supply/payment summary + land plots |
| 3 | `search_farmer` | `farmers:read` | Read | Search by name, code, mobile, village, variety, or land range |
| 4 | `get_farmers_by_village` | `farmers:read` | Read | Filter farmers by village name |
| 5 | `create_farmer` | `farmers:write` | **Mutation (Confirmed)** | Register a new farmer after explicit user confirmation |
| 6 | `update_farmer` | `farmers:write` | **Mutation (Confirmed)** | Update farmer details after explicit user confirmation |
| 7 | `get_farmer_supply_history` | `supply:read` | Read | Farmer delivery history & total tonnage |
| 8 | `get_total_sugarcane_supply` | `supply:read` | Read | Factory/village/season total sugarcane received |
| 9 | `get_weighment_records` | `weighment:read` | Read | Gross/tare/net weighbridge records |
| 10 | `get_farmer_payment_history` | `payments:read` | Read | Farmer payment bills & transaction ledger |
| 11 | `get_pending_payments` | `payments:read` | Read | Farmers with pending/partial/overdue INR balances |
| 12 | `get_total_factory_payments` | `payments:read` | Read | Factory-wide payable, advance, paid, pending totals |
| 13 | `get_top_sugarcane_suppliers` | `supply:read` | Read | Top suppliers ranked by net metric tonnes |
| 14 | `generate_farmer_report` | `reports:read` | Read | `MONTHLY_SUPPLY`, `VILLAGE_SUMMARY`, `PAYMENT_SUMMARY`, `FARMER_SUMMARY` |
| 15 | `get_dashboard_statistics` | `dashboard:read` | Read | Real-time KPI summary from PostgreSQL |
