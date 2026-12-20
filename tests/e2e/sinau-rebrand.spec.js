import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { lessons } from "../../server/content.js";

const DB = "tests/.tmp/e2e-sinau-rebrand.sqlite";
const SHOTS = process.env.E2E_SHOTS || "qa/sinau/screenshots";

const SINAU_AVATARS = [
  { id: "kura-kura", backendId: "luma-turtle", name: "Kura-kura" },
  { id: "burung-hantu", backendId: "owl-scholar", name: "Burung Hantu" },
  { id: "rubah", backendId: "fox-explorer", name: "Rubah" },
  { id: "kucing", backendId: "cat-reader", name: "Kucing" },
  { id: "gajah", backendId: "panda-coder", name: "Gajah" },
  { id: "rusa", backendId: "shiba-buddy", name: "Rusa" },
  { id: "beruang", backendId: "bear-mentor", name: "Beruang" },
  { id: "elang-jawa", backendId: "koala-calm", name: "Elang Jawa" },
  { id: "harimau", backendId: "penguin-pro", name: "Harimau" },
  { id: "kelinci", backendId: "rabbit-runner", name: "Kelinci" },
];

async function shot(page, name) {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
}

function promote(email, role) {
  const db = new DatabaseSync(DB);
  try {
    db.exec("PRAGMA busy_timeout=5000;");
    db.prepare("UPDATE users SET role=? WHERE email=?").run(role, email);
  } finally {
    db.close();
  }
}

async function registerApi(page, name = "Sinau Tester") {
  const email = `sinau-${randomUUID()}@example.test`;
  const password = `Synthetic-${randomUUID()}!`;
  const r = await page.request.post("/api/auth/register", {
    data: { name, email, password },
  });
  expect(r.status(), await r.text()).toBe(201);
  return { name, email, password, user: (await r.json()).user };
}

function collectRuntimeErrors(page, { allow403 = false } = {}) {
  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    // Initial unauthenticated boot probes GET /api/me -> 401 intentionally
    if (/status of 401/i.test(text)) return;
    // Unenrolled student probes of /api/roadmap and /api/bank return 403 NOT_ENROLLED intentionally
    if (allow403 && /status of 403/i.test(text)) return;
    consoleErrors.push(text);
  });
  return { pageErrors, consoleErrors };
}

async function assertNoLumaBrand(page, routeLabel) {
  await expect(page.locator("body")).toBeVisible();
  const title = await page.title();
  expect(title, `${routeLabel} title`).toContain("SINAU");
  expect(title, `${routeLabel} title must not mention Luma`).not.toMatch(/luma/i);

  const visibleText = await page.evaluate(() => document.body.innerText || "");
  expect(
    visibleText,
    `${routeLabel} visible text must not contain Luma`,
  ).not.toMatch(/\bluma\b/i);

  const lumaLabels = await page.evaluate(() =>
    [...document.querySelectorAll("[aria-label]")]
      .map((el) => el.getAttribute("aria-label") || "")
      .filter((label) => /\bluma\b/i.test(label)),
  );
  expect(lumaLabels, `${routeLabel} aria-labels`).toEqual([]);
}

async function assertNoOverflow(page, label) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(overflow, `${label} horizontal overflow`).toBe(true);
}

async function assertBrandPillAndSpark(page, scope = page) {
  const brand = scope.locator(".brand").first();
  await expect(brand).toBeVisible();
  const info = await brand.evaluate((el) => {
    const cs = getComputedStyle(el);
    const pillTargets = [el, ...el.querySelectorAll("*")];
    const hasOrangeBg = pillTargets.some(
      (n) => getComputedStyle(n).backgroundColor === "rgb(252, 117, 25)",
    );
    const svg = el.querySelector("svg");
    const hasOrangeSvgFill = svg
      ? [...svg.querySelectorAll("rect, path, circle")].some((s) => {
          const fill = getComputedStyle(s).fill || s.getAttribute("fill") || "";
          return (
            fill === "rgb(252, 117, 25)" ||
            fill.toLowerCase() === "#fc7519"
          );
        })
      : false;
    const sparkCount = svg
      ? svg.querySelectorAll("path, line").length
      : 0;
    const rect = el.getBoundingClientRect();
    return {
      text: (el.textContent || "").trim().toLowerCase(),
      ariaLabel: (el.getAttribute("aria-label") || "").toLowerCase(),
      hasOrangePill: hasOrangeBg || hasOrangeSvgFill,
      color: cs.color,
      sparkCount,
      width: rect.width,
      height: rect.height,
    };
  });
  expect(info.width).toBeGreaterThan(0);
  expect(info.height).toBeGreaterThan(0);
  expect(info.text.includes("sinau.") || info.ariaLabel.includes("sinau")).toBe(
    true,
  );
  expect(info.hasOrangePill).toBe(true);
  expect(info.sparkCount).toBeGreaterThanOrEqual(3);
}

async function assertAvatarCatalogInContainer(container, { checkFullNames = false } = {}) {
  for (const av of SINAU_AVATARS) {
    const btn = container.getByRole("button", {
      name: `Pilih avatar ${av.name}`,
      exact: true,
    });
    await expect(btn).toBeVisible();
    if (checkFullNames) {
      await expect(btn).toContainText(av.name);
    }
    const avatarStats = await btn.locator(".char-avatar").evaluate((el) => {
      const cs = getComputedStyle(el);
      const img = el.querySelector("img");
      return {
        borderRadius: cs.borderRadius,
        hasImg: Boolean(img),
        complete: img ? img.complete : false,
        naturalWidth: img ? img.naturalWidth : 0,
      };
    });
    expect(avatarStats.borderRadius).toBe("50%");
    expect(avatarStats.hasImg).toBe(true);
    expect(avatarStats.complete).toBe(true);
    expect(avatarStats.naturalWidth).toBeGreaterThan(0);
  }
}

async function interactWithMascot(mascotRoot, { expectFormSafe = false } = {}) {
  await expect(mascotRoot).toBeVisible();
  const label = await mascotRoot.getAttribute("aria-label");
  if (label) expect(label).not.toMatch(/luma/i);

  const trigger = (await mascotRoot.locator("button").count())
    ? mascotRoot.locator("button").first()
    : mascotRoot;
  if (expectFormSafe) {
    const tag = await trigger.evaluate((el) => el.tagName);
    if (tag === "BUTTON") {
      await expect(trigger).toHaveAttribute("type", "button");
    }
  }

  // Hover -> wave
  await trigger.hover();
  await expect(mascotRoot).toHaveAttribute("data-mascot-state", "wave");

  const before = Number(
    (await mascotRoot.getAttribute("data-mascot-interactions")) || "0",
  );
  // Click -> encourage + tip bubble
  await trigger.click();
  await expect(mascotRoot).toHaveAttribute("data-mascot-state", "encourage");
  const afterClick = Number(
    (await mascotRoot.getAttribute("data-mascot-interactions")) || "0",
  );
  expect(afterClick).toBe(before + 1);

  const tip = mascotRoot.getByTestId("mascot-tip");
  await expect(tip).toBeVisible();
  expect((await tip.innerText()).trim().length).toBeGreaterThan(0);

  // Keyboard Enter -> increments interaction and updates/keeps tip
  await trigger.focus();
  await trigger.press("Enter");
  await expect(mascotRoot).toHaveAttribute("data-mascot-state", "encourage");
  const afterKey = Number(
    (await mascotRoot.getAttribute("data-mascot-interactions")) || "0",
  );
  expect(afterKey).toBe(afterClick + 1);
}

test("R1: SINAU brand mark, computed styles, tablet sidebar pill, zero Luma copy, and responsive layouts", async ({
  page,
}) => {
  const { pageErrors, consoleErrors } = collectRuntimeErrors(page, {
    allow403: true,
  });
  await page.setViewportSize({ width: 1280, height: 800 });

  // Auth page checks
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Mulai cerita barumu." }),
  ).toBeVisible();
  await assertNoLumaBrand(page, "Auth");
  await assertBrandPillAndSpark(page);

  const themeColor = await page
    .locator('meta[name="theme-color"]')
    .getAttribute("content");
  expect(themeColor?.toLowerCase()).toBe("#fc7519");

  const authStyles = await page.evaluate(() => {
    const bodyCs = getComputedStyle(document.body);
    const au = document.querySelector(".au");
    const auBg = au ? getComputedStyle(au).backgroundColor : bodyCs.backgroundColor;
    const primaryBtn = document.querySelector(".btn.primary");
    return {
      fontFamily: bodyCs.fontFamily,
      bodyBg: bodyCs.backgroundColor,
      auBg,
      primaryBg: primaryBtn ? getComputedStyle(primaryBtn).backgroundColor : "",
    };
  });
  expect(authStyles.fontFamily.toLowerCase()).toContain("nunito");
  expect(["rgb(253, 248, 242)", "rgb(255, 251, 240)"]).toContain(
    authStyles.bodyBg,
  );
  expect(authStyles.primaryBg).toBe("rgb(252, 117, 25)");
  await assertNoOverflow(page, "Auth 1280x800");
  await shot(page, "auth");

  // Register student and select itp-level-1 via API so Learn/Practice unlock cleanly
  await registerApi(page, "Raka Sinau");
  const selectRes = await page.request.post("/api/courses/itp-level-1/select", {
    data: {},
  });
  expect(selectRes.status()).toBe(200);

  // Learn page: sogan brown hero, pill & sparks, zero Luma
  await page.goto("/#/learn");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "Rute belajarmu", exact: true }),
  ).toBeVisible();
  await assertNoLumaBrand(page, "Learn");
  await assertBrandPillAndSpark(page, page.locator(".sidebar"));

  const learnHeroStyles = await page.locator(".lrn-hero").evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      backgroundColor: cs.backgroundColor,
      backgroundImage: cs.backgroundImage,
    };
  });
  const soganMatch =
    /rgb\(77,\s*45,\s*30\)|rgb\(59,\s*33,\s*20\)|rgb\(99,\s*61,\s*41\)/.test(
      `${learnHeroStyles.backgroundColor} ${learnHeroStyles.backgroundImage}`,
    );
  expect(soganMatch, JSON.stringify(learnHeroStyles)).toBe(true);
  await assertNoOverflow(page, "Learn 1280x800");
  await shot(page, "learn");

  // Tablet collapsed sidebar (768x1024): pill & sparks stays visible & unclipped inside 84px sidebar
  await page.setViewportSize({ width: 768, height: 1024 });
  const sidebarBox = await page.locator(".sidebar").boundingBox();
  const tabletBrandBox = await page.locator(".sidebar .brand").boundingBox();
  expect(sidebarBox).toBeTruthy();
  expect(tabletBrandBox).toBeTruthy();
  expect(sidebarBox.width).toBeLessThanOrEqual(90);
  expect(tabletBrandBox.width).toBeGreaterThan(0);
  expect(tabletBrandBox.height).toBeGreaterThan(0);
  expect(tabletBrandBox.x).toBeGreaterThanOrEqual(sidebarBox.x - 1);
  expect(tabletBrandBox.x + tabletBrandBox.width).toBeLessThanOrEqual(
    sidebarBox.x + sidebarBox.width + 1,
  );
  const mainContentBox = await page.locator(".main-content").boundingBox();
  expect(mainContentBox).toBeTruthy();
  expect(mainContentBox.width).toBeGreaterThanOrEqual(500);

  const progressBox = await page.locator(".lrn-progress").boundingBox();
  expect(progressBox).toBeTruthy();
  const badgeBoxes = await page
    .locator(".lrn-badge")
    .evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      }),
    );
  expect(badgeBoxes.length).toBeGreaterThan(0);
  for (const b of badgeBoxes) {
    const overlaps =
      b.x < progressBox.x + progressBox.width - 1 &&
      b.x + b.width > progressBox.x + 1 &&
      b.y < progressBox.y + progressBox.height - 1 &&
      b.y + b.height > progressBox.y + 1;
    expect(overlaps, `lrn-badge ${JSON.stringify(b)} overlaps lrn-progress`).toBe(
      false,
    );
  }
  await assertNoOverflow(page, "Learn tablet 768x1024");

  // Narrow mobile (320x844)
  await page.setViewportSize({ width: 320, height: 844 });
  await assertNoOverflow(page, "Learn mobile 320x844");

  // Sweep all other student routes + ChatWidget for zero Luma text
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [hash, headingRegex] of [
    ["courses", /Pilih tujuan belajarmu/i],
    ["practice", /Ulangi\. Pahami\. Kuasai\./i],
    ["profile", /Profil belajarmu/i],
    ["profile-edit", /Ubah profil/i],
    ["roadmap", /Belum ada cycle/i],
    ["bank", /Bank/i],
    ["vouchers", /Voucher belum tersedia|Voucher ujianmu/i],
    ["payment", /Pembayaran|Padepokan/i],
  ]) {
    await page.goto(`/#/${hash}`);
    await expect(page.getByText(headingRegex).first()).toBeVisible();
    await assertNoLumaBrand(page, `Route #/${hash}`);
  }

  // ChatWidget check
  await page.getByRole("button", { name: /Bantuan/i }).click();
  const chatDialog = page.getByRole("dialog", { name: "Bantuan" });
  await expect(chatDialog).toBeVisible();
  await assertNoLumaBrand(page, "ChatWidget");

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("R2: Teacher & Student 10 SINAU character avatars render without truncation and persist", async ({
  page,
  browser,
}) => {
  const { pageErrors, consoleErrors } = collectRuntimeErrors(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  // 1. Auth register avatar strip shows all 10 SINAU characters
  await page.goto("/");
  await assertAvatarCatalogInContainer(page.locator(".au-avatar-strip"));

  // 2. Teacher updates avatar to Burung Hantu (owl-scholar) via #/profile-edit
  const teacher = await registerApi(page, "Bu Sari");
  promote(teacher.email, "guru");
  await page.goto("/#/profile-edit");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "Ubah profil", exact: true }),
  ).toBeVisible();
  await assertNoLumaBrand(page, "ProfileEdit");
  await assertAvatarCatalogInContainer(page.locator(".pe-avatar-grid"));

  await page
    .getByRole("button", { name: "Pilih avatar Burung Hantu", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Simpan perubahan", exact: true })
    .click();
  await expect(page.getByText("Perubahan tersimpan.")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Pilih avatar Burung Hantu", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const teacherIdentity = await (
    await page.request.get("/api/profile/identity")
  ).json();
  expect(teacherIdentity.avatarId).toBe("owl-scholar");

  await page.goto("/#/teacher");
  await expect(page.getByText("DASHBOARD GURU")).toBeVisible();
  await assertNoLumaBrand(page, "Teacher");
  await assertBrandPillAndSpark(page);
  const teacherHeroImg = page.locator(".tea-hero .char-avatar img");
  await expect(teacherHeroImg).toBeVisible();
  expect(
    await teacherHeroImg.evaluate((img) => img.complete && img.naturalWidth > 0),
  ).toBe(true);
  await shot(page, "teacher");

  // 3. Admin console has zero Luma text & SINAU brand mark
  const adminCtx = await browser.newContext({
    baseURL: "http://127.0.0.1:4333",
    viewport: { width: 1280, height: 800 },
  });
  try {
    const adminPage = await adminCtx.newPage();
    const admin = await registerApi(adminPage, "Admin Sinau");
    promote(admin.email, "admin");
    await adminPage.goto("/#/admin");
    await expect(adminPage.getByText("KONSOL ADMIN")).toBeVisible();
    await assertNoLumaBrand(adminPage, "Admin");
    await assertBrandPillAndSpark(adminPage);
  } finally {
    await adminCtx.close();
  }

  // 4. Student selects Elang Jawa (koala-calm) on #/profile with full untruncated labels
  const studentCtx = await browser.newContext({
    baseURL: "http://127.0.0.1:4333",
    viewport: { width: 1280, height: 800 },
  });
  try {
    const studentPage = await studentCtx.newPage();
    await registerApi(studentPage, "Bimo Murid");
    await studentPage.goto("/#/profile");
    await expect(
      studentPage.getByRole("heading", { name: "Profil belajarmu", exact: true }),
    ).toBeVisible();
    await assertAvatarCatalogInContainer(
      studentPage.locator(".profile-avatar-grid"),
      { checkFullNames: true },
    );

    await studentPage
      .getByRole("button", { name: "Pilih avatar Elang Jawa", exact: true })
      .click();
    await studentPage
      .getByRole("button", { name: "SIMPAN PERUBAHAN", exact: true })
      .click();
    await expect(studentPage.getByText("Profil tersimpan.")).toBeVisible();
    await shot(studentPage, "profile-avatars");

    await studentPage.reload();
    await expect(
      studentPage.getByRole("button", {
        name: "Pilih avatar Elang Jawa",
        exact: true,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    const studentIdentity = await (
      await studentPage.request.get("/api/profile/identity")
    ).json();
    expect(studentIdentity.avatarId).toBe("koala-calm");

    const sidebarAvatarImg = studentPage.locator(".sidebar-user .char-avatar img");
    await expect(sidebarAvatarImg).toBeVisible();
    expect(
      await sidebarAvatarImg.evaluate(
        (img) => img.complete && img.naturalWidth > 0,
      ),
    ).toBe(true);
  } finally {
    await studentCtx.close();
  }

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("R3: Interactive turtle mascot states, tip bubble, form-safety in Session, and mood reactions", async ({
  page,
}) => {
  const { pageErrors, consoleErrors } = collectRuntimeErrors(page, {
    allow403: true,
  });
  await page.setViewportSize({ width: 1280, height: 800 });

  // 1. Auth mascot
  await page.goto("/");
  const authMascot = page
    .locator('[data-mascot-context="auth"], .au-mascot [data-mascot-state]')
    .first();
  await interactWithMascot(authMascot);

  // 2. Register student & select foundation-a1 (u1-l1 has 6 quick questions with Session Mascot)
  await registerApi(page, "Sari Mascot");
  const sel = await page.request.post("/api/courses/foundation-a1/select", {
    data: {},
  });
  expect(sel.status()).toBe(200);

  // Check Roadmap & Bank empty/gated states show mascot
  for (const hash of ["roadmap", "bank"]) {
    await page.goto(`/#/${hash}`);
    if (hash === "roadmap") {
      await page.reload({ waitUntil: "domcontentloaded" });
    }
    await expect(page.locator(".main-content [data-mascot-state]").first()).toBeVisible();
  }

  // 3. Learn page: sidebar mascot + learn footer mascot
  await page.goto("/#/learn");
  await expect(
    page.getByRole("heading", { name: "Halo, dunia!", exact: true }),
  ).toBeVisible();
  const sidebarMascot = page
    .locator('[data-mascot-context="sidebar"], .buddy-card [data-mascot-state]')
    .first();
  const learnMascot = page
    .locator('[data-mascot-context="learn"], .lrn-unit-finish [data-mascot-state]')
    .first();
  await interactWithMascot(sidebarMascot);
  await interactWithMascot(learnMascot);

  // 4. Practice page mascot
  await page.getByRole("link", { name: "Latihan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ulangi. Pahami. Kuasai.", exact: true }),
  ).toBeVisible();
  const practiceMascot = page
    .locator('[data-mascot-context="practice"], .prac-hero [data-mascot-state]')
    .first();
  await interactWithMascot(practiceMascot);

  // Tablet 768x1024 on Practice: mascot tip stays inside viewport, unclipped, and clear of h1
  await page.setViewportSize({ width: 768, height: 1024 });
  const practiceBtn = practiceMascot.locator("button").first();
  await practiceBtn.click();
  const practiceTip = practiceMascot.getByTestId("mascot-tip");
  await expect(practiceTip).toBeVisible();
  const tipGeom = await practiceTip.evaluate((el) => {
    const r = el.getBoundingClientRect();
    let clippedBy = null;
    let cur = el.parentElement;
    while (cur && cur !== document.documentElement) {
      const cs = getComputedStyle(cur);
      if (cs.overflowX === "hidden" || cs.overflowX === "clip" || cs.overflowY === "hidden" || cs.overflowY === "clip") {
        const ar = cur.getBoundingClientRect();
        if (
          r.left < ar.left - 1 ||
          r.right > ar.right + 1 ||
          r.top < ar.top - 1 ||
          r.bottom > ar.bottom + 1
        ) {
          clippedBy = cur.className || cur.tagName;
          break;
        }
      }
      cur = cur.parentElement;
    }
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      clippedBy,
    };
  });
  expect(tipGeom.left).toBeGreaterThanOrEqual(0);
  expect(tipGeom.right).toBeLessThanOrEqual(768);
  expect(tipGeom.clippedBy).toBeNull();
  const pracH1Box = await page.locator(".prac-hero h1").boundingBox();
  expect(pracH1Box).toBeTruthy();
  const tipOverlapsH1 =
    tipGeom.left < pracH1Box.x + pracH1Box.width &&
    tipGeom.right > pracH1Box.x &&
    tipGeom.top < pracH1Box.y + pracH1Box.height &&
    tipGeom.bottom > pracH1Box.y;
  expect(tipOverlapsH1).toBe(false);
  await page.setViewportSize({ width: 1280, height: 800 });

  // 5. Session page: interactive mascot inside <form>, Tab order preserved, form-safety, wrong -> sympathetic, correct -> celebrate
  await page.getByRole("link", { name: "Belajar", exact: true }).click();
  await page
    .getByRole("button", { name: "Mulai Salam pertama", exact: true })
    .click();
  await expect(page).toHaveURL(/\/session\//);
  const attemptId = page.url().split("/session/")[1];

  const sessionMascot = page
    .locator(
      '[data-mascot-context="session"], .lesson-page form [data-mascot-state]',
    )
    .first();
  // Keyboard Tab from question heading must skip .sinau-mascot-btn and go straight to first choice
  await page.locator(".challenge h1").focus();
  await page.keyboard.press("Tab");
  const firstTabTarget = await page.evaluate(() => ({
    isMascot: Boolean(document.activeElement?.closest(".sinau-mascot-btn")),
    isChoice: Boolean(document.activeElement?.classList?.contains("choice")),
  }));
  expect(firstTabTarget.isMascot).toBe(false);
  expect(firstTabTarget.isChoice).toBe(true);

  let answerPosts = 0;
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().includes("/answer")) answerPosts++;
  });
  await interactWithMascot(sessionMascot, { expectFormSafe: true });
  expect(answerPosts).toBe(0);
  await expect(page.getByTestId("feedback")).toHaveCount(0);
  await shot(page, "session-mascot");

  // Submit wrong answer -> sympathetic mood
  const q0 = lessons[0].questions[0];
  const wrongOpt = q0.options.find((opt) => opt !== q0.accepted[0]);
  await page.getByRole("button", { name: wrongOpt, exact: true }).click();
  await page.getByRole("button", { name: "PERIKSA", exact: true }).click();
  await expect(page.getByTestId("feedback")).toContainText("Belum tepat");
  await expect(sessionMascot).toHaveAttribute(
    "data-mascot-state",
    "sympathetic",
  );
  await page.getByRole("button", { name: "LANJUT", exact: true }).click();

  // Submit correct answer -> celebrate mood
  let state = await (await page.request.get(`/api/attempts/${attemptId}`)).json();
  let answeredCorrectly = false;
  for (let i = 0; i < 12; i++) {
    if (state.completed) break;
    const q = lessons[0].questions.find((x) => x.id === state.question.id);
    if (q.kind === "choice") {
      await page
        .getByRole("button", { name: q.accepted[0], exact: true })
        .click();
    } else if (q.kind === "arrange") {
      for (const token of q.accepted[0].split(" ")) {
        await page
          .locator(".word-bank")
          .getByRole("button", { name: token, exact: true })
          .first()
          .click();
      }
    } else {
      await page.getByLabel("Jawabanmu").fill(q.accepted[0]);
    }
    await page.getByRole("button", { name: "PERIKSA", exact: true }).click();
    await expect(page.getByTestId("feedback")).toContainText("Tepat sekali!");
    if (!answeredCorrectly) {
      await expect(sessionMascot).toHaveAttribute(
        "data-mascot-state",
        "celebrate",
      );
      answeredCorrectly = true;
    }
    await page.getByRole("button", { name: "LANJUT", exact: true }).click();
    state = await (await page.request.get(`/api/attempts/${attemptId}`)).json();
  }
  expect(answeredCorrectly).toBe(true);

  await expect(
    page.getByRole("heading", { name: "Pelajaran tuntas!", exact: true }),
  ).toBeVisible();
  const completionMascot = page
    .locator(
      '[data-mascot-context="completion"], .completion [data-mascot-state]',
    )
    .first();
  await expect(completionMascot).toBeVisible();
  await expect(completionMascot).toHaveAttribute(
    "data-mascot-state",
    "celebrate",
  );
  await assertNoOverflow(page, "Completion 1280x800");

  // Responsive check inside completion view
  for (const vp of [
    { width: 768, height: 1024 },
    { width: 320, height: 844 },
  ]) {
    await page.setViewportSize(vp);
    await assertNoOverflow(page, `Completion ${vp.width}x${vp.height}`);
  }

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
