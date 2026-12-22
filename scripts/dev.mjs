import { spawn } from "node:child_process";
import { existsSync, readdirSync, unwatchFile, watchFile } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (typeof process.loadEnvFile === "function" && existsSync(".env")) {
  try {
    process.loadEnvFile(".env");
  } catch (error) {
    console.warn("Gagal memuat .env:", error.message);
  }
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverDir = path.join(root, "server");

let stopping = false;
let server = null;
let restartQueued = false;
let restartTimer = null;

function startServer() {
  server = spawn(process.execPath, ["server/index.js"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PORT: "3344" },
  });
  server.on("error", (e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
  server.on("exit", () => {
    server = null;
    if (!stopping && restartQueued) {
      restartQueued = false;
      startServer();
    }
  });
}

function scheduleRestart() {
  if (stopping) return;
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (!server) {
      startServer();
      return;
    }
    restartQueued = true;
    const current = server;
    current.kill("SIGTERM");
    setTimeout(() => {
      if (server === current) current.kill("SIGKILL");
    }, 1000);
  }, 100);
}

const vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js"], {
  cwd: root,
  stdio: "inherit",
});
vite.on("error", (e) => {
  console.error(e.message);
  process.exitCode = 1;
});

startServer();

// Poll server files instead of using `node --watch`: recursive/directory
// fs.watch calls return EMFILE on this host, while stat polling is reliable.
const serverFiles = readdirSync(serverDir)
  .filter((name) => name.endsWith(".js"))
  .map((name) => path.join(serverDir, name));

for (const file of serverFiles) {
  watchFile(file, { interval: 300 }, (curr, prev) => {
    if (curr.mtimeMs === prev.mtimeMs && curr.size === prev.size) return;
    scheduleRestart();
  });
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    stopping = true;
    clearTimeout(restartTimer);
    serverFiles.forEach((file) => unwatchFile(file));
    [server, vite].filter(Boolean).forEach((c) => c.kill());
    process.exit();
  });
}
