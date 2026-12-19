#!/bin/sh
set -eu

export OLLAMA_HOST="${OLLAMA_HOST:-127.0.0.1:11434}"
export OLLAMA_MODEL="${OLLAMA_MODEL:-qwen2.5:0.5b}"

ollama serve &
OLLAMA_PID=$!

echo "Waiting for local Ollama engine..."
i=0
until ollama list >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -ge 60 ]; then
    echo "Ollama did not start in time"
    exit 1
  fi
  sleep 2
done

echo "Preparing local model: $OLLAMA_MODEL"
ollama pull "$OLLAMA_MODEL"

node /app/server.js &
NODE_PID=$!

stop() {
  kill "$NODE_PID" "$OLLAMA_PID" 2>/dev/null || true
}
trap stop INT TERM

wait "$NODE_PID"
