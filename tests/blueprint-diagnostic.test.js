import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";

const FIXED = Date.parse("2026-12-09T02:00:00.000Z");
const originalSecret = process.env.BLUEPRINT_SYNC_SECRET;

test.before(() => {
  process.env.BLUEPRINT_SYNC_SECRET = "test-secret";
});

test.after(() => {
  if (originalSecret === undefined) delete process.env.BLUEPRINT_SYNC_SECRET;
  else process.env.BLUEPRINT_SYNC_SECRET = originalSecret;
});

async function makeApp() {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  const { installDiagnostic } = await import("../server/diagnostic.js");
  installDiagnostic({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
    requireRole: c.requireRole,
  });
  return c;
}

async function register(c, name = "Ayu") {
  const agent = request.agent(c.app);
  const email = `${randomUUID()}@example.test`;
  const r = await agent.post("/api/auth/register").send({
    name,
    email,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  return { agent, user: r.body.user, email };
}

async function setup() {
  const c = await makeApp();
  const adminAccount = await register(c, "Admin");
  c.db
    .prepare("UPDATE users SET role='admin' WHERE id=?")
    .run(adminAccount.user.id);
  const cycleRes = await adminAccount.agent
    .post("/api/admin/cycles")
    .send({ day1Date: "2026-12-07" });
  assert.equal(cycleRes.status, 201);
  const cycleId = cycleRes.body.cycle.id;

  const student = await register(c, "Murid");
  const enrollRes = await adminAccount.agent
    .post("/api/admin/enrollments")
    .send({ userId: student.user.id, cycleId });
  assert.equal(enrollRes.status, 201);

  const insertMaterial = c.db.prepare(
    "INSERT INTO bank_materials(id,kind,section,test_type,title,payload,created_at) VALUES(?,?,?,?,?,?,?)",
  );
  insertMaterial.run(
    "mat-grammar-1",
    "grammar",
    "structure",
    "itp",
    "Grammar Tenses",
    JSON.stringify({ topic: "grammar", description: "tenses" }),
    FIXED,
  );
  insertMaterial.run(
    "mat-grammar-2",
    "grammar",
    "structure",
    "itp",
    "Grammar Clauses",
    JSON.stringify({ topic: "grammar", description: "clauses" }),
    FIXED + 1,
  );
  insertMaterial.run(
    "mat-vocab-1",
    "vocabulary",
    "reading",
    "itp",
    "Vocabulary Building",
    JSON.stringify({ topic: "vocabulary", description: "vocabulary" }),
    FIXED + 2,
  );
  insertMaterial.run(
    "mat-lesson-1",
    "lesson",
    "listening",
    "itp",
    "Listening Lesson",
    JSON.stringify({ topic: "listening", description: "listening" }),
    FIXED + 3,
  );

  return { c, adminAccount, student, cycleId };
}

function syncBody(student, overrides = {}) {
  return {
    email: student.email,
    assessmentType: "pre_test",
    attemptRef: `attempt-${randomUUID()}`,
    totalScore: 55,
    subtopics: { grammar: 30, vocabulary: 45, listening: 80 },
    ...overrides,
  };
}

function csvField(value) {
  const s = String(value);
  if (/[",\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

test("sync returns 503 when BLUEPRINT_SYNC_SECRET is unset", async () => {
  const c = await makeApp();
  try {
    delete process.env.BLUEPRINT_SYNC_SECRET;
    const res = await request(c.app)
      .post("/api/blueprint/sync")
      .set("x-blueprint-sync-secret", "anything")
      .send({ assessmentType: "pre_test", attemptRef: "a1" });
    assert.equal(res.status, 503);
  } finally {
    process.env.BLUEPRINT_SYNC_SECRET = "test-secret";
    c.close();
  }
});

test("sync returns 401 when secret mismatches", async () => {
  const c = await makeApp();
  try {
    const res = await request(c.app)
      .post("/api/blueprint/sync")
      .set("x-blueprint-sync-secret", "wrong-secret")
      .send({ assessmentType: "pre_test", attemptRef: "a1" });
    assert.equal(res.status, 401);
  } finally {
    c.close();
  }
});

test("valid pre_test sync creates result, unlocks materials, and shows in report", async () => {
  const { c, student } = await setup();
  try {
    const res = await request(c.app)
      .post("/api/blueprint/sync")
      .set("x-blueprint-sync-secret", "test-secret")
      .send(syncBody(student, { attemptRef: "pre-1" }));
    assert.equal(res.status, 201);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.result.assessmentType, "pre_test");
    assert.equal(res.body.result.attemptRef, "pre-1");
    assert.equal(res.body.result.totalScore, 55);
    assert.deepEqual(res.body.result.weakTopics, ["grammar", "vocabulary"]);
    assert.ok(res.body.additionalUnlocked > 0);
    assert.ok(res.body.result.id);

    const report = await student.agent.get("/api/blueprint/diagnostic");
    assert.equal(report.status, 200);
    assert.equal(report.body.pending, false);
    assert.equal(report.body.pre_test.attemptRef, "pre-1");
    assert.deepEqual(report.body.weakTopics, ["grammar", "vocabulary"]);
    assert.ok(report.body.additionalUnlocked.length > 0);
    for (const item of report.body.additionalUnlocked) {
      assert.ok(item.id);
      assert.ok(item.title);
      assert.ok(item.kind);
      assert.ok("section" in item);
    }

    const launch = await student.agent.get("/api/blueprint/pre-test/launch");
    assert.equal(launch.status, 200);
    assert.equal(launch.body.assessmentType, "pre_test");
    assert.equal(typeof launch.body.url, "string");
    const postLaunch = await student.agent.get(
      "/api/blueprint/post-test/launch",
    );
    assert.equal(postLaunch.status, 200);
    assert.equal(postLaunch.body.assessmentType, "post_test");
  } finally {
    c.close();
  }
});

test("invalid sync payloads fail closed with 400", async () => {
  const { c, student, cycleId } = await setup();
  try {
    const cases = [
      syncBody(student, { assessmentType: "quiz" }),
      syncBody(student, { attemptRef: "" }),
      syncBody(student, { attemptRef: "x".repeat(101) }),
      syncBody(student, { totalScore: "80" }),
      syncBody(student, { totalScore: true }),
      syncBody(student, { subtopics: { grammar: "high" } }),
      syncBody(student, { weakTopics: "grammar" }),
      syncBody(student, { email: "missing@example.test" }),
      syncBody(student, { cycleId: "other-cycle" }),
    ];
    for (const body of cases) {
      const res = await request(c.app)
        .post("/api/blueprint/sync")
        .set("x-blueprint-sync-secret", "test-secret")
        .send(body);
      assert.equal(res.status, 400, JSON.stringify(body));
    }
    const wrongCycle = await request(c.app)
      .post("/api/blueprint/sync")
      .set("x-blueprint-sync-secret", "test-secret")
      .send(syncBody(student, { cycleId }));
    assert.equal(wrongCycle.status, 201);
  } finally {
    c.close();
  }
});

test("duplicate eventId and attemptRef are idempotent", async () => {
  const { c, student, cycleId } = await setup();
  try {
    const first = await request(c.app)
      .post("/api/blueprint/sync")
      .set("x-blueprint-sync-secret", "test-secret")
      .send(
        syncBody(student, {
          eventId: "evt-1",
          attemptRef: "dup-attempt",
          cycleId,
        }),
      );
    assert.equal(first.status, 201);
    const unlockCount1 = c.db
      .prepare("SELECT COUNT(*) n FROM additional_unlocks")
      .get().n;

    const sameEvent = await request(c.app)
      .post("/api/blueprint/sync")
      .set("x-blueprint-sync-secret", "test-secret")
      .send(syncBody(student, { eventId: "evt-1", attemptRef: "dup-attempt" }));
    assert.equal(sameEvent.status, 200);
    assert.deepEqual(sameEvent.body, { ok: true, idempotent: true });

    const sameAttempt = await request(c.app)
      .post("/api/blueprint/sync")
      .set("x-blueprint-sync-secret", "test-secret")
      .send(
        syncBody(student, {
          eventId: "evt-2",
          attemptRef: "dup-attempt",
        }),
      );
    assert.equal(sameAttempt.status, 200);
    assert.equal(sameAttempt.body.idempotent, true);
    assert.equal(sameAttempt.body.result.id, first.body.result.id);

    assert.equal(
      c.db.prepare("SELECT COUNT(*) n FROM diagnostic_results").get().n,
      1,
    );
    assert.equal(
      c.db.prepare("SELECT COUNT(*) n FROM additional_unlocks").get().n,
      unlockCount1,
    );
  } finally {
    c.close();
  }
});

test("CSV import accepts valid rows, rejects invalid rows independently, and is admin only", async () => {
  const { c, adminAccount, student } = await setup();
  try {
    const studentCsv = await student.agent
      .post("/api/blueprint/sync/csv")
      .send({ csv: "email,assessmentType,attemptRef,totalScore\n" });
    assert.equal(studentCsv.status, 403);

    const subtopics = JSON.stringify({ grammar: 40, vocabulary: 80 });
    const weakTopics = JSON.stringify(["grammar"]);
    const csv = [
      "email,assessmentType,attemptRef,totalScore,subtopicsJson,weakTopicsJson",
      [student.email, "pre_test", "csv-pre-1", "62", subtopics, weakTopics]
        .map(csvField)
        .join(","),
      "",
      ["missing@example.test", "pre_test", "csv-bad-1", "50"]
        .map(csvField)
        .join(","),
      [student.email, "post_test", "csv-post-1", "88"].map(csvField).join(","),
      [student.email, "invalid_type", "csv-bad-2", "40"]
        .map(csvField)
        .join(","),
    ].join("\n");

    const res = await adminAccount.agent
      .post("/api/blueprint/sync/csv")
      .send({ csv });
    assert.equal(res.status, 200);
    assert.equal(res.body.accepted, 2);
    assert.equal(res.body.rejected.length, 2);
    for (const item of res.body.rejected) {
      assert.equal(typeof item.row, "number");
      assert.equal(typeof item.error, "string");
    }

    const rows = c.db
      .prepare(
        "SELECT assessment_type,attempt_ref FROM diagnostic_results WHERE user_id=? ORDER BY attempt_ref",
      )
      .all(student.user.id);
    assert.deepEqual(
      rows.map((r) => `${r.assessment_type}:${r.attempt_ref}`),
      ["post_test:csv-post-1", "pre_test:csv-pre-1"],
    );
  } finally {
    c.close();
  }
});

test("diagnostic report is pending before result and scoped to the owner", async () => {
  const { c, adminAccount, student, cycleId } = await setup();
  try {
    const other = await register(c, "Murid Lain");
    const enrollRes = await adminAccount.agent
      .post("/api/admin/enrollments")
      .send({ userId: other.user.id, cycleId });
    assert.equal(enrollRes.status, 201);

    const before = await student.agent.get("/api/blueprint/diagnostic");
    assert.equal(before.status, 200);
    assert.equal(before.body.pending, true);
    assert.equal(before.body.pre_test, null);
    assert.equal(before.body.post_test, null);
    assert.deepEqual(before.body.weakTopics, []);
    assert.deepEqual(before.body.additionalUnlocked, []);

    const synced = await request(c.app)
      .post("/api/blueprint/sync")
      .set("x-blueprint-sync-secret", "test-secret")
      .send(syncBody(student, { attemptRef: "owner-pre" }));
    assert.equal(synced.status, 201);

    const mine = await student.agent.get("/api/blueprint/diagnostic");
    assert.equal(mine.status, 200);
    assert.equal(mine.body.pending, false);
    assert.equal(mine.body.pre_test.attemptRef, "owner-pre");
    assert.ok(mine.body.additionalUnlocked.length > 0);

    const theirs = await other.agent.get("/api/blueprint/diagnostic");
    assert.equal(theirs.status, 200);
    assert.equal(theirs.body.pending, true);
    assert.equal(theirs.body.pre_test, null);
    assert.deepEqual(theirs.body.additionalUnlocked, []);
  } finally {
    c.close();
  }
});
