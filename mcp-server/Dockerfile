# Build stage
FROM node:22-alpine AS builder
WORKDIR /app

COPY database/prisma ./database/prisma
COPY mcp-server/package*.json ./mcp-server/

WORKDIR /app/mcp-server
RUN npm ci
RUN npx prisma generate --schema=../database/prisma/schema.prisma

COPY mcp-server/tsconfig.json ./
COPY mcp-server/src ./src
RUN npm run build

RUN npm prune --omit=dev && npx prisma generate --schema=../database/prisma/schema.prisma

# Runtime stage
FROM node:22-alpine AS runner
WORKDIR /app/mcp-server
ENV NODE_ENV=production
ENV TZ=Asia/Kolkata

RUN apk add --no-cache tzdata wget && \
    addgroup -S mcp && adduser -S mcp -G mcp

COPY --from=builder /app/database/prisma /app/database/prisma
COPY --from=builder /app/mcp-server/node_modules ./node_modules
COPY --from=builder /app/mcp-server/dist ./dist
COPY --from=builder /app/mcp-server/package.json ./package.json

USER mcp
EXPOSE 3002

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3002/health || exit 1

CMD ["node", "dist/server.js"]
