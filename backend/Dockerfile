# Build stage
FROM node:22-alpine AS builder
WORKDIR /app

# Copy shared Prisma schema and backend manifests
COPY database/prisma ./database/prisma
COPY backend/package*.json ./backend/

WORKDIR /app/backend
RUN npm ci

# Generate Prisma Client from shared schema
RUN npx prisma generate --schema=../database/prisma/schema.prisma

# Copy source and compile TypeScript
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build

# Prune devDependencies for lean production image
RUN npm prune --omit=dev && npx prisma generate --schema=../database/prisma/schema.prisma

# Runtime stage
FROM node:22-alpine AS runner
WORKDIR /app/backend
ENV NODE_ENV=production
ENV TZ=Asia/Kolkata

RUN apk add --no-cache tzdata wget && \
    addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /app/database/prisma /app/database/prisma
COPY --from=builder /app/backend/node_modules ./node_modules
COPY --from=builder /app/backend/dist ./dist
COPY --from=builder /app/backend/package.json ./package.json

USER appuser
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3001/api/health || exit 1

CMD ["node", "dist/server.js"]
