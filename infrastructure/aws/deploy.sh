#!/usr/bin/env bash
set -euo pipefail

# Smart Sugar Factory - AWS Build & Push Script
# Required env vars: AWS_REGION, AWS_ACCOUNT_ID, FRONTEND_BUCKET, CLOUDFRONT_DIST_ID, VITE_API_BASE_URL

AWS_REGION="${AWS_REGION:-ap-south-1}"
AWS_ACCOUNT_ID="${AWS_ACCOUNT_ID:?Set AWS_ACCOUNT_ID}"
ECR_BASE="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

echo "1) Authenticating with Amazon ECR (${AWS_REGION})..."
aws ecr get-login-password --region "${AWS_REGION}" | docker login --username AWS --password-stdin "${ECR_BASE}"

echo "2) Building & pushing Backend image..."
docker build -f backend/Dockerfile -t "${ECR_BASE}/smart-sugar-factory-backend:latest" .
docker push "${ECR_BASE}/smart-sugar-factory-backend:latest"

echo "3) Building & pushing MCP Server image..."
docker build -f mcp-server/Dockerfile -t "${ECR_BASE}/smart-sugar-factory-mcp:latest" .
docker push "${ECR_BASE}/smart-sugar-factory-mcp:latest"

if [[ -n "${FRONTEND_BUCKET:-}" ]]; then
  echo "4) Building & syncing React frontend to S3..."
  VITE_API_BASE_URL="${VITE_API_BASE_URL:?Set VITE_API_BASE_URL}" npm run build --prefix frontend
  aws s3 sync frontend/dist "s3://${FRONTEND_BUCKET}" --delete
  if [[ -n "${CLOUDFRONT_DIST_ID:-}" ]]; then
    aws cloudfront create-invalidation --distribution-id "${CLOUDFRONT_DIST_ID}" --paths "/*"
  fi
fi

echo "Done! Trigger ECS service rolling update if needed:"
echo "  aws ecs update-service --cluster smart-sugar-factory-prod --service backend --force-new-deployment"
echo "  aws ecs update-service --cluster smart-sugar-factory-prod --service mcp-server --force-new-deployment"
