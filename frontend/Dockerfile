# syntax=docker/dockerfile:1.6

# ---- deps: install everything (incl. dev deps needed for `next build`) ----
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
# Prefer clean install when the lockfile exists; fall back gracefully.
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# ---- build: produce the .next production bundle ----
FROM node:20-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next.js bakes NEXT_PUBLIC_* into the bundle at build time. The GitHub Actions
# deploy workflow passes these in as --build-arg so the compiled JS points at
# the production API/WS host instead of localhost.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SOCKET_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_SOCKET_URL=${NEXT_PUBLIC_SOCKET_URL}
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# ---- runtime: minimal image serving `next start` ----
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Copy only what `next start` needs: the built .next dir, public assets,
# node_modules, and package.json (for the "start" script).
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json

EXPOSE 3000
CMD ["npm", "start"]
