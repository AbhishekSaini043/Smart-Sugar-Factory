# Database Design & ER Diagram

The database uses **PostgreSQL 16** managed via **Prisma ORM** (`database/prisma/schema.prisma`), with standalone SQL DDL (`database/schema/001_initial_schema.sql`) and Prisma migrations (`database/prisma/migrations/`).

## Entity Relationship Diagram

```mermaid
erDiagram
    ROLES ||--o{ USERS : assigns
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : includes
    USERS ||--o{ REFRESH_TOKENS : owns
    USERS ||--o{ AUDIT_LOGS : triggers
    USERS ||--o{ AI_PENDING_CONFIRMATIONS : approves
    VILLAGES ||--o{ FARMERS : contains
    CROP_SEASONS ||--o{ FARMERS : tracks
    FARMERS ||--o{ FARMER_LAND : owns
    FARMERS ||--o{ FARMER_DOCUMENTS : has
    FARMERS ||--o{ SUGARCANE_DELIVERIES : delivers
    FARMERS ||--o{ WEIGHMENT_RECORDS : weighed
    SUGARCANE_DELIVERIES ||--o{ WEIGHMENT_RECORDS : links
    FARMERS ||--o{ PAYMENTS : billed
    PAYMENTS ||--o{ PAYMENT_TRANSACTIONS : ledger

    FARMERS {
        uuid id PK
        string farmer_code UK
        string full_name
        string village_name
        decimal land_area_acres
        text aadhaar_encrypted
        string aadhaar_last4
        text bank_account_encrypted
        string bank_account_last4
        timestamptz deleted_at
    }
    WEIGHMENT_RECORDS {
        uuid id PK
        string weighment_code UK
        decimal gross_weight_tonnes
        decimal tare_weight_tonnes
        decimal net_weight_tonnes
    }
    PAYMENTS {
        uuid id PK
        string payment_code UK
        decimal sugarcane_quantity
        decimal rate_per_tonne
        decimal total_payable
        decimal previous_outstanding
        decimal advance_payment
        decimal amount_paid
        decimal remaining_balance
        enum payment_status
    }
```

## Precision & Integrity Guarantees

- **Financial values (`INR`):** `DECIMAL(14, 2)` — never floating-point.
- **Sugarcane / Weighment weights (`MT`):** `DECIMAL(12, 3)`.
- **Land area (`Acres`):** `DECIMAL(10, 2)`.
- **Database `CHECK` constraints:** enforce `net_weight_tonnes = gross_weight_tonnes - tare_weight_tonnes`, non-negative weights, and positive quantities.
- **Soft deletes:** `farmers`, `farmer_land`, `sugarcane_deliveries`, and `users` use `deleted_at` so financial history is permanently preserved.
- **Transactions:** All payment bill creations and disbursement ledger entries execute inside `prisma.$transaction()`.
