const express = require("express");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable("x-powered-by");
app.use(express.json({ limit: "12mb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", app: "Bloom Q1 MoE", model_ready: false });
});

app.get("/api/status", (_req, res) => {
  res.json({ app: "Bloom Q1 MoE", model: "bloom-q1-moe", model_ready: false });
});

// Deliberately no external-model fallback. Connect the trained Bloom Q1 MoE
// inference runtime here once model weights and tokenizer are available.
app.post("/api/chat", (_req, res) => {
  res.status(503).json({
    error: "Bloom Q1 MoE ещё не обучена и не подключена. Интерфейс уже готов."
  });
});

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Bloom Q1 MoE interface listening on", PORT);
});
