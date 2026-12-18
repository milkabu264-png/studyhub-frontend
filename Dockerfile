# Сборка frontend и раздача через nginx (п. 2.3: всё приложение поднимается через docker compose up).

# ---------- 1. сборка ----------
FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.ts tsconfig*.json ./
COPY src/ ./src/
COPY public/ ./public/

# VITE_* доступны браузеру. Здесь только публичный путь к API.
ENV VITE_API_URL=/api

RUN npm run build

# ---------- 2. раздача ----------
FROM nginx:1.27-alpine

# куда nginx отправляет запросы /api — имя сервиса backend в docker-compose
ENV BACKEND_URL=http://backend:8080

COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/health || exit 1
