FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node server.mjs ./
RUN mkdir -p /data/releases && chown node:node /data/releases
USER node
ENV NODE_ENV=production BIND_HOST=0.0.0.0 PORT=8080 RELEASE_DIR=/data/releases
EXPOSE 8080
CMD ["node", "server.mjs"]
