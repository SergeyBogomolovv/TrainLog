FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependencies
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-fund --no-audit

FROM dependencies AS build
COPY . .
RUN BETTER_AUTH_SECRET="$(openssl rand -hex 32)" BETTER_AUTH_URL=http://localhost:3000 npm run build

# Ship only the locked Prisma CLI and its dependencies to small hosts.
FROM base AS migrations
COPY package.json package-lock.json ./
RUN node -e "const p=require('./package.json'); p.dependencies={prisma:p.devDependencies.prisma}; delete p.devDependencies; require('fs').writeFileSync('package.json',JSON.stringify(p))" \
    && npm ci --no-fund --no-audit && npm cache clean --force
COPY prisma ./prisma
USER node

FROM base AS app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 PHOTO_DIR=/app/photos
RUN mkdir -p /app/photos && chown node:node /app/photos
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
USER node
EXPOSE 3000
CMD ["node","server.js"]
