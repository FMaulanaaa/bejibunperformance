FROM oven/bun:1-alpine

WORKDIR /app

# Install deps first for better layer caching; reproducible install from lockfile
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

# App source
COPY server.js ./

# Run as the built-in non-root user (security)
USER bun

EXPOSE 3000

CMD ["bun", "server.js"]
