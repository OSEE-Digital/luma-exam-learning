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
const setRole = (c, id, role) =>
  c.db.prepare("UPDATE users SET role=? WHERE id=?").run(role, id);

test("admin can list and delete bank questions; students cannot", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    const admin = await register(c, "Bank Admin");
    setRole(c, admin.user.id, "admin");
    const student = await register(c, "Student");
    const items = [
      {
        subject: "reading",
        payload: {
          kind: "choice",
          prompt: "Q1",
          options: ["a", "b"],
          accepted: ["a"],
        },
      },
      {
        subject: "structure",
        payload: {
          kind: "choice",
          prompt: "Q2",
          options: ["c", "d"],
          accepted: ["c"],
        },
      },
    ];
    const imp = await admin.agent
      .post("/api/admin/bank/import")
      .send({ items });
    assert.equal(imp.status, 201);
    assert.equal(imp.body.created, 2);

    const list = await admin.agent.get("/api/admin/bank/questions");
    assert.equal(list.status, 200);
    assert.equal(list.body.total, 2);
    assert.ok(list.body.questions.every((q) => q.payload?.prompt));
    assert.equal(
      (await student.agent.get("/api/admin/bank/questions")).status,
      403,
    );

    const target = list.body.questions[0];
    assert.equal(
      (
        await admin.agent
          .delete(`/api/admin/bank/questions/${target.id}`)
          .send({})
      ).status,
      200,
    );
    assert.equal(
      (await admin.agent.get("/api/admin/bank/questions")).body.total,
      1,
    );
    assert.equal(
      (await admin.agent.delete("/api/admin/bank/questions/nope").send({}))
        .status,
      404,
    );
  } finally {
    c.close();
  }
});

test("bank question list supports subject filter, search and pagination", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    const admin = await register(c, "Bank Admin 2");
    setRole(c, admin.user.id, "admin");
    const items = [];
    for (let i = 1; i <= 5; i += 1) {
      items.push({
        subject: "reading",
        payload: {
          kind: "choice",
          prompt: `Reading ${i}`,
          options: ["a", "b"],
          accepted: ["a"],
        },
      });
    }
    items.push({
      subject: "listening",
      payload: {
        kind: "choice",
        prompt: "Audio only",
        options: ["c", "d"],
        accepted: ["c"],
      },
    });
    await admin.agent.post("/api/admin/bank/import").send({ items });

    const page1 = await admin.agent.get(
      "/api/admin/bank/questions?subject=reading&pageSize=2&page=1",
    );
    assert.equal(page1.status, 200);
    assert.equal(page1.body.total, 5);
    assert.equal(page1.body.questions.length, 2);
    assert.equal(page1.body.pages, 3);

    const page3 = await admin.agent.get(
      "/api/admin/bank/questions?subject=reading&pageSize=2&page=3",
    );
    assert.equal(page3.body.questions.length, 1);

    const search = await admin.agent.get(
      "/api/admin/bank/questions?q=Reading%203",
    );
    assert.equal(search.body.total, 1);
    assert.match(search.body.questions[0].payload.prompt, /Reading 3/);
  } finally {
    c.close();
  }
});
