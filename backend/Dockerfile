FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci
COPY backend/tsconfig.json ./
COPY backend/src ./src
COPY backend/test ./test
COPY backend/art-manifest.json ./
RUN npm run build && npm test
RUN npm prune --omit=dev

FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data WEB_DIR=/app/web ART_DIR=/art
WORKDIR /app
RUN mkdir /data /art && chown node:node /data /art
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist/src ./dist/src
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/art-manifest.json ./
COPY --chown=node:node web/AtaVision-82.0.0.0-Offline.html web/portal.html web/portal.js web/cloud82.js ./web/
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/api/v1/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "dist/src/server.js"]
