# syntax=docker/dockerfile:1
FROM node:26-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV HUSKY=0
WORKDIR /app
RUN --mount=type=secret,id=registry_ca \
    if [ -f /run/secrets/registry_ca ]; then \
      export NODE_EXTRA_CA_CERTS=/run/secrets/registry_ca SSL_CERT_FILE=/run/secrets/registry_ca; \
    fi; \
    npm install --global pnpm@12.16.1 --fetch-timeout=60000 --fetch-retries=1

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY .husky/install.mjs ./.husky/install.mjs
RUN --mount=type=secret,id=registry_ca \
    if [ -f /run/secrets/registry_ca ]; then \
      export NODE_EXTRA_CA_CERTS=/run/secrets/registry_ca SSL_CERT_FILE=/run/secrets/registry_ca; \
    fi; \
    pnpm install --frozen-lockfile
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN pnpm run build

FROM base AS production-dependencies
ENV NODE_ENV=production
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY .husky/install.mjs ./.husky/install.mjs
RUN --mount=type=secret,id=registry_ca \
    if [ -f /run/secrets/registry_ca ]; then \
      export NODE_EXTRA_CA_CERTS=/run/secrets/registry_ca SSL_CERT_FILE=/run/secrets/registry_ca; \
    fi; \
    pnpm install --prod --frozen-lockfile

FROM node:26-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./package.json
USER node
EXPOSE 3000
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["node", "--input-type=module", "-e", "const port=process.env.APP_PORT||3000; const prefix=process.env.APP_API_PREFIX||'api/v1'; fetch('http://127.0.0.1:'+port+'/'+prefix+'/health/live',{signal:AbortSignal.timeout(3000)}).then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})"]
CMD ["node", "dist/main.js"]
