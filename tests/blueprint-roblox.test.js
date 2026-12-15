import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { installBlueprint } from "../server/blueprint.js";
import { installRoblox } from "../server/roblox.js";

const FIXED_NOW = Date.parse("2026-12-09T02:00:00.000Z");
const DAY1 = "2026-12-07";

function setup() {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED_NOW });
  const deps = {
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
    requireRole: c.requireRole,
  };
  installBlueprint(deps);
  installRoblox(deps);
  return c;
}

async function register(c, prefix = "student") {
  const credentials = {
    name: `${prefix} ${randomUUID().slice(0, 8)}`,
    email: `${prefix}-${randomUUID()}@example.test`,
    password: `Synthetic-${randomUUID()}!`,
  };
  const agent = request.agent(c.app);
  const res = await agent.post("/api/auth/register").send(credentials);
  assert.equal(res.status, 201);
  return { agent, user: res.body.user, credentials };
}

async function login(c, credentials) {
  const agent = request.agent(c.app);
  const res = await agent.post("/api/auth/login").send(credentials);
  assert.equal(res.status, 200);
  return agent;
}

function seedPreTest(c, userId, cycleId) {
  c.db
    .prepare(
      "INSERT INTO diagnostic_results(id,user_id,cycle_id,assessment_type,attempt_ref,created_at) VALUES(?,?,?,?,?,?)",
    )
    .run(randomUUID(), userId, cycleId, "pre_test", randomUUID(), FIXED_NOW);
}

async function world() {
  const c = setup();
  const admin = await register(c, "admin");
  c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin.user.id);

  const guruEmail = `guru-${randomUUID()}@example.test`;
  const guruPassword = `Synthetic-${randomUUID()}!`;
  const createdGuru = await admin.agent.post("/api/admin/users").send({
    name: "Guru Satu",
    email: guruEmail,
    password: guruPassword,
    dailyGoal: 20,
    role: "guru",
  });
  assert.equal(createdGuru.status, 201);
  const guruUser = createdGuru.body.user;
  const guruAgent = await login(c, {
    email: guruEmail,
    password: guruPassword,
  });

  const student = await register(c, "student");

  const cycleRes = await admin.agent
    .post("/api/admin/cycles")
    .send({ day1Date: DAY1 });
  assert.equal(cycleRes.status, 201);
  const cycle = cycleRes.body.cycle;

  const enrollRes = await admin.agent.post("/api/admin/enrollments").send({
    userId: student.user.id,
    teacherId: guruUser.id,
    cycleId: cycle.id,
  });
  assert.equal(enrollRes.status, 201);

  const enabled = await admin.agent
    .patch(`/api/admin/cycles/${cycle.id}/blueprint`)
    .send({ enabled: true });
  assert.equal(enabled.status, 200);

  seedPreTest(c, student.user.id, cycle.id);

  return {
    c,
    admin,
    guru: { agent: guruAgent, user: guruUser },
    student,
    cycle,
  };
}

async function enrollStudent(c, admin, cycle, guruUser, prefix) {
  const student = await register(c, prefix);
  const res = await admin.agent.post("/api/admin/enrollments").send({
    userId: student.user.id,
    teacherId: guruUser.id,
    cycleId: cycle.id,
  });
  assert.equal(res.status, 201);
  return student;
}

test("staff create and list codes, students are forbidden", async () => {
  const { c, admin, guru, student, cycle } = await world();
  try {
    const codeA = `ROB-${randomUUID()}`;
    const codeB = `ROB-${randomUUID()}`;
    let res = await admin.agent.post("/api/blueprint/redeem-codes").send({
      codes: [codeA, codeB],
      userId: student.user.id,
      cycleId: cycle.id,
      day: 2,
      expiresAt: FIXED_NOW + 3600000,
    });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body, { created: 2, skipped: 0 });

    res = await admin.agent.post("/api/blueprint/redeem-codes").send({
      codes: [codeB, `ROB-${randomUUID()}`],
      userId: student.user.id,
      day: 2,
    });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body, { created: 1, skipped: 1 });

    res = await guru.agent.post("/api/blueprint/redeem-codes").send({
      code: `ROB-${randomUUID()}`,
      userId: student.user.id,
      day: 2,
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.created, 1);

    res = await guru.agent.get("/api/blueprint/redeem-codes");
    assert.equal(res.status, 200);
    assert.equal(res.body.codes.length, 4);
    const listed = res.body.codes.find((row) => row.code === codeA);
    assert.ok(listed);
    assert.equal(listed.userId, student.user.id);
    assert.equal(listed.cycleId, cycle.id);
    assert.equal(listed.day, 2);
    assert.equal(listed.expiresAt, FIXED_NOW + 3600000);
    assert.equal(listed.redeemedAt, null);
    assert.equal(listed.createdAt, FIXED_NOW);

    res = await admin.agent.get(
      `/api/blueprint/redeem-codes?cycleId=${cycle.id}&userId=${student.user.id}`,
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.codes.length, 4);

    res = await student.agent
      .post("/api/blueprint/redeem-codes")
      .send({ code: `ROB-${randomUUID()}`, userId: student.user.id, day: 2 });
    assert.equal(res.status, 403);
    assert.equal(
      (await student.agent.get("/api/blueprint/redeem-codes")).status,
      403,
    );
  } finally {
    c.close();
  }
});

test("student redeems valid code idempotently and progress reflects completion", async () => {
  const { c, admin, student, cycle } = await world();
  try {
    let res = await student.agent.get("/api/blueprint/roblox");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      completedDays: [false, false, false, false, false],
      pendingDays: [2, 3, 4, 5, 6],
    });

    const code = `ROB-${randomUUID()}`;
    res = await admin.agent.post("/api/blueprint/redeem-codes").send({
      codes: [code],
      userId: student.user.id,
      day: 2,
      expiresAt: FIXED_NOW + 3600000,
    });
    assert.equal(res.status, 201);

    res = await student.agent
      .post("/api/blueprint/roblox/redeem")
      .send({ code });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      ok: true,
      day: 2,
      completed: true,
      node: "roblox",
    });

    let progress = c.db
      .prepare(
        "SELECT * FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND day=2 AND node='roblox'",
      )
      .all(student.user.id, cycle.id);
    assert.equal(progress.length, 1);
    const redeemed = c.db
      .prepare("SELECT redeemed_at FROM roblox_codes WHERE code=?")
      .get(code);
    assert.equal(redeemed.redeemed_at, FIXED_NOW);

    res = await student.agent
      .post("/api/blueprint/roblox/redeem")
      .send({ code });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { ok: true, idempotent: true, day: 2 });
    progress = c.db
      .prepare(
        "SELECT * FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND day=2 AND node='roblox'",
      )
      .all(student.user.id, cycle.id);
    assert.equal(progress.length, 1);

    res = await student.agent.get("/api/blueprint/roblox");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      completedDays: [true, false, false, false, false],
      pendingDays: [3, 4, 5, 6],
    });
  } finally {
    c.close();
  }
});

test("invalid, expired, and cross-student codes are rejected", async () => {
  const { c, admin, guru, student, cycle } = await world();
  try {
    const other = await enrollStudent(c, admin, cycle, guru.user, "other");

    let res = await student.agent
      .post("/api/blueprint/roblox/redeem")
      .send({ code: `MISSING-${randomUUID()}` });
    assert.equal(res.status, 404);
    assert.equal(res.body.code, "INVALID_CODE");

    const expiredCode = `ROB-${randomUUID()}`;
    res = await admin.agent.post("/api/blueprint/redeem-codes").send({
      codes: [expiredCode],
      userId: student.user.id,
      day: 2,
      expiresAt: new Date(FIXED_NOW - 1000).toISOString(),
    });
    assert.equal(res.status, 201);
    res = await student.agent
      .post("/api/blueprint/roblox/redeem")
      .send({ code: expiredCode });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "EXPIRED");

    const otherCode = `ROB-${randomUUID()}`;
    res = await admin.agent.post("/api/blueprint/redeem-codes").send({
      codes: [otherCode],
      userId: other.user.id,
      day: 2,
    });
    assert.equal(res.status, 201);
    res = await student.agent
      .post("/api/blueprint/roblox/redeem")
      .send({ code: otherCode });
    assert.equal(res.status, 403);
    assert.equal(
      c.db
        .prepare(
          "SELECT COUNT(*) n FROM blueprint_node_progress WHERE user_id=? AND node='roblox'",
        )
        .get(student.user.id).n,
      0,
    );
  } finally {
    c.close();
  }
});

test("code for a locked day is rejected with prerequisite", async () => {
  const { c, admin, student, cycle } = await world();
  try {
    const code = `ROB-${randomUUID()}`;
    let res = await admin.agent.post("/api/blueprint/redeem-codes").send({
      codes: [code],
      userId: student.user.id,
      day: 3,
    });
    assert.equal(res.status, 201);

    res = await student.agent
      .post("/api/blueprint/roblox/redeem")
      .send({ code });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "LOCKED");
    assert.deepEqual(res.body.prerequisite, {
      type: "completion",
      day: 2,
    });
    assert.equal(
      c.db
        .prepare(
          "SELECT COUNT(*) n FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND day=3 AND node='roblox'",
        )
        .get(student.user.id, cycle.id).n,
      0,
    );
  } finally {
    c.close();
  }
});
