FROM node:22-alpine

WORKDIR /app

# Install deps first for better layer caching; reproducible install from lockfile
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# App source
COPY server.js ./

# Run as the built-in non-root user (security)
USER node

EXPOSE 3000

CMD ["node", "server.js"]
