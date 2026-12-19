# Deployment Guide — Local, Docker & AWS

## 1. Local Development

1. Copy `.env.example` to `.env` and fill in strong values, including your `OPENAI_API_KEY`.
2. Install dependencies:
   ```bash
   npm run install:all
   ```
3. Generate Prisma Client for both backend and MCP server:
   ```bash
   npm run prisma:generate
   ```
4. Ensure PostgreSQL 16 is running and run migrations + seed:
   ```bash
   npm run prisma:migrate
   npm run db:seed
   ```
5. Start all three services in separate terminals:
   ```bash
   npm run dev --prefix mcp-server   # http://localhost:3002/mcp
   npm run dev --prefix backend      # http://localhost:3001/api
   npm run dev --prefix frontend     # http://localhost:5173
   ```

## 2. Docker Compose

```bash
cp .env.example .env
# Edit .env with strong passwords and OPENAI_API_KEY
docker compose up --build -d
docker compose exec backend npx prisma migrate deploy --schema=../database/prisma/schema.prisma
docker compose exec backend npm run db:seed
```

Access:
- Frontend: `http://localhost:5173`
- Backend Health: `http://localhost:3001/api/health`
- MCP Health: `http://localhost:3002/health`

## 3. AWS Production Deployment

1. Deploy `infrastructure/aws/cloudformation-stack.yml` with your ACM `CertificateArn` and a strong `DbPassword`:
   ```bash
   aws cloudformation deploy \
     --template-file infrastructure/aws/cloudformation-stack.yml \
     --stack-name smart-sugar-factory-prod \
     --capabilities CAPABILITY_NAMED_IAM \
     --parameter-overrides EnvironmentName=prod CertificateArn=<ACM_ARN> DbPassword=<STRONG_PW>
   ```
2. Populate the created AWS Secrets Manager secret (`smart-sugar-factory/prod/app`) with JSON keys:
   `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `FIELD_ENCRYPTION_KEY`, `MCP_SERVICE_TOKEN`, `MCP_USER_CONTEXT_SECRET`, `OPENAI_API_KEY`.
3. Build and push container images + React build to S3/CloudFront:
   ```bash
   AWS_REGION=ap-south-1 AWS_ACCOUNT_ID=<ID> FRONTEND_BUCKET=<BUCKET> \
   CLOUDFRONT_DIST_ID=<DIST_ID> VITE_API_BASE_URL=https://api.yourdomain.com/api \
   bash infrastructure/aws/deploy.sh
   ```
4. Register `infrastructure/aws/ecs-task-mcp.json` and `infrastructure/aws/ecs-task-backend.json` in ECS Fargate (with AWS Cloud Map namespace `sugar.local` for `mcp.sugar.local:3002`), placing both services in `PrivateAppSubnetA/B`.
5. Run database migrations & seed via one-off ECS Fargate task in the private subnet.
