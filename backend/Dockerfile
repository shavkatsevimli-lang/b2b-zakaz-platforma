FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY backend ./backend

ENV NODE_ENV=production
ENV API_HOST=0.0.0.0
ENV API_PORT=4300
ENV PGLITE=true
ENV PGLITE_DATA_DIR=/data/pglite

VOLUME ["/data"]

EXPOSE 4300

CMD ["node", "backend/server.js"]
