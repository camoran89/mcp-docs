# Multi-stage Dockerfile for MCP Docs Generator
# Builds TypeScript app - MkDocs will be installed on-demand at runtime

# ============================================
# Stage 1: Build TypeScript application
# ============================================
FROM node:20-alpine AS builder

WORKDIR /build

# Copy package files
COPY package*.json ./
COPY tsconfig*.json ./

# Install all dependencies (including dev dependencies for build)
RUN npm install && npm cache clean --force

# Copy source code
COPY src ./src

# Build TypeScript to JavaScript
RUN npm run build

# ============================================
# Stage 2: Production runtime
# ============================================
FROM node:20-alpine AS runtime

# Install minimal dependencies (Python + pip for on-demand MkDocs installation)
RUN apk add --no-cache python3 py3-pip bash \
    && rm -rf /var/cache/apk/*

WORKDIR /app

# Copy package files and install production dependencies only
COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts && npm cache clean --force

# Copy compiled JavaScript from builder stage
COPY --from=builder /build/dist ./dist

# Copy rules directory (will be overridden by ConfigMap in Kubernetes)
COPY rules ./rules

# Set ownership to node user
RUN chown -R node:node /app

# Create directories for logs and metrics
RUN mkdir -p /var/log/mcp \
    && chown -R node:node /var/log/mcp \
    && chmod -R 755 /var/log/mcp

# Environment variables (defaults, can be overridden)
ENV NODE_ENV=production \
    MCP_HOST=0.0.0.0 \
    MCP_PORT=8000 \
    RULES_DIR=/app/rules \
    AGENTS_PATH=/app/rules/AGENTS.md \
    METRICS_PATH=/var/log/mcp/metrics.jsonl

# Expose MCP server port
EXPOSE 8000

# Run as non-root user for security
USER node

# Start the MCP server
CMD ["node", "dist/presentation/mcp/server.js"]
