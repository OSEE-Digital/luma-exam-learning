import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { installBlueprint } from "../server/blueprint.js";
import { installBlueprintSessions } from "../server/blueprintSessions.js";

const FIXED_MS = Date.parse("2026-12-10T03:00:00.000Z");

async function register(c, name, role = "murid") {
  const agent = request.agent(c.app);
  const r = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  if (role !== "murid")
    c.db
      .prepare("UPDATE users SET role=? WHERE id=?")
      .run(role, r.body.user.id);
  return { agent, user: { ...r.body.user, role } };
}

async function setup() {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED_MS });
  installBlueprint({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
    requireRole: c.requireRole,
  });
  installBlueprintSessions({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
    requireRole: c.requireRole,
  });

  const admin = await register(c, "Admin", "admin");
  const student = await register(c, "Siswa", "murid");
  const cycleId = randomUUID();
  c.db
    .prepare(
      "INSERT INTO cycles(id,day1_date,label,status,created_at) VALUES(?,?,?, 'active', ?)",
    )
    .run(cycleId, "2026-12-07", "Cycle Test", FIXED_MS);
  c.db
    .prepare(
      "INSERT INTO enrollments(id,user_id,cycle_id,teacher_id,day1_date,status,created_at) VALUES(?,?,?,NULL,?, 'active', ?)",
    )
    .run(randomUUID(), student.user.id, cycleId, "2026-12-07", FIXED_MS);

  const enabled = await admin.agent
    .patch(`/api/admin/cycles/${cycleId}/blueprint`)
    .send({ enabled: true });
  assert.equal(enabled.status, 200);

  return { c, admin, student, cycleId };
}

const createSession = (admin, body) =>
  admin.agent.post("/api/blueprint/sessions").send(body);

test("staff creates live briefing day 1 and mentor check-ups day 3 and 6 with jitsi default URLs", async () => {
  const { c, admin, cycleId } = await setup();
  try {
    const domain = process.env.VC_DOMAIN || "meet.jit.si";
    const prefix = `https://${domain}/sinau-${cycleId.slice(0, 8)}`;

    const live = await createSession(admin, {
      cycleId,
      kind: "live_briefing",
      day: 1,
    });
    assert.equal(live.status, 201);
    assert.equal(live.body.session.cycleId, cycleId);
    assert.equal(live.body.session.kind, "live_briefing");
    assert.equal(live.body.session.day, 1);
    assert.equal(live.body.session.provider, "jitsi");
    assert.equal(live.body.session.joinUrl, `${prefix}-live_briefing-1`);
    assert.equal(live.body.session.externalMeetingId, null);
    assert.equal(live.body.session.scheduledAt, null);
    assert.equal(live.body.session.startedAt, null);
    assert.ok(live.body.session.id);

    const day3 = await createSession(admin, {
      cycleId,
      kind: "mentor_checkup",
      day: 3,
      scheduledAt: "2026-12-12T04:00:00.000Z",
    });
    assert.equal(day3.status, 201);
    assert.equal(day3.body.session.kind, "mentor_checkup");
    assert.equal(day3.body.session.day, 3);
    assert.equal(day3.body.session.joinUrl, `${prefix}-mentor_checkup-3`);
    assert.equal(
      day3.body.session.scheduledAt,
      Date.parse("2026-12-12T04:00:00.000Z"),
    );

    const day6 = await createSession(admin, {
      cycleId,
      kind: "mentor_checkup",
      day: 6,
    });
    assert.equal(day6.status, 201);
    assert.equal(day6.body.session.kind, "mentor_checkup");
    assert.equal(day6.body.session.day, 6);
    assert.equal(day6.body.session.joinUrl, `${prefix}-mentor_checkup-6`);
  } finally {
    c.close();
  }
});

test("invalid kind/day combinations and invalid provider/url are rejected", async () => {
  const { c, admin, cycleId } = await setup();
  try {
    const invalidDay = await createSession(admin, {
      cycleId,
      kind: "live_briefing",
      day: 3,
    });
    assert.equal(invalidDay.status, 400);

    const invalidMentorDay = await createSession(admin, {
      cycleId,
      kind: "mentor_checkup",
      day: 1,
    });
    assert.equal(invalidMentorDay.status, 400);

    const invalidMentorDay2 = await createSession(admin, {
      cycleId,
      kind: "mentor_checkup",
      day: 2,
    });
    assert.equal(invalidMentorDay2.status, 400);

    const invalidKind = await createSession(admin, {
      cycleId,
      kind: "other",
      day: 1,
    });
    assert.equal(invalidKind.status, 400);

    const invalidProvider = await createSession(admin, {
      cycleId,
      kind: "live_briefing",
      day: 1,
      provider: "meet",
    });
    assert.equal(invalidProvider.status, 400);

    const invalidUrl = await createSession(admin, {
      cycleId,
      kind: "live_briefing",
      day: 1,
      joinUrl: "javascript:alert(1)",
    });
    assert.equal(invalidUrl.status, 400);
  } finally {
    c.close();
  }
});

test("student lists sessions for their active cycle with joined flag", async () => {
  const { c, admin, student, cycleId } = await setup();
  try {
    for (const [kind, day] of [
      ["live_briefing", 1],
      ["mentor_checkup", 3],
      ["mentor_checkup", 6],
    ]) {
      const created = await createSession(admin, { cycleId, kind, day });
      assert.equal(created.status, 201);
    }

    const res = await student.agent.get("/api/blueprint/sessions");
    assert.equal(res.status, 200);
    assert.equal(res.body.sessions.length, 3);
    assert.deepEqual(
      res.body.sessions.map((s) => s.day),
      [1, 3, 6],
    );
    for (const session of res.body.sessions) {
      assert.equal(session.cycleId, cycleId);
      assert.equal(session.provider, "jitsi");
      assert.ok(session.joinUrl);
      assert.equal(session.joined, false);
    }

    const staffAll = await admin.agent.get("/api/blueprint/sessions");
    assert.equal(staffAll.status, 200);
    assert.equal(staffAll.body.sessions.length, 3);

    const filtered = await admin.agent
      .get("/api/blueprint/sessions")
      .query({ cycleId });
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.sessions.length, 3);
  } finally {
    c.close();
  }
});

test("student join records attendance and staff can read attendance", async () => {
  const { c, admin, student, cycleId } = await setup();
  try {
    const created = await createSession(admin, {
      cycleId,
      kind: "live_briefing",
      day: 1,
    });
    const sessionId = created.body.session.id;

    const joined = await student.agent
      .post(`/api/blueprint/sessions/${sessionId}/join`)
      .send({});
    assert.equal(joined.status, 200);
    assert.equal(joined.body.provider, "jitsi");
    assert.equal(joined.body.joinUrl, created.body.session.joinUrl);

    const again = await student.agent
      .post(`/api/blueprint/sessions/${sessionId}/join`)
      .send({});
    assert.equal(again.status, 200);

    const listed = await student.agent.get("/api/blueprint/sessions");
    assert.equal(listed.status, 200);
    const found = listed.body.sessions.find((s) => s.id === sessionId);
    assert.equal(found.joined, true);

    const attendance = await admin.agent.get(
      `/api/blueprint/sessions/${sessionId}/attendance`,
    );
    assert.equal(attendance.status, 200);
    assert.equal(attendance.body.session.id, sessionId);
    assert.equal(attendance.body.session.startedAt, FIXED_MS);
    assert.equal(attendance.body.attendance.length, 1);
    assert.deepEqual(attendance.body.attendance[0], {
      userId: student.user.id,
      name: "Siswa",
      joinedAt: FIXED_MS,
    });

    const studentAttendance = await student.agent.get(
      `/api/blueprint/sessions/${sessionId}/attendance`,
    );
    assert.equal(studentAttendance.status, 403);
  } finally {
    c.close();
  }
});

test("zoom provider without joinUrl is unavailable on join with 409", async () => {
  const { c, admin, student, cycleId } = await setup();
  try {
    const created = await createSession(admin, {
      cycleId,
      kind: "live_briefing",
      day: 1,
      provider: "zoom",
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.session.provider, "zoom");
    assert.equal(created.body.session.joinUrl, null);

    const joined = await student.agent
      .post(`/api/blueprint/sessions/${created.body.session.id}/join`)
      .send({});
    assert.equal(joined.status, 409);
    assert.deepEqual(joined.body, {
      error: "Link kelas belum tersedia.",
      code: "UNAVAILABLE",
    });
  } finally {
    c.close();
  }
});

test("zoom provider with joinUrl returns it on join", async () => {
  const { c, admin, student, cycleId } = await setup();
  try {
    const zoomUrl = "https://zoom.us/j/123456789";
    const created = await createSession(admin, {
      cycleId,
      kind: "mentor_checkup",
      day: 3,
      provider: "zoom",
      joinUrl: zoomUrl,
      externalMeetingId: "123456789",
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.session.provider, "zoom");
    assert.equal(created.body.session.joinUrl, zoomUrl);
    assert.equal(created.body.session.externalMeetingId, "123456789");

    const joined = await student.agent
      .post(`/api/blueprint/sessions/${created.body.session.id}/join`)
      .send({});
    assert.equal(joined.status, 200);
    assert.deepEqual(joined.body, { joinUrl: zoomUrl, provider: "zoom" });
  } finally {
    c.close();
  }
});

test("student not enrolled in the session cycle cannot join", async () => {
  const { c, admin, student } = await setup();
  try {
    const otherCycleId = randomUUID();
    c.db
      .prepare(
        "INSERT INTO cycles(id,day1_date,label,status,created_at) VALUES(?,?,?, 'active', ?)",
      )
      .run(otherCycleId, "2026-12-14", "Cycle Lain", FIXED_MS);

    const created = await createSession(admin, {
      cycleId: otherCycleId,
      kind: "live_briefing",
      day: 1,
    });
    assert.equal(created.status, 201);

    const joined = await student.agent
      .post(`/api/blueprint/sessions/${created.body.session.id}/join`)
      .send({});
    assert.equal(joined.status, 403);

    const unenrolled = await register(c, "Tanpa Cycle", "murid");
    const list = await unenrolled.agent.get("/api/blueprint/sessions");
    assert.equal(list.status, 403);
    assert.equal(list.body.code, "NOT_ENROLLED");
  } finally {
    c.close();
  }
});

test("student cannot create sessions or read attendance", async () => {
  const { c, admin, student, cycleId } = await setup();
  try {
    const denied = await createSession(student, {
      cycleId,
      kind: "live_briefing",
      day: 1,
    });
    assert.equal(denied.status, 403);
    assert.equal(denied.body.code, "FORBIDDEN");

    const created = await createSession(admin, {
      cycleId,
      kind: "live_briefing",
      day: 1,
    });
    const attendance = await student.agent.get(
      `/api/blueprint/sessions/${created.body.session.id}/attendance`,
    );
    assert.equal(attendance.status, 403);
  } finally {
    c.close();
  }
});

test("join returns 404 for unknown session", async () => {
  const { c, student } = await setup();
  try {
    const joined = await student.agent
      .post(`/api/blueprint/sessions/${randomUUID()}/join`)
      .send({});
    assert.equal(joined.status, 404);
  } finally {
    c.close();
  }
});
