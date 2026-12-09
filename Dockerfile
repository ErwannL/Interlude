# syntax=docker/dockerfile:1

# --- Build : front (Vite) + serveur (tsc) ---
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# URL d'Orqea du lien de la page « Interlude s'ouvre depuis Orqea » (variable de build du front).
ARG VITE_ORQEA_APP_URL=
ENV VITE_ORQEA_APP_URL=$VITE_ORQEA_APP_URL
RUN npm run build && npm run build:server
# Ne garde que les dépendances d'exécution (zod).
RUN npm prune --omit=dev

# --- Runtime ---
FROM node:22-slim
ENV NODE_ENV=production \
    LISTEN_PORT=8787 \
    DB_PATH=/data/interlude.db \
    STATIC_DIR=/app/dist
WORKDIR /app
COPY --from=build --chown=root:root /app/node_modules ./node_modules
COPY --from=build --chown=root:root /app/dist ./dist
COPY --from=build --chown=root:root /app/dist-server ./dist-server
COPY --from=build --chown=root:root /app/package.json ./package.json
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8787/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "dist-server/server/src/index.js"]
