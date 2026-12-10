# Packages an app that is already built. Build it first, with the path it is
# served under (on Extend, /ext-<namespace>-<app name>):
#   BASE_PATH=/ext-<namespace>-<app name> npm run build
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY build ./build
EXPOSE 8000
CMD ["npm", "start"]
