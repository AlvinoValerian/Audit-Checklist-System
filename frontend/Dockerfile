# Dockerfile Frontend (Next.js 16)
# Build: docker build -t audit-pro-frontend ./frontend

# Base image dipin ke digest supaya build selalu sama.
FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---------- Install dependencies ----------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---------- Build aplikasi ----------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Variabel NEXT_PUBLIC_* harus ada saat build karena ditulis ke bundle browser
ARG NEXT_PUBLIC_CARTO_API_KEY=""
ARG NEXT_PUBLIC_API_URL=""
ENV NEXT_PUBLIC_CARTO_API_KEY=$NEXT_PUBLIC_CARTO_API_KEY
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# URL backend untuk proxy /api (rewrites di next.config.ts)
ARG BACKEND_INTERNAL_URL="http://127.0.0.1:5000"
ENV BACKEND_INTERNAL_URL=$BACKEND_INTERNAL_URL

RUN npm run build

# ---------- Runtime ----------
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

LABEL org.opencontainers.image.title="audit-pro-frontend" \
      org.opencontainers.image.description="Web frontend aplikasi audit checklist" \
      org.opencontainers.image.version="0.1.0"

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/package-lock.json ./package-lock.json
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules

# Hapus devDependencies agar image lebih kecil
RUN npm prune --omit=dev && npm cache clean --force && chown -R node:node /app

USER node
EXPOSE 3000

CMD ["npm", "start"]
