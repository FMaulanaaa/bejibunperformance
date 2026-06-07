# Same base as the express (Bun) variant for a fair runtime comparison
FROM oven/bun:1-alpine

WORKDIR /app

# Install deps first for better layer caching; reproducible install from lockfile
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

# App source (chown so the non-root user can write storage/logs)
COPY --chown=bun:bun . .

# Run as the built-in non-root user (security, same as the other services)
USER bun

EXPOSE 3000

CMD ["bun", "start"]
