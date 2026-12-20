import { defineConfig } from "@playwright/test";
const channel =
  process.env.PW_CHANNEL === "bundled"
    ? null
    : process.env.PW_CHANNEL || "msedge";
const legacyPort = Number(process.env.E2E_LEGACY_PORT || 4321);
const server = (port, name) => ({
  command: "node server/index.js",
  url: `http://127.0.0.1:${port}/api/health`,
  reuseExistingServer: false,
  timeout: 20000,
  env: {
    PORT: String(port),
    HOST: "127.0.0.1",
    DB_PATH: `tests/.tmp/e2e-${name}.sqlite`,
    APP_ORIGIN: `http://127.0.0.1:${port}`,
    STATIC_DIR: process.env.E2E_STATIC_DIR || "dist",
  },
});
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 8000 },
  reporter: [
    ["list"],
    ["json", { outputFile: process.env.E2E_REPORT || "qa/e2e-results.json" }],
  ],
  use: {
    browserName: "chromium",
    ...(channel ? { channel } : {}),
    headless: true,
    actionTimeout: 10000,
    trace: "off",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "itp-listening",
      testMatch: "itp-listening.spec.js",
      use: { baseURL: "http://127.0.0.1:4331" },
    },
    {
      name: "ielts-listening",
      testMatch: "ielts-listening.spec.js",
      use: { baseURL: "http://127.0.0.1:4330" },
    },
    {
      name: "toeic-listening",
      testMatch: "toeic-listening.spec.js",
      use: { baseURL: "http://127.0.0.1:4329" },
    },
    {
      name: "listening",
      testMatch: "listening.spec.js",
      use: { baseURL: "http://127.0.0.1:4328" },
    },
    {
      name: "legacy",
      testMatch: "app.spec.js",
      use: { baseURL: `http://127.0.0.1:${legacyPort}` },
    },
    {
      name: "cohort",
      testMatch: "cohort.spec.js",
      use: { baseURL: "http://127.0.0.1:4332" },
    },
    {
      name: "exams",
      testMatch: "courses.spec.js",
      use: { baseURL: "http://127.0.0.1:4322" },
    },
    {
      name: "reviews",
      testMatch: "reviews.spec.js",
      use: { baseURL: "http://127.0.0.1:4327" },
    },
    {
      name: "words",
      testMatch: "word-completion.spec.js",
      use: { baseURL: "http://127.0.0.1:4326" },
    },
    {
      name: "itp",
      testMatch: "itp-units.spec.js",
      use: { baseURL: "http://127.0.0.1:4325" },
    },
    {
      name: "ielts",
      testMatch: "ielts-units.spec.js",
      use: { baseURL: "http://127.0.0.1:4324" },
    },
    {
      name: "evidence",
      testMatch: "evidence.spec.js",
      use: { baseURL: "http://127.0.0.1:4323" },
    },
    {
      name: "sinau-rebrand",
      testMatch: /sinau-rebrand\.spec\.js/,
      use: { baseURL: "http://127.0.0.1:4333" },
    },
  ],
  webServer: [
    server(4331, "itp-listening"),
    server(4330, "ielts-listening-v10"),
    server(4329, "toeic-listening-v9"),
    server(4328, "listening-v8"),
    server(legacyPort, "legacy-v2"),
    server(4322, "exams-v2"),
    server(4332, "cohort"),
    server(4323, "evidence-v3"),
    server(4324, "ielts-v4"),
    server(4325, "itp-v5"),
    server(4326, "words-v6"),
    server(4333, "sinau-rebrand"),
    {
      ...server(4327, "reviews-v7"),
      command: "node tests/fixtures/review-server.mjs",
    },
  ],
});
