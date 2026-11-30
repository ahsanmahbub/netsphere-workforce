FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node . .
RUN mkdir -p /var/lib/workforce && chown node:node /var/lib/workforce /app
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/var/lib/workforce
VOLUME /var/lib/workforce
EXPOSE 3000
CMD ["node","scripts/local.mjs"]
