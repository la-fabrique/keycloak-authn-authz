FROM node:20-alpine AS builder
WORKDIR /app
# Copy root workspace manifests (lockfile lives here)
COPY package.json package-lock.json ./
# Copy workspace package manifest
COPY packages/api/package.json ./packages/api/
RUN npm ci --workspace=packages/api
COPY packages/api/tsconfig.json ./packages/api/
COPY packages/api/src/ ./packages/api/src/
WORKDIR /app/packages/api
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/api/package.json ./packages/api/
RUN npm ci --workspace=packages/api --omit=dev
COPY --from=builder /app/packages/api/dist ./packages/api/dist
WORKDIR /app/packages/api
EXPOSE 3000
CMD ["node", "dist/index.js"]
