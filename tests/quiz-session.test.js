import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";

const FIXED_MS = Date.parse("2026-12-09T02:00:00.000Z");

async function setup() {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED_MS });
  const { installQuizSession } = await import("../server/quizSession.js");
  installQuizSession({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
  });
  return c;
}

async function register(c, name = "Budi") {
  const agent = request.agent(c.app);
  const r = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  return { agent, user: r.body.user };
}

function seed(c, count) {
  const insert = c.db.prepare(
    "INSERT INTO question_bank(id,subject,payload,created_at) VALUES(?,?,?,?)",
  );
  for (let i = 0; i < count; i++)
    insert.run(
      randomUUID(),
      "reading",
      JSON.stringify({
        kind: "choice",
        prompt: `Soal ${i + 1}`,
        options: ["A", "B", "C"],
        accepted: ["A"],
        explanation: `Penjelasan ${i + 1}`,
      }),
      FIXED_MS,
    );
}

const answer = (agent, id, step, value, requestId = randomUUID()) =>
  agent
    .post(`/api/quiz-sessions/${id}/answer`)
    .send({ step, answer: value, requestId });

test("start draws 10-20 questions, all-correct run completes, and replay is idempotent", async () => {
  const c = await setup();
  try {
    const { agent } = await register(c);
    seed(c, 12);
    const start = await agent.post("/api/quiz-sessions").send({});
    assert.equal(start.status, 201);
    assert.equal(typeof start.body.id, "string");
    assert.ok(start.body.total >= 10 && start.body.total <= 20);
    assert.equal(start.body.question.kind, "choice");
    assert.equal(start.body.question.accepted, undefined);
    assert.ok(Array.isArray(start.body.question.options));

    let last;
    let requestId;
    for (let step = 0; step < start.body.total; step++) {
      requestId = randomUUID();
      last = await answer(agent, start.body.id, step, "A", requestId);
      assert.equal(last.status, 200);
      assert.equal(last.body.correct, true);
    }
    assert.equal(last.body.completed, true);
    assert.equal(last.body.solved, start.body.total);
    assert.equal(last.body.result.score, start.body.total);
    assert.equal(last.body.result.total, start.body.total);
    assert.equal(last.body.result.accuracy, 100);
    assert.equal(last.body.result.review.length, start.body.total);
    assert.ok(
      last.body.result.review.every(
        (r) => r.correct === true && r.correctAnswer === "A",
      ),
    );

    const replay = await answer(
      agent,
      start.body.id,
      start.body.total - 1,
      "A",
      requestId,
    );
    assert.equal(replay.status, 200);
    assert.deepEqual(replay.body, last.body);

    const conflict = await answer(
      agent,
      start.body.id,
      start.body.total - 1,
      "B",
      requestId,
    );
    assert.equal(conflict.status, 409);

    const got = await agent.get(`/api/quiz-sessions/${start.body.id}`);
    assert.equal(got.status, 200);
    assert.equal(got.body.completed, true);
    assert.equal(got.body.step, start.body.total);
    assert.equal(got.body.solved, start.body.total);
    assert.equal(got.body.total, start.body.total);
    assert.equal(got.body.question, null);
    assert.equal(got.body.result.score, start.body.total);
  } finally {
    c.close();
  }
});

test("wrong answers requeue and sessions stay private to their owner", async () => {
  const c = await setup();
  try {
    seed(c, 10);
    const owner = await register(c, "Ayu");
    const other = await register(c, "Bima");
    const start = await owner.agent.post("/api/quiz-sessions").send({});
    assert.equal(start.status, 201);
    const total = start.body.total;

    const wrong = await answer(owner.agent, start.body.id, 0, "B");
    assert.equal(wrong.status, 200);
    assert.equal(wrong.body.correct, false);
    assert.equal(wrong.body.solved, 0);

    const stale = await answer(owner.agent, start.body.id, 0, "A");
    assert.equal(stale.status, 409);
    assert.equal(stale.body.code, "STALE_STEP");

    let last;
    for (let step = 1; step <= total; step++)
      last = await answer(owner.agent, start.body.id, step, "A");
    assert.equal(last.status, 200);
    assert.equal(last.body.completed, true);
    assert.equal(last.body.result.score, total);
    assert.equal(last.body.result.accuracy, 100);

    assert.equal(
      (await other.agent.get(`/api/quiz-sessions/${start.body.id}`)).status,
      404,
    );
    assert.equal(
      (await answer(other.agent, start.body.id, total, "A")).status,
      404,
    );

    const projected = await owner.agent.get(
      `/api/quiz-sessions/${start.body.id}`,
    );
    assert.equal(projected.body.completed, true);
    assert.equal(projected.body.mistakes, 1);
    assert.equal(projected.body.question, null);
  } finally {
    c.close();
  }
});

test("starting with fewer than ten bank rows yields BANK_INSUFFICIENT", async () => {
  const c = await setup();
  try {
    const { agent } = await register(c);
    seed(c, 9);
    const res = await agent.post("/api/quiz-sessions").send({});
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "BANK_INSUFFICIENT");
  } finally {
    c.close();
  }
});

test("summary, subject/count filtering, points/streak, power-ups, and abandon work end-to-end", async () => {
  const c = await setup();
  try {
    const { agent } = await register(c, "Citra");
    const insert = c.db.prepare(
      "INSERT INTO question_bank(id,subject,payload,created_at) VALUES(?,?,?,?)",
    );
    for (let i = 0; i < 12; i++) {
      insert.run(
        randomUUID(),
        "structure",
        JSON.stringify({
          kind: "choice",
          prompt: `Structure Q${i + 1}`,
          options: ["Right", "Wrong1", "Wrong2", "Wrong3"],
          accepted: ["Right"],
          explanation: `Expl ${i + 1}`,
        }),
        FIXED_MS,
      );
    }
    for (let i = 0; i < 10; i++) {
      insert.run(
        randomUUID(),
        "reading",
        JSON.stringify({
          kind: "choice",
          prompt: `Reading Q${i + 1}`,
          options: ["Right", "Wrong1", "Wrong2", "Wrong3"],
          accepted: ["Right"],
          explanation: `Reading Expl ${i + 1}`,
        }),
        FIXED_MS,
      );
    }

    const sum1 = await agent.get("/api/quiz-sessions/summary");
    assert.equal(sum1.status, 200);
    assert.equal(sum1.body.totalQuestions, 22);
    assert.equal(sum1.body.bySubject.structure, 12);
    assert.equal(sum1.body.bySubject.reading, 10);
    assert.equal(sum1.body.activeSession, null);

    const start = await agent
      .post("/api/quiz-sessions")
      .send({ subject: "structure", count: 12 });
    assert.equal(start.status, 201);
    assert.equal(start.body.subject, "structure");
    assert.equal(start.body.total, 12);
    assert.equal(start.body.question.subject, "structure");
    assert.deepEqual(start.body.powerups, { fifty: true, freeze: true });

    const sum2 = await agent.get("/api/quiz-sessions/summary");
    assert.equal(sum2.body.activeSession.id, start.body.id);
    assert.equal(sum2.body.activeSession.subject, "structure");

    // 50:50 powerup eliminates 2 wrong options, never the correct option
    const fifty = await agent
      .post(`/api/quiz-sessions/${start.body.id}/powerup`)
      .send({ type: "fifty" });
    assert.equal(fifty.status, 200);
    assert.equal(fifty.body.eliminatedOptions.length, 2);
    assert.ok(!fifty.body.eliminatedOptions.includes("Right"));
    assert.equal(fifty.body.powerups.fifty, false);
    assert.equal(fifty.body.powerups.freeze, true);

    // Persisted in session GET
    const resumed = await agent.get(`/api/quiz-sessions/${start.body.id}`);
    assert.deepEqual(
      resumed.body.question.eliminatedOptions,
      fifty.body.eliminatedOptions,
    );

    // Second 50:50 rejected with 409 POWERUP_USED
    const fiftyAgain = await agent
      .post(`/api/quiz-sessions/${start.body.id}/powerup`)
      .send({ type: "fifty" });
    assert.equal(fiftyAgain.status, 409);
    assert.equal(fiftyAgain.body.code, "POWERUP_USED");

    // Freeze powerup grants +10s
    const freeze = await agent
      .post(`/api/quiz-sessions/${start.body.id}/powerup`)
      .send({ type: "freeze" });
    assert.equal(freeze.status, 200);
    assert.equal(freeze.body.bonusSeconds, 10);
    assert.equal(freeze.body.powerups.freeze, false);

    // Answer first 2 correctly: points grow with streak
    const a0 = await answer(agent, start.body.id, 0, "Right");
    assert.equal(a0.status, 200);
    assert.equal(a0.body.pointsEarned, 100);
    assert.equal(a0.body.streak, 1);

    const a1 = await answer(agent, start.body.id, 1, "Right");
    assert.equal(a1.status, 200);
    assert.equal(a1.body.pointsEarned, 110);
    assert.equal(a1.body.points, 210);
    assert.equal(a1.body.streak, 2);

    // Abandon active session clears activeSession
    const del = await agent
      .delete(`/api/quiz-sessions/${start.body.id}`)
      .send({});
    assert.equal(del.status, 200);
    const sum3 = await agent.get("/api/quiz-sessions/summary");
    assert.equal(sum3.body.activeSession, null);
  } finally {
    c.close();
  }
});
