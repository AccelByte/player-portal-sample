FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Path the app is served under. On Extend it's /ext-<namespace>-<app name>.
ARG BASE_PATH=/
ENV BASE_PATH=$BASE_PATH
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /app
ARG BASE_PATH=/
ENV NODE_ENV=production PORT=8000 BASE_PATH=$BASE_PATH
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
EXPOSE 8000
CMD ["npm", "start"]
