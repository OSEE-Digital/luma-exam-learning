import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

const secret = () => `Test-${randomUUID()}!`;

test("student & teacher profile avatars, 10-20 question quiz with power-up, and pop-up live chat work end to end", async ({
  browser,
}) => {
  const teacherEmail = `guru-${randomUUID()}@example.test`;
  const teacherPass = secret();
  const studentEmail = `murid-${randomUUID()}@example.test`;
  const studentPass = secret();

  // 1. Teacher registers via UI with role Guru + Bear Mentor avatar
  const tCtx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const tPage = await tCtx.newPage();
  const tErrors = [];
  tPage.on("pageerror", (e) => tErrors.push(e.message));

  await tPage.goto("/");
  await tPage.getByRole("button", { name: /Guru/ }).click();
  await tPage.getByLabel("Nama panggilan").fill("Pak Leo");
  await tPage.getByRole("button", { name: "Pilih avatar Bara Beruang" }).click();
  await tPage.getByLabel("Email", { exact: true }).fill(teacherEmail);
  await tPage.getByLabel("Kata sandi", { exact: true }).fill(teacherPass);
  await tPage.getByRole("button", { name: "BUAT AKUN", exact: true }).click();

  await expect(tPage.getByRole("heading", { name: "Pilih tujuan belajarmu" })).toBeVisible();
  await tPage.getByRole("link", { name: "Profil", exact: true }).click();
  await expect(tPage.getByText("Guru", { exact: true }).first()).toBeVisible();
  await expect(tPage.getByRole("heading", { name: "Pak Leo" })).toBeVisible();

  // Teacher switches avatar to Oli Burung Hantu & saves
  await tPage.getByRole("button", { name: "Oli Burung Hantu" }).click();
  await tPage.getByRole("button", { name: "SIMPAN PERUBAHAN" }).click();
  await expect(tPage.getByText("Profil tersimpan.")).toBeVisible();

  // 2. Student registers on mobile-safe viewport, plays 10-question quiz, and sends Live Chat to Guru + inspects Admin WA bridge
  const sCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const sPage = await sCtx.newPage();
  const sErrors = [];
  sPage.on("pageerror", (e) => sErrors.push(e.message));

  await sPage.goto("/");
  await sPage.getByLabel("Nama panggilan").fill("Sinta");
  await sPage.getByRole("button", { name: "Pilih avatar Fiko Rubah" }).click();
  await sPage.getByLabel("Email", { exact: true }).fill(studentEmail);
  await sPage.getByLabel("Kata sandi", { exact: true }).fill(studentPass);
  await sPage.getByRole("button", { name: "BUAT AKUN", exact: true }).click();

  await expect(sPage.getByRole("heading", { name: "Pilih tujuan belajarmu" })).toBeVisible();

  // Open Quiz Arena, pick 10 Soal, start first deck, use 50:50 and answer Q1
  await sPage.getByRole("link", { name: "Kuis", exact: true }).click();
  await expect(sPage.getByRole("heading", { name: "Arena Kuis Luma" })).toBeVisible();
  await sPage.getByRole("button", { name: "10 Soal", exact: true }).click();
  await sPage.getByRole("button", { name: "MULAI KUIS", exact: true }).first().click();

  await expect(sPage.getByTestId("quiz-arena")).toBeVisible();
  await expect(sPage.getByText("/ 10")).toBeVisible();
  await sPage.getByRole("button", { name: /50:50/ }).click();
  await sPage.locator(".quiz-opt-btn:not(:disabled)").first().click();
  await expect(sPage.getByTestId("quiz-feedback")).toBeVisible();
  await sPage.getByRole("button", { name: "SOAL BERIKUTNYA" }).click();
  await sPage.getByRole("button", { name: /Keluar/ }).click();

  // Open Pop-up Live Chat -> Send to Guru ("Pak Leo") -> Check Admin WA tab
  await sPage.getByTestId("livechat-fab").click();
  await expect(sPage.getByTestId("livechat-popup")).toBeVisible();
  await sPage.getByLabel("Pilih Guru tujuan").selectOption({ label: "Pak Leo" });
  await sPage.getByLabel("Tulis pesan live chat").fill("Halo Pak Leo, saya mau tanya soal Structure!");
  await sPage.getByLabel("Kirim pesan").click();
  await expect(sPage.getByText("Halo Pak Leo, saya mau tanya soal Structure!")).toBeVisible();

  // Switch to Admin WA tab and verify WA bridge href to 628214009988
  await sPage.getByRole("tab", { name: /Chat Admin/ }).click();
  const waLink = sPage.getByRole("link", { name: /Lanjut ke WhatsApp/ });
  await expect(waLink).toBeVisible();
  await expect(waLink).toHaveAttribute("href", /https:\/\/wa\.me\/628214009988\?text=/);

  // Check 320px narrow mobile overflow safety
  await sPage.getByRole("button", { name: "Tutup Live Chat" }).first().click();
  await sPage.setViewportSize({ width: 320, height: 780 });
  expect(
    await sPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);

  // 3. Teacher opens Live Chat popup -> Inbox Murid -> sees Sinta's message & replies
  await tPage.getByTestId("livechat-fab").click();
  await expect(tPage.getByTestId("livechat-popup")).toBeVisible();
  await tPage.getByRole("button", { name: /Sinta/ }).click();
  await expect(tPage.getByText("Halo Pak Leo, saya mau tanya soal Structure!")).toBeVisible();
  await tPage.getByLabel("Tulis pesan live chat").fill("Siap Sinta, bagian nomor berapa yang bingung?");
  await tPage.getByLabel("Kirim pesan").click();
  await expect(tPage.getByText("Siap Sinta, bagian nomor berapa yang bingung?")).toBeVisible();

  expect(tErrors).toEqual([]);
  expect(sErrors).toEqual([]);
  await tCtx.close();
  await sCtx.close();
});
