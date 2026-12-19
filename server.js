const express = require("express");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.status(200).json({
    name: "OxygenGPT",
    version: "2.0.0",
    status: "online",
    message: "OxygenGPT server is running. AI engine is not connected yet."
  });
});

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`OxygenGPT 2.0 listening on port ${PORT}`);
});
