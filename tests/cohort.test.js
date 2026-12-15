import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { upcomingMonday, dayNumber } from "../server/cohort.js";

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
function asAdmin(c, user) {
  c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(user.id);
}

test("role defaults to murid and role-gated endpoints reject non-admins", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => WED });
  try {
    const { agent, user } = await register(c);
    assert.equal(user.role, "murid");
    assert.equal((await agent.get("/api/me")).body.user.role, "murid");
    assert.equal((await request(c.app).get("/api/roadmap")).status, 401);
    const roadmap = await agent.get("/api/roadmap");
    assert.equal(roadmap.status, 403);
    assert.equal(roadmap.body.code, "NOT_ENROLLED");
    assert.equal((await agent.get("/api/admin/users")).status, 403);
    assert.equal((await agent.post("/api/admin/cycles").send({})).status, 403);
  } finally {
    c.close();
  }
});

test("admin manages users and changes roles", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => WED });
  try {
    const { agent, user } = await register(c, "Root");
    asAdmin(c, user);
    const created = await agent.post("/api/admin/users").send({
      name: "Guru Satu",
      email: "guru1@example.test",
      password: "Synthetic-passphrase!",
      dailyGoal: 20,
      role: "guru",
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.user.role, "guru");
    const list = await agent.get("/api/admin/users");
    assert.equal(list.status, 200);
    assert.ok(list.body.users.some((u) => u.role === "guru"));
    assert.ok(
      (await agent.post("/api/admin/users").send({ role: "nope" })).status ===
        400,
    );
    const promoted = await agent
      .patch(`/api/admin/users/${created.body.user.id}`)
      .send({ role: "murid" });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.body.user.role, "murid");
  } finally {
    c.close();
  }
});

test("cycle math follows Monday-start and Sunday cutoff", () => {
  assert.equal(upcomingMonday("2026-12-13"), "2026-12-14"); // Sunday -> next day
  assert.equal(upcomingMonday("2026-12-14"), "2026-12-21"); // Monday -> next week
  assert.equal(upcomingMonday("2026-12-12"), "2026-12-14"); // Saturday -> Monday
  assert.equal(dayNumber("2026-12-07", "2026-12-09"), 3);
  assert.equal(dayNumber("2026-12-07", "2026-12-14"), 8);
});

test("admin creates a Monday cycle, enrolls a student immutably, and the roadmap reflects the current day", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => WED });
  try {
    const admin = await register(c, "Root");
    asAdmin(c, admin.user);
    const guru = await admin.agent.post("/api/admin/users").send({
      name: "Guru Dua",
      email: "guru2@example.test",
      password: "Synthetic-passphrase!",
      dailyGoal: 20,
      role: "guru",
    });
    const student = await register(c, "Budi");

    const notMonday = await admin.agent
      .post("/api/admin/cycles")
      .send({ day1Date: "2026-12-08" });
    assert.equal(notMonday.status, 400);
    assert.equal(notMonday.body.code, "NOT_MONDAY");

    const cycle = await admin.agent
      .post("/api/admin/cycles")
      .send({ day1Date: "2026-12-07" });
    assert.equal(cycle.status, 201);
    assert.equal(cycle.body.cycle.day1_date, "2026-12-07");

    const enrolled = await admin.agent.post("/api/admin/enrollments").send({
      userId: student.user.id,
      teacherId: guru.body.user.id,
      cycleId: cycle.body.cycle.id,
    });
    assert.equal(enrolled.status, 201);
    assert.equal(enrolled.body.enrollment.day1Date, "2026-12-07");
    assert.equal(enrolled.body.enrollment.teacherId, guru.body.user.id);

    const twice = await admin.agent
      .post("/api/admin/enrollments")
      .send({ userId: student.user.id });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.code, "ALREADY_ENROLLED");

    const roadmap = await student.agent.get("/api/roadmap");
    assert.equal(roadmap.status, 200);
    assert.equal(roadmap.body.enrolled, true);
    assert.equal(roadmap.body.currentDay, 3);
    assert.equal(roadmap.body.days.length, 7);
    assert.equal(roadmap.body.days[0].type, "mockup_vc");
    assert.equal(roadmap.body.days[0].status, "past");
    assert.equal(roadmap.body.days[2].status, "current");
    assert.equal(roadmap.body.days[6].type, "official_test");
    assert.deepEqual(roadmap.body.days[1].subjects, [
      "Listening Comprehension",
      "Structure",
      "Written Expression",
      "Reading Comprehension",
    ]);
    assert.equal(roadmap.body.teacherId, guru.body.user.id);
  } finally {
    c.close();
  }
});
