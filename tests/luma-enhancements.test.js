import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../server/app.js";

const teacherPayload = {
  name: "Bu Clara",
  email: "clara.guru@example.test",
  password: "Teacher-secret-pass!",
  role: "teacher",
  avatarId: "bear-mentor",
  bio: "Guru TOEFL ITP & IELTS OSEE",
};

const studentPayload = {
  name: "Dito",
  email: "dito.murid@example.test",
  password: "Student-secret-pass!",
  role: "student",
  avatarId: "fox-explorer",
  bio: "Target ITP 550",
};

test("student & teacher profile setup supports nickname, role, avatar character and bio with strict validation", async () => {
  const c = createApp({ dbPath: ":memory:" });
  try {
    const teacher = request.agent(c.app);
    const rT = await teacher.post("/api/auth/register").send(teacherPayload);
    assert.equal(rT.status, 201);
    assert.equal(rT.body.user.role, "teacher");
    assert.equal(rT.body.user.avatarId, "bear-mentor");
    assert.equal(rT.body.user.bio, "Guru TOEFL ITP & IELTS OSEE");

    const student = request.agent(c.app);
    const rS = await student.post("/api/auth/register").send(studentPayload);
    assert.equal(rS.status, 201);
    assert.equal(rS.body.user.role, "student");
    assert.equal(rS.body.user.avatarId, "fox-explorer");

    // Profile update: change nickname & avatar character
    const up = await student.patch("/api/profile").send({
      name: "Dito Keren",
      dailyGoal: 30,
      avatarId: "panda-coder",
      bio: "Target 600",
    });
    assert.equal(up.status, 200);
    assert.equal(up.body.user.name, "Dito Keren");
    assert.equal(up.body.user.avatarId, "panda-coder");
    assert.equal(up.body.user.role, "student");

    // Reject invalid avatarId and invalid role
    assert.equal(
      (await student.patch("/api/profile").send({ avatarId: "hacker-svg" })).status,
      400,
    );
    assert.equal(
      (await student.patch("/api/profile").send({ role: "superadmin" })).status,
      400,
    );

    // Teachers list exposes only teachers
    const list = await student.get("/api/teachers");
    assert.equal(list.status, 200);
    assert.equal(list.body.teachers.length, 1);
    assert.equal(list.body.teachers[0].name, "Bu Clara");
    assert.equal(list.body.teachers[0].avatarId, "bear-mentor");
  } finally {
    c.close();
  }
});

test("quiz engine enforces 10-20 question sessions, power-ups, server-authoritative grading, custom teacher bank, and live PIN rooms", async () => {
  const c = createApp({ dbPath: ":memory:" });
  try {
    const teacher = request.agent(c.app);
    await teacher.post("/api/auth/register").send(teacherPayload);

    const student = request.agent(c.app);
    await student.post("/api/auth/register").send(studentPayload);

    // Built-in decks exist & never leak answer keys
    const decksRes = await student.get("/api/quizzes/decks");
    assert.equal(decksRes.status, 200);
    assert.ok(decksRes.body.decks.length >= 12);
    assert.ok(!JSON.stringify(decksRes.body).includes("correctIndex"));

    // Student cannot create custom bank soal
    const forbidden = await student.post("/api/quizzes/decks").send({
      title: "Hack Bank",
      questions: [
        { question: "1 + 1 = ?", options: ["1", "2"], answer: "B" },
      ],
    });
    assert.equal(forbidden.status, 403);

    // Teacher creates a 12-question bank soal (simulating Om Leo's bank soal import)
    const bankQs = Array.from({ length: 12 }, (_, i) => ({
      question: `Sample grammar question #${i + 1}: She ___ to class every day.`,
      options: ["go", "goes", "going", "gone"],
      answer: "B",
      explanation: "Third-person singular present simple takes -es ('goes').",
    }));
    const created = await teacher.post("/api/quizzes/decks").send({
      title: "Bank Soal Om Leo — Batch 1",
      category: "TOEFL ITP",
      timeLimit: 20,
      questions: bankQs,
    });
    assert.equal(created.status, 201);
    const customDeckId = created.body.deck.id;
    assert.equal(created.body.deck.questionCount, 12);

    // Start solo quiz requesting 10 questions (clamped 10..20)
    const startRes = await student.post("/api/quizzes/sessions").send({
      deckId: customDeckId,
      questionCount: 10,
      timeLimitSec: 20,
    });
    assert.equal(startRes.status, 201);
    let sess = startRes.body.session;
    assert.equal(sess.total, 10);
    assert.equal(sess.question.correctIndex, undefined);

    // Power-ups: 50:50 + double + freeze work once, reject reuse with 409
    const p50 = await student
      .post(`/api/quizzes/sessions/${sess.id}/powerup`)
      .send({ type: "fifty" });
    assert.equal(p50.status, 200);
    assert.equal(p50.body.eliminatedIndices.length, 2);
    assert.ok(!p50.body.eliminatedIndices.includes(1)); // never eliminates correctIndex=1

    const p50Again = await student
      .post(`/api/quizzes/sessions/${sess.id}/powerup`)
      .send({ type: "fifty" });
    assert.equal(p50Again.status, 409);

    const p2x = await student
      .post(`/api/quizzes/sessions/${sess.id}/powerup`)
      .send({ type: "double" });
    assert.equal(p2x.status, 200);
    assert.equal(p2x.body.doubleActive, true);

    // Complete all 10 questions cleanly
    let lastReply;
    for (let step = 0; step < 10; step++) {
      const ans = await student
        .post(`/api/quizzes/sessions/${sess.id}/answer`)
        .send({ step, choiceIndex: 1, elapsedMs: 3000 });
      assert.equal(ans.status, 200);
      assert.equal(ans.body.correct, true);
      if (step === 0) assert.ok(ans.body.pointsEarned >= 200); // 2x boost applied
      lastReply = ans.body;
    }
    assert.equal(lastReply.completed, true);
    assert.ok(lastReply.xpAwarded >= 20);
    assert.equal((await student.get("/api/me")).body.user.xp, lastReply.xpAwarded);

    // Live PIN Room flow: Teacher hosts, Student joins and appears on leaderboard
    const roomRes = await teacher.post("/api/quizzes/rooms").send({
      deckId: customDeckId,
      questionCount: 10,
    });
    assert.equal(roomRes.status, 201);
    const pin = roomRes.body.room.code;
    assert.match(pin, /^\d{6}$/);

    const joinRes = await student
      .post(`/api/quizzes/rooms/${pin}/join`)
      .send({});
    assert.equal(joinRes.status, 201);
    const roomSessId = joinRes.body.session.id;

    await student
      .post(`/api/quizzes/sessions/${roomSessId}/answer`)
      .send({ step: 0, choiceIndex: 1, elapsedMs: 2500 });

    const lbRes = await teacher.get(`/api/quizzes/rooms/${pin}`);
    assert.equal(lbRes.status, 200);
    assert.equal(lbRes.body.room.leaderboard.length, 1);
    assert.equal(lbRes.body.room.leaderboard[0].name, "Dito");
    assert.equal(lbRes.body.room.leaderboard[0].avatarId, "fox-explorer");
    assert.ok(lbRes.body.room.leaderboard[0].score > 0);
  } finally {
    c.close();
  }
});

test("live chat routes student messages to chosen teacher or admin, isolates threads, and exposes AnyChat config + CSP", async () => {
  const widgetId = "abc12345-6789-4def-8012-3456789abcde";
  const c = createApp({
    dbPath: ":memory:",
    anychatWidgetId: widgetId,
    supportWhatsapp: "0821-4009988",
  });
  try {
    const teacher = request.agent(c.app);
    const tReg = await teacher.post("/api/auth/register").send(teacherPayload);
    const teacherId = tReg.body.user.id;

    const student = request.agent(c.app);
    await student.post("/api/auth/register").send(studentPayload);

    const bystander = request.agent(c.app);
    await bystander.post("/api/auth/register").send({
      name: "Bima",
      email: "bima@example.test",
      password: "Bystander-secret-pass!",
    });

    // Check AnyChat config + CSP header
    const cfg = await student.get("/api/chat/config");
    assert.equal(cfg.status, 200);
    assert.equal(cfg.body.anychatEnabled, true);
    assert.equal(cfg.body.anychatWidgetId, widgetId);
    assert.equal(cfg.body.supportWhatsapp, "628214009988");
    assert.match(
      cfg.headers["content-security-policy"],
      /script-src 'self' https:\/\/api\.anychat\.one/,
    );

    // Student sends message to specific Teacher
    const tThread = await student.post("/api/chat/threads").send({
      targetType: "teacher",
      teacherId,
      message: "Bu, nomor 7 bagian Structure maksudnya gimana?",
    });
    assert.equal(tThread.status, 201);
    const tid = tThread.body.thread.id;

    // Teacher sees thread in inbox and replies
    const inbox = await teacher.get("/api/chat/threads?scope=inbox");
    assert.equal(inbox.status, 200);
    assert.equal(inbox.body.threads.length, 1);
    assert.equal(inbox.body.threads[0].id, tid);

    const reply = await teacher.post(`/api/chat/threads/${tid}/messages`).send({
      body: "Perhatikan subject utamanya sebelum frasa preposisi ya!",
    });
    assert.equal(reply.status, 201);

    // Student reads both messages
    const msgs = await student.get(`/api/chat/threads/${tid}/messages`);
    assert.equal(msgs.status, 200);
    assert.equal(msgs.body.messages.length, 2);
    assert.equal(msgs.body.messages[1].senderRole, "teacher");

    // Bystander cannot read someone else's thread
    assert.equal(
      (await bystander.get(`/api/chat/threads/${tid}/messages`)).status,
      404,
    );

    // Student creates Admin / webapp issue thread
    const aThread = await student.post("/api/chat/threads").send({
      targetType: "admin",
      message: "Audio listening tidak muncul di browser HP saya.",
    });
    assert.equal(aThread.status, 201);
    assert.equal(aThread.body.thread.targetType, "admin");
  } finally {
    c.close();
  }
});
