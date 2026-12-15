import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const DB = "tests/.tmp/e2e-cohort.sqlite";

function promote(email, role) {
  const db = new DatabaseSync(DB);
  try {
    db.exec("PRAGMA busy_timeout=5000;");
    db.prepare("UPDATE users SET role=? WHERE email=?").run(role, email);
  } finally {
    db.close();
  }
}

async function registerApi(page, name) {
  const email = `cohort-${randomUUID()}@example.test`;
  const password = `Synthetic-${randomUUID()}!`;
  const r = await page.request.post("/api/auth/register", {
    data: { name, email, password },
  });
  expect(r.status(), await r.text()).toBe(201);
  return { name, email, password };
}

test("student role: roadmap, vouchers and bank are gated to cycle enrollment", async ({
  page,
}) => {
  await registerApi(page, "Cohort Student");
  await page.goto("/#/roadmap");
  await expect(
    page.getByRole("heading", { name: "Belum ada cycle" }),
  ).toBeVisible();
  await page.goto("/#/vouchers");
  await expect(page.getByText(/terdaftar di cycle/i)).toBeVisible();
  await page.goto("/#/bank");
  await expect(page.getByText(/terdaftar di cycle/i)).toBeVisible();
});

test("admin role: lands on the admin console and can manage cycles", async ({
  page,
}) => {
  const admin = await registerApi(page, "Cohort Admin");
  promote(admin.email, "admin");
  await page.goto("/#/admin");
  await expect(page.getByText("KONSOL ADMIN")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Pengguna", exact: true }),
  ).toBeVisible();
  const created = await page.request.post("/api/admin/cycles", { data: {} });
  expect(created.status()).toBe(201);
  const list = await page.request.get("/api/admin/cycles");
  expect((await list.json()).cycles.length).toBeGreaterThan(0);
});

test("teacher role: lands on the teacher dashboard", async ({ page }) => {
  const teacher = await registerApi(page, "Cohort Teacher");
  promote(teacher.email, "guru");
  await page.goto("/#/teacher");
  await expect(page.getByText("DASHBOARD GURU")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Pantauan" })).toBeVisible();
  await expect(page.getByText(/Belum ada murid/i)).toBeVisible();
});
