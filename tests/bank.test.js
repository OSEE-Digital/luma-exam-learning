import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { installBank, rotationWeek } from "../server/bank.js";

const SUBJECTS = ["listening", "structure", "written", "reading"];
const FIXED_MS = Date.parse("2026-12-09T02:00:00.000Z");
const WEEK_MS = 7 * 86400000;
const PASSWORD = "Synthetic-passphrase!";

function mount() {
  const clock = { ms: FIXED_MS };
  const c = createApp({ dbPath: ":memory:", now: () => clock.ms });
  installBank({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
    requireRole: c.requireRole,
  });
  return { c, clock };
}

async function register(c, name = "Ayu") {
  const email = `${randomUUID()}@example.test`;
  const agent = request.agent(c.app);
  const res = await agent
    .post("/api/auth/register")
    .send({ name, email, password: PASSWORD });
  assert.equal(res.status, 201);
  return { agent, user: res.body.user, email };
}

const setRole = (c, id, role) =>
  c.db.prepare("UPDATE users SET role=? WHERE id=?").run(role, id);

function enroll(c, userId) {
  const cycleId = randomUUID();
  c.db
    .prepare(
      "INSERT INTO cycles(id,day1_date,label,status,created_at) VALUES(?,?,?, 'active', ?)",
    )
    .run(cycleId, "2026-12-07", "Cycle Uji", FIXED_MS);
  const enrollmentId = randomUUID();
  c.db
    .prepare(
      "INSERT INTO enrollments(id,user_id,cycle_id,teacher_id,day1_date,status,created_at) VALUES(?,?,?,?,?, 'active', ?)",
    )
    .run(enrollmentId, userId, cycleId, null, "2026-12-07", FIXED_MS);
  return { cycleId, enrollmentId };
}

function makeItems(perSubject) {
  const items = [];
  for (const subject of SUBJECTS) {
    for (let i = 0; i < perSubject; i += 1) {
      items.push({
        subject,
        payload: {
          kind: "choice",
          prompt: `${subject}-${i + 1}`,
          options: ["A", "B"],
          accepted: [i % 2 ? "B" : "A"],
        },
      });
    }
  }
  return items;
}

async function importItems(agent, items) {
  let created = 0;
  const size = 40;
  for (let i = 0; i < items.length; i += size) {
    const res = await agent
      .post("/api/admin/bank/import")
      .send({ items: items.slice(i, i + size) });
    assert.equal(res.status, 201);
    created += res.body.created;
  }
  return created;
}

async function seeded() {
  const ctx = mount();
  const admin = await register(ctx.c, "Root");
  setRole(ctx.c, admin.user.id, "admin");
  const created = await importItems(admin.agent, makeItems(22));
  const murid = await register(ctx.c, "Budi");
  enroll(ctx.c, murid.user.id);
  return { ...ctx, admin, murid, created };
}

test("admin import stores only valid bank items", async () => {
  const { c } = mount();
  try {
    const admin = await register(c, "Root");
    setRole(c, admin.user.id, "admin");
    const res = await admin.agent.post("/api/admin/bank/import").send({
      items: [
        {
          subject: "listening",
          payload: {
            kind: "choice",
            prompt: "L1",
            options: ["A", "B"],
            accepted: ["A"],
          },
        },
        {
          subject: "reading",
          payload: {
            kind: "choice",
            prompt: "R1",
            options: ["C", "D"],
            accepted: ["D"],
          },
        },
        {
          subject: "math",
          payload: {
            kind: "choice",
            prompt: "X",
            options: ["A"],
            accepted: ["A"],
          },
        },
        {
          subject: "structure",
          payload: {
            kind: "choice",
            prompt: "S1",
            options: ["A", "B"],
            accepted: ["Z"],
          },
        },
        {
          subject: "written",
          payload: {
            kind: "text",
            prompt: "W1",
            options: ["A"],
            accepted: ["A"],
          },
        },
        { subject: "listening", payload: "not-an-object" },
      ],
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.created, 2);
    const stored = c.db
      .prepare("SELECT COUNT(*) AS n FROM question_bank")
      .get();
    assert.equal(stored.n, 2);
  } finally {
    c.close();
  }
});

test("enrolled murid receives a subject-grouped slice", async () => {
  const s = await seeded();
  try {
    assert.equal(s.created, 22 * SUBJECTS.length);
    const res = await s.murid.agent.get("/api/bank/slice");
    assert.equal(res.status, 200);
    assert.equal(res.body.rotationWeek, rotationWeek(FIXED_MS));
    assert.deepEqual(
      Object.keys(res.body.subjects).sort(),
      [...SUBJECTS].sort(),
    );
    for (const subject of SUBJECTS) {
      const slice = res.body.subjects[subject];
      assert.equal(slice.length, 20);
      for (const item of slice) {
        assert.equal(item.subject, subject);
        assert.ok(item.id);
        assert.equal(item.payload.kind, "choice");
        assert.ok(item.payload.options.includes(item.payload.accepted[0]));
      }
    }
  } finally {
    s.c.close();
  }
});

test("slice is stable within a week and changes the next week", async () => {
  const s = await seeded();
  try {
    const first = await s.murid.agent.get("/api/bank/slice");
    const again = await s.murid.agent.get("/api/bank/slice");
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.subjects, again.body.subjects);

    s.clock.ms = FIXED_MS + WEEK_MS;
    const login = await s.murid.agent
      .post("/api/auth/login")
      .send({ email: s.murid.email, password: PASSWORD });
    assert.equal(login.status, 200);

    const next = await s.murid.agent.get("/api/bank/slice");
    assert.equal(next.status, 200);
    assert.equal(next.body.rotationWeek, first.body.rotationWeek + 1);
    for (const subject of SUBJECTS) {
      assert.notDeepEqual(
        next.body.subjects[subject].map((i) => i.id),
        first.body.subjects[subject].map((i) => i.id),
      );
    }
  } finally {
    s.c.close();
  }
});

test("unenrolled murid is rejected with NOT_ENROLLED", async () => {
  const { c } = mount();
  try {
    const murid = await register(c, "Budi");
    const res = await murid.agent.get("/api/bank/slice");
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "NOT_ENROLLED");
  } finally {
    c.close();
  }
});

test("student cannot import bank items", async () => {
  const { c } = mount();
  try {
    const murid = await register(c, "Budi");
    const res = await murid.agent.post("/api/admin/bank/import").send({
      items: [
        {
          subject: "listening",
          payload: {
            kind: "choice",
            prompt: "L1",
            options: ["A", "B"],
            accepted: ["A"],
          },
        },
      ],
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "FORBIDDEN");
    assert.equal(
      c.db.prepare("SELECT COUNT(*) AS n FROM question_bank").get().n,
      0,
    );
  } finally {
    c.close();
  }
});

test("guru can inspect rotation windows and counts", async () => {
  const s = await seeded();
  try {
    const guru = await register(s.c, "Guru");
    setRole(s.c, guru.user.id, "guru");
    const res = await guru.agent.get("/api/admin/bank/rotation");
    assert.equal(res.status, 200);
    assert.equal(res.body.rotationWeek, rotationWeek(FIXED_MS));
    for (const subject of SUBJECTS) {
      assert.equal(res.body.counts[subject], 22);
      assert.equal(res.body.windows[subject].length, 20);
    }
    assert.equal(
      (await s.murid.agent.get("/api/admin/bank/rotation")).status,
      403,
    );
  } finally {
    s.c.close();
  }
});
