FROM node:22-alpine
WORKDIR /app
COPY package.json server.mjs index.html ./
RUN npm install --omit=dev --no-audit --no-fund
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node","server.mjs"]
