# Nexus OS — Production Dockerfile (multi-stage)
# Real deployment artifact: builds the Next.js production server and runs
# `next start` behind the container runtime.

# ---- Builder stage ----
FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- Runtime stage ----
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Production runtime dependencies (from the same lockfile)
COPY --from=builder /app/package.json /app/package.json
RUN npm ci --omit=dev --no-audit --no-fund

COPY --from=builder /app/.next /app/.next
COPY --from=builder /app/public /app/public
COPY --from=builder /app/next.config.js /app/next.config.js

EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
