# Dockerfile Backend (Express + Prisma 7 + PostgreSQL)
# Build: docker build -t audit-pro-backend ./backend

# Base image dipin ke digest supaya build selalu sama.
FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070

LABEL org.opencontainers.image.title="audit-pro-backend" \
      org.opencontainers.image.description="API backend aplikasi audit checklist" \
      org.opencontainers.image.version="1.0.0" \
      org.opencontainers.image.licenses="ISC"

# openssl dibutuhkan Prisma, ca-certificates untuk HTTPS (Gemini, SparkPay)
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production

# Salin schema dan config Prisma dulu karena postinstall menjalankan prisma generate
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma7.config.ts ./
RUN npm ci

COPY . .

# Generate Prisma Client saat build, lalu buang devDependencies
RUN npx prisma generate \
    && npm prune --omit=dev \
    && npm cache clean --force

USER node
EXPOSE 5000

CMD ["node", "index.js"]
