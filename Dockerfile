FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build:css \
    && npm run dashboard:build \
    && npm prune --omit=dev

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production \
    PORT=3100

WORKDIR /app

COPY --from=build --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/backend ./backend
COPY --from=build --chown=node:node /app/frontend ./frontend

RUN mkdir -p \
      /app/uploads/conference-documents \
      /app/frontend/public/uploads/conference-speakers \
      /app/frontend/public/uploads/conference-backgrounds \
      /app/frontend/public/uploads/avatars \
    && chown -R node:node /app/uploads /app/frontend/public/uploads

USER node

EXPOSE 3100

CMD ["node", "backend/server.js"]
