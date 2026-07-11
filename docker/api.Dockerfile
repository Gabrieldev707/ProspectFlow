FROM node:24-alpine

WORKDIR /app

RUN corepack enable

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/database/package.json packages/database/
COPY packages/config/package.json packages/config/
COPY packages/ai/package.json packages/ai/

RUN pnpm install --frozen-lockfile

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/api ./apps/api

RUN pnpm --filter @prospectflow/database generate

EXPOSE 3333

CMD ["sh", "-c", "pnpm --filter @prospectflow/database migrate:deploy && pnpm --filter @prospectflow/database seed && pnpm --filter @prospectflow/api start"]