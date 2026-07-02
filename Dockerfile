FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable

# Install all deps (incl. dev) for the TypeScript build, using the lockfile.
# pnpm-workspace.yaml carries the onlyBuiltDependencies allowlist (esbuild).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src
RUN pnpm build

# Drop dev dependencies so the runtime image only carries what it needs.
RUN pnpm prune --prod

FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# State is in-memory, so there is no volume to mount.
EXPOSE 3000

CMD ["node", "dist/index.js"]
