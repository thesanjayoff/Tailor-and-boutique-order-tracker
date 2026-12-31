FROM node:22-alpine
WORKDIR /app
COPY server/index.mjs ./server/index.mjs
ENV NODE_ENV=production
ENV PORT=8787
ENV DATA_DIR=/data
RUN mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8787/health || exit 1
CMD ["node", "server/index.mjs"]
