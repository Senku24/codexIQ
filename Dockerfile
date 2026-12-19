FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY . .
ARG SITE_URL=http://localhost:3000
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_API_URL=/api INTERNAL_API_URL=http://api:4000 NEXT_PUBLIC_SITE_URL=$SITE_URL
RUN npm run db:generate && npm test && npm run build
ENV NODE_ENV=production
USER node
FROM build AS api
ENV API_HOST=0.0.0.0 CLONES_DIR=/tmp/clones
CMD ["sh","-c","node_modules/.bin/prisma migrate deploy --schema apps/api/prisma/schema.prisma && exec node apps/api/dist/index.js"]
FROM build AS web
CMD ["node","node_modules/next/dist/bin/next","start","apps/web","-H","0.0.0.0","-p","3000"]
