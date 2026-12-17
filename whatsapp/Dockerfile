FROM node:22-slim
WORKDIR /app/whatsapp
COPY compartido /app/compartido
COPY whatsapp/package*.json ./
RUN npm ci --omit=dev
COPY whatsapp/src ./src
VOLUME /app/whatsapp/sesiones
CMD ["node", "src/index.js"]
