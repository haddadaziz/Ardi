FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Applies the migrations, then stops
FROM build AS migrate
CMD ["npx", "prisma", "migrate", "deploy"]

# Fills the demonstration farm, then stops. The image of the API does not contain it
FROM build AS demo
RUN npx tsc -p tsconfig.demo.json
CMD ["node", "dist-demo/demo/main.js"]

# Installed apart from the build: "npm prune" can take many minutes on some machines
FROM node:24-alpine AS production-dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]
