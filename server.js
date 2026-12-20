const express = require("express");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

// Health check for Render. The website itself is served below.
app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", service: "OxygenGPT" });
});

// Serve the actual PWA instead of the old JSON status message.
app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Only expose the frontend assets required by the browser.
const publicAssets = new Set([
  "app.js",
  "styles.css",
  "sw.js",
  "manifest.webmanifest",
  "icon.svg"
]);

app.get("/:asset", (req, res, next) => {
  if (!publicAssets.has(req.params.asset)) return next();
  res.sendFile(path.join(__dirname, req.params.asset));
});

app.use((_req, res) => {
  res.status(404).send("OxygenGPT: page not found");
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`OxygenGPT 2.0 listening on port ${PORT}`);
});
