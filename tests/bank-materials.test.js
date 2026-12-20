import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";

const FIXED = Date.parse("2026-12-09T02:00:00.000Z");

async function register(c, name) {
  const agent = request.agent(c.app);
  const r = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  return { agent, user: r.body.user };
}

test("bank materials and questions are readable by guru without enrollment", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    const guru = await register(c, "Guru");
    c.db.prepare("UPDATE users SET role='guru' WHERE id=?").run(guru.user.id);

    c.db
      .prepare(
        "INSERT INTO bank_materials(id,kind,section,test_type,title,payload,created_at) VALUES(?,?,?,?,?,?,?)",
      )
      .run(
        "g1",
        "grammar",
        "tense",
        null,
        "Present Simple",
        JSON.stringify({ name: "Present Simple", rule: "base verb" }),
        Date.now(),
      );
    c.db
      .prepare(
        "INSERT INTO question_bank(id,subject,payload,created_at) VALUES(?,?,?,?)",
      )
      .run(
        "q1",
        "reading",
        JSON.stringify({
          kind: "choice",
          prompt: "What is the main idea?",
          options: ["A", "B"],
          accepted: ["A"],
        }),
        Date.now(),
      );

    const kinds = await guru.agent.get("/api/bank/materials");
    assert.equal(kinds.status, 200);
    assert.deepEqual(kinds.body.kinds, [{ kind: "grammar", count: 1 }]);

    const list = await guru.agent.get("/api/bank/materials/grammar");
    assert.equal(list.status, 200);
    assert.equal(list.body.items.length, 1);
    assert.equal(list.body.items[0].title, "Present Simple");

    const questions = await guru.agent.get("/api/admin/bank/questions");
    assert.equal(questions.status, 200);
    assert.equal(questions.body.total, 1);
  } finally {
    c.close();
  }
});

test("bank materials: enrollment gating, kinds counts, and kind listing", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    const admin = await register(c, "Admin");
    c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin.user.id);
    const student = await register(c, "Siswa");

    assert.equal((await request(c.app).get("/api/bank/materials")).status, 401);
    assert.equal((await student.agent.get("/api/bank/materials")).status, 403);

    const cycle = await admin.agent
      .post("/api/admin/cycles")
      .send({ day1Date: "2026-12-07" });
    assert.equal(cycle.status, 201);
    const enroll = await admin.agent.post("/api/admin/enrollments").send({
      userId: student.user.id,
      cycleId: cycle.body.cycle.id,
    });
    assert.equal(enroll.status, 201);

    const ins = c.db.prepare(
      "INSERT INTO bank_materials(id,kind,section,test_type,title,payload,created_at) VALUES(?,?,?,?,?,?,?)",
    );
    const now = Date.now();
    ins.run(
      "m1",
      "grammar",
      "tense",
      null,
      "Present Simple",
      JSON.stringify({ name: "Present Simple", rule: "base verb" }),
      now,
    );
    ins.run(
      "m2",
      "grammar",
      "tense",
      null,
      "Present Continuous",
      JSON.stringify({ name: "Present Continuous", rule: "be + ing" }),
      now + 1,
    );
    ins.run(
      "m3",
      "video",
      "listening",
      null,
      "Video A",
      JSON.stringify({ title: "Video A", youtube_id: "abc" }),
      now + 2,
    );

    const list = await student.agent.get("/api/bank/materials");
    assert.equal(list.status, 200);
    const kinds = Object.fromEntries(
      list.body.kinds.map((k) => [k.kind, k.count]),
    );
    assert.equal(kinds.grammar, 2);
    assert.equal(kinds.video, 1);

    const grammar = await student.agent.get("/api/bank/materials/grammar");
    assert.equal(grammar.status, 200);
    assert.equal(grammar.body.items.length, 2);
    assert.equal(grammar.body.items[0].title, "Present Simple");

    assert.equal(
      (await student.agent.get("/api/bank/materials/nope")).status,
      404,
    );
  } finally {
    c.close();
  }
});
