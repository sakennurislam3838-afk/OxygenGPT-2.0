FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL https://ollama.com/install.sh | sh

WORKDIR /app
COPY package.json ./
COPY server.js ./
COPY public ./public
COPY start.sh ./
RUN chmod +x /app/start.sh

ENV NODE_ENV=production
ENV PORT=10000
ENV OLLAMA_HOST=127.0.0.1:11434
ENV OLLAMA_MODEL=qwen2.5:0.5b
EXPOSE 10000

CMD ["/app/start.sh"]
