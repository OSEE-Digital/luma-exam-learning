import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { installCertificate } from "../server/certificate.js";

const NODE_DAYS = [2, 3, 4, 5, 6];
const NODE_KEYS = ["listening", "structure", "written", "additional", "roblox"];
const FIXED_NOW = Date.parse("2026-10-25T03:00:00.000Z");

function setup() {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED_NOW });
  installCertificate({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
    requireRole: c.requireRole,
  });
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

function enroll(
  c,
  user,
  { cycleId = randomUUID(), day1Date = "2026-10-01" } = {},
) {
  const now = FIXED_NOW;
  c.db
    .prepare(
      "INSERT INTO cycles(id,day1_date,label,status,created_at) VALUES(?,?,?,?,?)",
    )
    .run(cycleId, day1Date, "Test Cycle", "active", now);
  c.db
    .prepare(
      "INSERT INTO enrollments(id,user_id,cycle_id,teacher_id,day1_date,status,created_at) VALUES(?,?,?,?,?,?,?)",
    )
    .run(randomUUID(), user.id, cycleId, null, day1Date, "active", now);
  return { cycleId, day1Date };
}

function insertDiagnostic(
  c,
  {
    userId,
    cycleId,
    type,
    attemptRef = randomUUID(),
    totalScore,
    subtopics = null,
    weakTopics = null,
    createdAt = FIXED_NOW,
  },
) {
  c.db
    .prepare(
      "INSERT INTO diagnostic_results(id,user_id,cycle_id,assessment_type,attempt_ref,total_score,subtopics,weak_topics,raw,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
    )
    .run(
      randomUUID(),
      userId,
      cycleId,
      type,
      attemptRef,
      totalScore ?? null,
      subtopics == null ? null : JSON.stringify(subtopics),
      weakTopics == null ? null : JSON.stringify(weakTopics),
      null,
      createdAt,
    );
}

function insertNodes(
  c,
  userId,
  cycleId,
  { days = NODE_DAYS, keys = NODE_KEYS } = {},
) {
  const stmt = c.db.prepare(
    "INSERT INTO blueprint_node_progress(id,user_id,cycle_id,day,node,completed_at) VALUES(?,?,?,?,?,?)",
  );
  for (const day of days) {
    for (const node of keys) {
      stmt.run(randomUUID(), userId, cycleId, day, node, FIXED_NOW);
    }
  }
}

function completeAll(c, userId, cycleId) {
  insertDiagnostic(c, { userId, cycleId, type: "pre_test", totalScore: 70 });
  insertDiagnostic(c, { userId, cycleId, type: "post_test", totalScore: 85 });
  insertNodes(c, userId, cycleId);
}

test("comparison covers pending, missing baseline, and both with deltas", async () => {
  const c = setup();
  try {
    const student = await register(c);
    const { cycleId } = enroll(c, student.user);

    let res = await student.agent.get("/api/blueprint/comparison");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      pre: null,
      post: null,
      missingBaseline: true,
      pending: true,
      deltas: null,
    });

    insertDiagnostic(c, {
      userId: student.user.id,
      cycleId,
      type: "pre_test",
      attemptRef: "pre-old",
      totalScore: 40,
      subtopics: { listening: 20, structure: 20 },
      createdAt: FIXED_NOW - 1000,
    });
    insertDiagnostic(c, {
      userId: student.user.id,
      cycleId,
      type: "pre_test",
      attemptRef: "pre-latest",
      totalScore: 70,
      subtopics: { listening: 60, structure: 80 },
      weakTopics: ["grammar"],
      createdAt: FIXED_NOW,
    });

    res = await student.agent.get("/api/blueprint/comparison");
    assert.equal(res.status, 200);
    assert.equal(res.body.pre.attemptRef, "pre-latest");
    assert.equal(res.body.pre.totalScore, 70);
    assert.deepEqual(res.body.pre.subtopics, { listening: 60, structure: 80 });
    assert.deepEqual(res.body.pre.weakTopics, ["grammar"]);
    assert.equal(res.body.pre.createdAt, FIXED_NOW);
    assert.equal(res.body.post, null);
    assert.equal(res.body.missingBaseline, false);
    assert.equal(res.body.pending, true);
    assert.equal(res.body.deltas, null);

    insertDiagnostic(c, {
      userId: student.user.id,
      cycleId,
      type: "post_test",
      attemptRef: "post-latest",
      totalScore: 85,
      subtopics: { listening: 75, structure: 90, written: 60 },
      weakTopics: [],
      createdAt: FIXED_NOW + 1000,
    });

    res = await student.agent.get("/api/blueprint/comparison");
    assert.equal(res.status, 200);
    assert.equal(res.body.post.attemptRef, "post-latest");
    assert.equal(res.body.missingBaseline, false);
    assert.equal(res.body.pending, false);
    assert.deepEqual(res.body.deltas, {
      total: 15,
      subtopics: { listening: 15, structure: 10, written: 60 },
    });
  } finally {
    c.close();
  }
});

test("completion below 100% does not issue a certificate", async () => {
  const c = setup();
  try {
    const student = await register(c);
    const { cycleId } = enroll(c, student.user);
    insertDiagnostic(c, {
      userId: student.user.id,
      cycleId,
      type: "pre_test",
      totalScore: 60,
    });
    insertDiagnostic(c, {
      userId: student.user.id,
      cycleId,
      type: "post_test",
      totalScore: 75,
    });
    insertNodes(c, student.user.id, cycleId, { days: [2, 3] });

    let res = await student.agent.get("/api/blueprint/completion");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      progress: {
        percent: 44,
        completed: 12,
        total: 27,
        preTest: true,
        postTest: true,
        nodesCompleted: 10,
      },
      certificate: null,
    });

    res = await student.agent.get("/api/blueprint/certificate");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      issued: false,
      progress: { percent: 44, completed: 12, total: 27 },
      certificate: null,
    });
    const count = c.db
      .prepare("SELECT COUNT(*) n FROM certificates WHERE user_id=?")
      .get(student.user.id).n;
    assert.equal(count, 0);
  } finally {
    c.close();
  }
});

test("full progress issues a single idempotent certificate", async () => {
  const c = setup();
  try {
    const student = await register(c);
    const { cycleId, day1Date } = enroll(c, student.user);
    completeAll(c, student.user.id, cycleId);

    const first = await student.agent.get("/api/blueprint/certificate");
    assert.equal(first.status, 200);
    assert.equal(first.body.issued, true);
    assert.deepEqual(first.body.progress, {
      percent: 100,
      completed: 27,
      total: 27,
    });
    assert.equal(first.body.certificate.studentName, student.user.name);
    assert.equal(first.body.certificate.cycleId, cycleId);
    assert.equal(first.body.certificate.day1Date, day1Date);
    assert.equal(first.body.certificate.issuedAt, FIXED_NOW);
    assert.ok(first.body.certificate.id);

    const second = await student.agent.get("/api/blueprint/certificate");
    const third = await student.agent.get("/api/blueprint/certificate");
    assert.equal(second.body.certificate.id, first.body.certificate.id);
    assert.equal(third.body.certificate.id, first.body.certificate.id);
    assert.equal(
      third.body.certificate.issuedAt,
      first.body.certificate.issuedAt,
    );

    const count = c.db
      .prepare(
        "SELECT COUNT(*) n FROM certificates WHERE user_id=? AND cycle_id=?",
      )
      .get(student.user.id, cycleId).n;
    assert.equal(count, 1);

    const completion = await student.agent.get("/api/blueprint/completion");
    assert.equal(completion.status, 200);
    assert.equal(completion.body.progress.percent, 100);
    assert.equal(completion.body.progress.completed, 27);
    assert.equal(completion.body.progress.preTest, true);
    assert.equal(completion.body.progress.postTest, true);
    assert.equal(completion.body.progress.nodesCompleted, 25);
    assert.deepEqual(completion.body.certificate, {
      id: first.body.certificate.id,
      issuedAt: FIXED_NOW,
    });
  } finally {
    c.close();
  }
});

test("students only access their own data and non-enrolled gets NOT_ENROLLED", async () => {
  const c = setup();
  try {
    const a = await register(c, "student-a");
    const b = await register(c, "student-b");
    const { cycleId } = enroll(c, a.user);
    c.db
      .prepare(
        "INSERT INTO enrollments(id,user_id,cycle_id,teacher_id,day1_date,status,created_at) VALUES(?,?,?,?,?,?,?)",
      )
      .run(
        randomUUID(),
        b.user.id,
        cycleId,
        null,
        "2026-10-01",
        "active",
        FIXED_NOW,
      );
    completeAll(c, a.user.id, cycleId);
    insertDiagnostic(c, {
      userId: a.user.id,
      cycleId,
      type: "pre_test",
      attemptRef: "a-pre",
      totalScore: 70,
    });

    const aCert = await a.agent.get("/api/blueprint/certificate");
    assert.equal(aCert.body.issued, true);

    const bComparison = await b.agent.get(
      `/api/blueprint/comparison?userId=${a.user.id}`,
    );
    assert.equal(bComparison.status, 200);
    assert.equal(bComparison.body.pre, null);
    assert.equal(bComparison.body.post, null);
    assert.equal(bComparison.body.missingBaseline, true);

    const bCompletion = await b.agent.get(
      `/api/blueprint/completion?userId=${a.user.id}`,
    );
    assert.equal(bCompletion.status, 200);
    assert.equal(bCompletion.body.progress.completed, 0);
    assert.equal(bCompletion.body.certificate, null);

    const bCert = await b.agent.get(
      `/api/blueprint/certificate?userId=${a.user.id}`,
    );
    assert.equal(bCert.status, 200);
    assert.equal(bCert.body.issued, false);
    assert.equal(bCert.body.certificate, null);

    const outsider = await register(c, "outsider");
    const denied = await outsider.agent.get("/api/blueprint/comparison");
    assert.equal(denied.status, 403);
    assert.equal(denied.body.code, "NOT_ENROLLED");
    const deniedCompletion = await outsider.agent.get(
      "/api/blueprint/completion",
    );
    assert.equal(deniedCompletion.status, 403);
    assert.equal(deniedCompletion.body.code, "NOT_ENROLLED");
    const deniedCert = await outsider.agent.get("/api/blueprint/certificate");
    assert.equal(deniedCert.status, 403);
    assert.equal(deniedCert.body.code, "NOT_ENROLLED");
  } finally {
    c.close();
  }
});

test("staff can list certificates with optional cycleId filter; students cannot", async () => {
  const c = setup();
  try {
    const student = await register(c, "student");
    const { cycleId } = enroll(c, student.user);
    completeAll(c, student.user.id, cycleId);
    const issued = await student.agent.get("/api/blueprint/certificate");
    assert.equal(issued.body.issued, true);

    const guru = await register(c, "guru");
    c.db.prepare("UPDATE users SET role='guru' WHERE id=?").run(guru.user.id);
    const admin = await register(c, "admin");
    c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin.user.id);
    enroll(c, admin.user, { day1Date: "2026-11-01" });

    let res = await guru.agent.get("/api/blueprint/certificates");
    assert.equal(res.status, 200);
    assert.equal(res.body.certificates.length, 1);
    assert.deepEqual(res.body.certificates[0], {
      id: issued.body.certificate.id,
      userId: student.user.id,
      studentName: student.user.name,
      cycleId,
      day1Date: "2026-10-01",
      issuedAt: FIXED_NOW,
    });

    res = await guru.agent.get(
      `/api/blueprint/certificates?cycleId=${cycleId}`,
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.certificates.length, 1);

    res = await guru.agent.get(
      `/api/blueprint/certificates?cycleId=${randomUUID()}`,
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.certificates.length, 0);

    res = await admin.agent.get("/api/blueprint/certificates");
    assert.equal(res.status, 200);
    assert.equal(res.body.certificates.length, 1);

    res = await student.agent.get("/api/blueprint/certificates");
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "FORBIDDEN");
  } finally {
    c.close();
  }
});
