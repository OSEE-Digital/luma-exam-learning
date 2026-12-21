import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
test(
  "a candidate static directory is served without replacing the existing live bundle",
  { timeout: 15000 },
  async () => {
    const dir = resolve(`tests/.tmp/static-${randomUUID()}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      resolve(dir, "index.html"),
      "<!doctype html><title>owned static fixture</title><main>candidate-static-marker</main>",
    );
    const reservation = createServer();
    reservation.listen(0, "127.0.0.1");
    await once(reservation, "listening");
    const port = reservation.address().port;
    await new Promise((r) => reservation.close(r));
    const child = spawn(process.execPath, ["server/index.js"], {
      env: {
        ...process.env,
        PORT: String(port),
        HOST: "127.0.0.1",
        APP_ORIGIN: `http://127.0.0.1:${port}`,
        DB_PATH: resolve(dir, "fixture.sqlite"),
        STATIC_DIR: dir,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let logs = "";
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("fixture readiness timeout: " + logs)),
          7000,
        );
        child.stdout.on("data", (b) => {
          logs += b;
          if (logs.includes("Sinau ready:")) {
            clearTimeout(timer);
            resolve();
          }
        });
        child.stderr.on("data", (b) => {
          logs += b;
        });
        child.once("exit", (code) => {
          clearTimeout(timer);
          reject(new Error("fixture exited: " + code + " " + logs));
        });
        child.once("error", reject);
      });
      const response = await fetch(`http://127.0.0.1:${port}`);
      assert.equal(response.status, 200);
      assert.match(await response.text(), /candidate-static-marker/);
    } finally {
      if (child.exitCode === null) {
        const exited = once(child, "exit");
        child.kill();
        await exited;
      }
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
