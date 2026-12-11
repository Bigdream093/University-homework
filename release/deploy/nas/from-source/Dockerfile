FROM node:24-bookworm-slim AS web-builder
WORKDIR /build/source
COPY source/package.json source/package-lock.json ./
COPY source/_app/web/package.json ./_app/web/package.json
COPY source/_app/server/package.json ./_app/server/package.json
RUN npm ci --workspace university-homework-web --include-workspace-root=false --no-audit
COPY source/ ./
COPY docs/help/ /build/docs/help/
COPY release/deploy/build-info.cjs /build/release/deploy/build-info.cjs
COPY release/deploy/nas/from-source/Dockerfile /build/release/deploy/nas/from-source/Dockerfile
RUN npm run check:shared-boundary \
    && npm run build --workspace university-homework-web \
    && npm run build:info
RUN set -e; mkdir -p /tmp/runtime; \
    for directory in 00*/server _shared/server _app/server/src _app/server/scripts; do \
      cp -r --parents "$directory" /tmp/runtime/; \
    done

FROM node:24-bookworm AS server-deps
WORKDIR /deps
RUN command -v python3 && command -v make && command -v g++
COPY source/package.json source/package-lock.json ./
COPY source/_app/web/package.json ./_app/web/package.json
COPY source/_app/server/package.json ./_app/server/package.json
RUN npm ci --workspace university-homework-server --include-workspace-root=false --omit=dev --no-audit
RUN node -e "const Database = require('better-sqlite3'); const db = new Database(':memory:'); db.close()"

FROM node:24-bookworm-slim
WORKDIR /app/source
COPY --from=server-deps /deps/node_modules ./node_modules
COPY source/package.json ./package.json
COPY source/_app/server/package.json ./_app/server/package.json
COPY --from=web-builder /tmp/runtime/ ./
COPY --from=web-builder /build/source/_app/server/build-info.json ./_app/server/build-info.json
COPY --from=web-builder /build/source/_app/web/dist ./_app/web/dist
WORKDIR /app/source/_app/server
RUN mkdir -p /app/data /app/uploads
ENV NODE_ENV=production PORT=12345 DATA_DIR=/app/data UPLOAD_DIR=/app/uploads TZ=Asia/Shanghai
EXPOSE 12345
CMD ["node", "src/server.js"]
