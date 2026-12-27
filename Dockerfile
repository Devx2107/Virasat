FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY server.mjs store.mjs ./
COPY auth ./auth
COPY public ./public

RUN mkdir -p /app/data && chown -R node:node /app
USER node

ENV NODE_ENV=production
ENV PORT=8784
ENV HOST=0.0.0.0
ENV TRUST_PROXY=true
ENV ALLOW_RUNTIME_KEY_EDIT=false

EXPOSE 8784
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health >/dev/null || exit 1

CMD ["node", "server.mjs"]
