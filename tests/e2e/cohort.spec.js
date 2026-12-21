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

test("task 1 e2e: student & teacher profile avatars, 10-20q Quizizz quiz, and Guru/Admin WA live chat", async ({
  page,
  browser,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const tag = randomUUID().slice(0, 5);
  const teacherName = `Miss Rina ${tag}`;
  const studentName = `Dina ${tag}`;

  // 1. Seed a guru + bank questions via DB
  const teacher = await registerApi(page, `Ibu Rina ${tag}`);
  promote(teacher.email, "guru");

  const db = new DatabaseSync(DB);
  try {
    db.exec("PRAGMA busy_timeout=5000;");
    const existing = db
      .prepare("SELECT COUNT(*) AS n FROM question_bank")
      .get().n;
    if (existing < 15) {
      const ins = db.prepare(
        "INSERT INTO question_bank(id,subject,payload,created_at) VALUES(?,?,?,?)",
      );
      for (let i = 0; i < 15; i++) {
        ins.run(
          randomUUID(),
          i < 10 ? "structure" : "reading",
          JSON.stringify({
            kind: "choice",
            prompt: `E2E Quiz Soal #${i + 1}: Choose the best answer.`,
            options: [
              "Correct Option",
              "Distractor B",
              "Distractor C",
              "Distractor D",
            ],
            accepted: ["Correct Option"],
            explanation: `Pembahasan soal ${i + 1}.`,
          }),
          Date.now(),
        );
      }
    }
  } finally {
    db.close();
  }

  // Teacher updates own nickname & avatar on standalone ProfileEdit
  await page.goto("/#/profile-edit");
  await expect(
    page.getByRole("heading", { name: "Ubah profil" }),
  ).toBeVisible();
  await page.getByLabel("Nama panggilan").fill(teacherName);
  await page.getByRole("button", { name: "Pilih avatar Burung Hantu" }).click();
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page.getByText("Perubahan tersimpan.")).toBeVisible();

  // 2. Fresh student context for full UI flow
  const studentCtx = await browser.newContext({
    baseURL: "http://127.0.0.1:4332",
  });
  const studentPage = await studentCtx.newPage();
  studentPage.on("pageerror", (e) => errors.push(e.message));
  try {
    await registerApi(studentPage, `DinaAwal ${tag}`);

    // Student updates nickname + inline avatar character on Profile page
    await studentPage.goto("/#/profile");
    await expect(
      studentPage.getByRole("heading", { name: "Profil belajarmu" }),
    ).toBeVisible();
    await studentPage.getByLabel("Nama panggilan").fill(studentName);
    await studentPage
      .getByRole("button", { name: "Pilih avatar Rubah" })
      .click();
    await studentPage.getByRole("button", { name: "SIMPAN PERUBAHAN" }).click();
    await expect(studentPage.getByText("Profil tersimpan.")).toBeVisible();
    await studentPage.reload();
    await expect(studentPage.getByLabel("Nama panggilan")).toHaveValue(
      studentName,
    );
    await expect(
      studentPage.getByRole("button", { name: "Pilih avatar Rubah" }),
    ).toHaveAttribute("aria-pressed", "true");

    // Student opens Quizizz-style Quiz (10-20 questions) via sidebar link
    await studentPage.getByRole("link", { name: "Kuis", exact: true }).click();
    await expect(
      studentPage.getByRole("heading", { name: /Belajar soal lebih seru/i }),
    ).toBeVisible();
    await studentPage
      .getByRole("button", { name: "10 Soal", exact: true })
      .click();
    await studentPage
      .getByRole("button", { name: /MULAI KUIS \(10 SOAL\)/i })
      .click();
    await expect(studentPage.getByText("0/10 tuntas")).toBeVisible();

    // Use 50:50 power-up and answer first question
    await studentPage.getByRole("button", { name: /50:50/i }).click();
    await expect(
      studentPage.getByRole("button", { name: /50:50 \(Terpakai\)/i }),
    ).toBeDisabled();
    await studentPage.getByRole("button", { name: /Correct Option/i }).click();
    await expect(studentPage.getByText(/Benar! Mantap!/i)).toBeVisible();
    await expect(studentPage.getByText("+100 poin")).toBeVisible();

    // Verify 320px mobile zero overflow inside Quiz Arena
    await studentPage.setViewportSize({ width: 320, height: 844 });
    expect(
      await studentPage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await studentPage.setViewportSize({ width: 1280, height: 800 });

    // Exit quiz and open Live Chat popup (Guru selectable even when unassigned + Admin WA bridge)
    await studentPage.getByRole("button", { name: "Keluar" }).click();
    await studentPage.getByRole("button", { name: /Bantuan/i }).click();
    const chatDialog = studentPage.getByRole("dialog", { name: "Bantuan" });
    await expect(chatDialog).toBeVisible();

    // Check Admin tab exposes WA 0821-4009988 bridge link
    await chatDialog.getByRole("button", { name: "Admin (WA)" }).click();
    const waLink = chatDialog.getByRole("link", { name: /WA/i });
    await expect(waLink).toHaveAttribute(
      "href",
      /https:\/\/wa\.me\/628214009988/,
    );

    // Switch to Guru tab, select Miss Rina, and send a message
    await chatDialog.getByRole("button", { name: "Guru", exact: true }).click();
    await chatDialog.locator("select").selectOption({ label: teacherName });
    await chatDialog
      .getByPlaceholder(/pertanyaan materi/i)
      .fill("Halo Miss Rina, mau tanya Structure");
    await chatDialog.getByRole("button", { name: "KIRIM PESAN" }).click();
    await expect(
      chatDialog.getByText("Halo Miss Rina, mau tanya Structure"),
    ).toBeVisible();

    // Teacher opens Teacher dashboard Support Inbox & replies to student
    await page.goto("/#/teacher");
    await expect(
      page.getByRole("heading", { name: `Halo, ${teacherName}` }),
    ).toBeVisible();
    await page.getByRole("tab", { name: /Bantuan/i }).click();
    await expect(page.getByText(studentName).first()).toBeVisible();
    await page.getByText(studentName).first().click();
    await expect(
      page.getByText("Halo Miss Rina, mau tanya Structure").last(),
    ).toBeVisible();
    await page
      .getByPlaceholder(/Tulis balasan untuk murid/i)
      .fill("Siap Dina, mari kita bahas!");
    await page.getByRole("button", { name: "KIRIM BALASAN" }).click();
    await expect(
      page.getByText("Siap Dina, mari kita bahas!").last(),
    ).toBeVisible();

    // Student sees Guru's reply inside popup
    await expect(
      chatDialog.getByText("Siap Dina, mari kita bahas!"),
    ).toBeVisible({
      timeout: 8000,
    });
  } finally {
    await studentCtx.close();
  }
  expect(errors).toEqual([]);
});

test("guru self-registration via Auth role toggle lands on the teacher dashboard", async ({
  page,
}) => {
  const name = `Guru Baru ${randomUUID().slice(0, 5)}`;
  await page.goto("/");
  await page.getByRole("button", { name: "Guru", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Guru", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Nama panggilan").fill(name);
  await page
    .getByLabel("Email", { exact: true })
    .fill(`guru-${randomUUID()}@example.test`);
  await page
    .getByLabel("Kata sandi", { exact: true })
    .fill(`Synthetic-${randomUUID()}!`);
  await page.getByRole("button", { name: "BUAT AKUN", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: `Halo, ${name}` }),
  ).toBeVisible();
  const me = await (await page.request.get("/api/me")).json();
  expect(me.user.role).toBe("guru");
});
