# One image per game: build with --build-arg GAME=kepler-drift or GAME=kepler-apex.
# Context is the repository root. Dokploy builds it on push to main (asteroid.moone.dev, racing.moone.dev).
FROM node:24-alpine AS build
ARG GAME
WORKDIR /src
COPY games/${GAME}/package.json games/${GAME}/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY games/${GAME}/ ./
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY deploy/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
