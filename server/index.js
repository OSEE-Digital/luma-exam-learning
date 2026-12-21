import express from "express";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { createApp } from "./app.js";
const port = Number(process.env.PORT || 3344),
  host = process.env.HOST || "127.0.0.1";
const ctx = createApp({ dbPath: process.env.DB_PATH || "data/luma.sqlite" });
const dist = resolve(process.env.STATIC_DIR || "dist");
if (!existsSync(resolve(dist, "index.html")))
  throw new Error("Build frontend dulu: npm run build");
ctx.app.use("/api", (_req, res) =>
  res.status(404).json({ error: "Endpoint tidak ditemukan." }),
);
ctx.app.use(express.static(dist, { index: "index.html", dotfiles: "deny" }));
ctx.app.use((_req, res) =>
  res.sendFile("index.html", { root: dist, dotfiles: "deny" }),
);
const server = ctx.app.listen(port, host, () =>
  console.log(`Sinau ready: http://${host}:${port}`),
);
let stopping = false;
function close() {
  if (stopping) return;
  stopping = true;
  server.close(() => {
    ctx.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGTERM", close);
process.on("SIGINT", close);
