import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";

const WED = Date.parse("2026-12-09T02:00:00.000Z");

async function register(c, name = "Ayu") {
  const agent = request.agent(c.app);
  const r = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  return { agent, user: r.body.user };
}
const setRole = (c, id, role) =>
  c.db.prepare("UPDATE users SET role=? WHERE id=?").run(role, id);

async function setup() {
  const c = createApp({ dbPath: ":memory:", now: () => WED });
  const admin = await register(c, "Root");
  setRole(c, admin.user.id, "admin");
  const guru = await register(c, "Guru");
  setRole(c, guru.user.id, "guru");
  const student = await register(c, "Budi");
  const cycle = await admin.agent
    .post("/api/admin/cycles")
    .send({ day1Date: "2026-12-07" });
  assert.equal(cycle.status, 201);
  const enroll = await admin.agent.post("/api/admin/enrollments").send({
    userId: student.user.id,
    teacherId: guru.user.id,
    cycleId: cycle.body.cycle.id,
  });
  assert.equal(enroll.status, 201);
  return {
    c,
    admin,
    guru,
    student,
    cycleId: cycle.body.cycle.id,
    enrollmentId: enroll.body.enrollment.id,
  };
}

test("teacher authors material + quiz, assigns to a day, and the student sees them on the roadmap", async () => {
  const s = await setup();
  try {
    const material = await s.guru.agent.post("/api/materials").send({
      type: "text",
      title: "Strategi main idea",
      section: "reading",
      body: "Baca topik tiap paragraf.",
    });
    assert.equal(material.status, 201);
    const quiz = await s.guru.agent.post("/api/quizzes").send({
      title: "Latihan Reading 1",
      section: "reading",
      questions: [
        {
          prompt: "Ibu kota Indonesia?",
          options: ["Jakarta", "Bandung", "Surabaya"],
          accepted: ["Jakarta"],
          explanation: "Jakarta adalah ibu kota.",
        },
      ],
    });
    assert.equal(quiz.status, 201);
    assert.equal(
      (
        await s.guru.agent.post("/api/assignments").send({
          cycleId: s.cycleId,
          day: 2,
          kind: "material",
          refId: material.body.material.id,
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await s.guru.agent.post("/api/assignments").send({
          cycleId: s.cycleId,
          day: 2,
          kind: "quiz",
          refId: quiz.body.quiz.id,
        })
      ).status,
      201,
    );

    let roadmap = await s.student.agent.get("/api/roadmap");
    assert.equal(roadmap.status, 200);
    const day2 = roadmap.body.days[1];
    assert.equal(day2.materials.length, 1);
    assert.equal(day2.materials[0].title, "Strategi main idea");
    assert.equal(day2.materials[0].completed, false);
    assert.equal(day2.quizzes.length, 1);
    assert.equal(day2.quizzes[0].id, quiz.body.quiz.id);

    assert.equal(
      (
        await s.student.agent
          .post(`/api/materials/${material.body.material.id}/complete`)
          .send({})
      ).status,
      200,
    );
    roadmap = await s.student.agent.get("/api/roadmap");
    assert.equal(roadmap.body.days[1].materials[0].completed, true);
  } finally {
    s.c.close();
  }
});

test("quiz run is server-graded, idempotent and returns feedback", async () => {
  const s = await setup();
  try {
    const quiz = await s.guru.agent.post("/api/quizzes").send({
      title: "Struktur 1",
      section: "structure",
      questions: [
        {
          prompt: "She ___ to school.",
          options: ["goes", "go", "going"],
          accepted: ["goes"],
          explanation: "Subjek tunggal → goes.",
        },
      ],
    });
    const start = await s.student.agent
      .post(`/api/quizzes/${quiz.body.quiz.id}/start`)
      .send({});
    assert.equal(start.status, 201);
    assert.equal(start.body.question.accepted, undefined);
    const requestId = randomUUID();
    const ans = await s.student.agent
      .post(`/api/quiz-attempts/${start.body.id}/answer`)
      .send({ step: 0, answer: "goes", requestId });
    assert.equal(ans.status, 200);
    assert.equal(ans.body.correct, true);
    assert.equal(ans.body.completed, true);
    assert.equal(ans.body.result.score, 1);
    assert.equal(ans.body.result.review[0].correct, true);
    const replay = await s.student.agent
      .post(`/api/quiz-attempts/${start.body.id}/answer`)
      .send({ step: 0, answer: "goes", requestId });
    assert.deepEqual(replay.body, ans.body);
  } finally {
    s.c.close();
  }
});

test("vouchers: admin uploads, assigns, student sees expiry, usage flips status", async () => {
  const s = await setup();
  try {
    const up = await s.admin.agent.post("/api/admin/vouchers").send({
      codes: ["MOCK-1", "OFF-1"],
      type: "mockup",
    });
    assert.equal(up.body.created, 2);
    const upOfficial = await s.admin.agent
      .post("/api/admin/vouchers")
      .send({ codes: ["OFF-2"], type: "official" });
    assert.equal(upOfficial.body.created, 1);
    const list = await s.admin.agent.get("/api/admin/vouchers");
    const mock = list.body.vouchers.find((v) => v.code === "MOCK-1");
    const official = list.body.vouchers.find((v) => v.code === "OFF-2");
    assert.equal(
      (
        await s.admin.agent
          .post(`/api/admin/vouchers/${mock.id}/assign`)
          .send({ enrollmentId: s.enrollmentId })
      ).status,
      200,
    );
    assert.equal(
      (
        await s.admin.agent
          .post(`/api/admin/vouchers/${official.id}/assign`)
          .send({ enrollmentId: s.enrollmentId })
      ).status,
      200,
    );
    let mine = await s.student.agent.get("/api/vouchers");
    assert.equal(mine.status, 200);
    assert.equal(mine.body.mockup.code, "MOCK-1");
    assert.equal(mine.body.official.code, "OFF-2");
    assert.equal(mine.body.official.expiresAt, "2027-01-06");
    assert.equal(mine.body.official.status, "active");

    await s.admin.agent
      .patch(`/api/admin/vouchers/${official.id}`)
      .send({ status: "used" });
    mine = await s.student.agent.get("/api/vouchers");
    assert.equal(mine.body.official.status, "used");
  } finally {
    s.c.close();
  }
});

test("class session join records attendance and teacher monitoring reflects progress", async () => {
  const s = await setup();
  try {
    const session = await s.guru.agent.post("/api/class-sessions").send({
      cycleId: s.cycleId,
      day: 3,
    });
    assert.equal(session.status, 201);
    assert.match(session.body.session.room_url, /^https:\/\//);
    const join = await s.student.agent
      .post(`/api/class-sessions/${session.body.session.id}/join`)
      .send({});
    assert.equal(join.status, 200);
    assert.ok(join.body.roomUrl);
    const att = await s.guru.agent.get(
      `/api/class-sessions/${session.body.session.id}/attendance`,
    );
    assert.ok(att.body.attendance.some((r) => r.userId === s.student.user.id));

    const students = await s.guru.agent.get("/api/teacher/students");
    assert.ok(
      students.body.students.some((x) => x.userId === s.student.user.id),
    );
    const detail = await s.guru.agent.get(
      `/api/teacher/students/${s.enrollmentId}`,
    );
    assert.equal(detail.status, 200);
    assert.equal(detail.body.currentDay, 3);
    assert.equal(detail.body.days[2].attendance, true);
    // A different guru cannot view this student
    const other = await register(s.c, "Guru Lain");
    setRole(s.c, other.user.id, "guru");
    assert.equal(
      (await other.agent.get(`/api/teacher/students/${s.enrollmentId}`)).status,
      403,
    );
  } finally {
    s.c.close();
  }
});

test("payment: pending order on register, admin confirm marks paid, webhook is guarded", async () => {
  const s = await setup();
  try {
    const mine = await s.student.agent.get("/api/orders/me");
    assert.equal(mine.status, 200);
    assert.equal(mine.body.order.status, "pending");
    const orders = await s.admin.agent.get("/api/admin/orders");
    const order = orders.body.orders.find(
      (o) => o.user_id === s.student.user.id,
    );
    assert.ok(order);
    assert.equal(
      (
        await s.admin.agent
          .post(`/api/admin/orders/${order.id}/confirm`)
          .send({})
      ).status,
      200,
    );
    assert.equal(
      (await s.student.agent.get("/api/orders/me")).body.order.status,
      "paid",
    );
    // webhook without configured secret
    assert.equal(
      (
        await request(s.c.app)
          .post("/api/payments/webhook")
          .send({ orderId: order.id, status: "paid" })
      ).status,
      503,
    );
  } finally {
    s.c.close();
  }
});
