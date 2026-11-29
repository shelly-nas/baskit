# Baskit web app (React): build with Vite, serve with nginx.

# ---- Build ----
FROM node:22-alpine AS build
WORKDIR /client
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- Serve ----
FROM nginx:1.27-alpine

# Upstreams (overridable at runtime): the supermarket-scraper API and the Baskit server.
ENV DISCOUNT_API_UPSTREAM=http://supermarket-scraper-api:3001
ENV BASKIT_API_UPSTREAM=http://server:3000

COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --chmod=755 deploy/05-discount-upstream.envsh /docker-entrypoint.d/05-discount-upstream.envsh
COPY --from=build /client/dist /usr/share/nginx/html

EXPOSE 80
