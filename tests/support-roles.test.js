import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";

const NOW = Date.parse("2026-12-10T03:00:00.000Z");

async function register(app, name) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(res.status, 201);
  return { agent, user: res.body.user };
}

test("legacy null-teacher messages are visible to the right guru and admin replies appear in guru threads", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => NOW });
  try {
    const student = await register(c.app, "Murid Legacy");
    const guru1 = await register(c.app, "Guru Satu");
    c.db.prepare("UPDATE users SET role='guru' WHERE id=?").run(guru1.user.id);
    const guru2 = await register(c.app, "Guru Dua");
    c.db.prepare("UPDATE users SET role='guru' WHERE id=?").run(guru2.user.id);
    const admin = await register(c.app, "Admin Satu");
    c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin.user.id);
    c.db
      .prepare("UPDATE users SET teacher_id=? WHERE id=?")
      .run(guru1.user.id, student.user.id);

    // Legacy message sent before teacher_id was persisted.
    c.db
      .prepare(
        "INSERT INTO support_messages(id,user_id,recipient_role,teacher_id,body,provider_status,created_at) VALUES(?,?,?,?,?,?,?)",
      )
      .run(
        randomUUID(),
        student.user.id,
        "guru",
        null,
        "Pesan legacy tanpa teacher_id",
        "web",
        NOW - 1000,
      );

    const inbox1 = await guru1.agent.get("/api/support/inbox");
    assert.equal(inbox1.status, 200);
    assert.equal(inbox1.body.threads.length, 1);
    assert.equal(inbox1.body.threads[0].userId, student.user.id);
    assert.equal(inbox1.body.threads[0].lastDirection, "out");

    const inbox2 = await guru2.agent.get("/api/support/inbox");
    assert.equal(inbox2.status, 200);
    assert.equal(inbox2.body.threads.length, 0);

    const unread1 = await guru1.agent.get("/api/support/unread");
    assert.equal(unread1.body.unread, 1);

    // Admin can reply to the legacy thread and the guru sees the admin reply.
    const adminReply = await admin.agent
      .post(`/api/support/inbox/${student.user.id}/reply`)
      .send({ body: "Balasan admin untuk thread guru" });
    assert.equal(adminReply.status, 200);
    assert.equal(adminReply.body.reply.senderRole, "admin");

    const thread = await guru1.agent.get(
      `/api/support/inbox/${student.user.id}`,
    );
    assert.equal(thread.status, 200);
    const bodies = thread.body.messages.map((m) => m.body);
    assert.ok(bodies.includes("Pesan legacy tanpa teacher_id"));
    assert.ok(bodies.includes("Balasan admin untuk thread guru"));
    const adminMessage = thread.body.messages.find(
      (m) => m.body === "Balasan admin untuk thread guru",
    );
    assert.equal(adminMessage.direction, "in");
    assert.equal(adminMessage.senderRole, "admin");

    const inboxAfterReply = await guru1.agent.get("/api/support/inbox");
    assert.equal(inboxAfterReply.body.threads.length, 1);
    assert.equal(inboxAfterReply.body.threads[0].lastDirection, "in");
    assert.equal(inboxAfterReply.body.threads[0].lastSenderRole, "admin");

    // Unassigned student with legacy messages belongs to the first guru.
    const unassigned = await register(c.app, "Murid Tanpa Guru");
    c.db
      .prepare(
        "INSERT INTO support_messages(id,user_id,recipient_role,teacher_id,body,provider_status,created_at) VALUES(?,?,?,?,?,?,?)",
      )
      .run(
        randomUUID(),
        unassigned.user.id,
        "guru",
        null,
        "Halo guru dari murid tanpa assignment",
        "web",
        NOW + 1000,
      );
    const inboxFallback = await guru1.agent.get("/api/support/inbox");
    assert.ok(
      inboxFallback.body.threads.some(
        (t) => t.userId === unassigned.user.id,
      ),
    );
    const inboxSecond = await guru2.agent.get("/api/support/inbox");
    assert.ok(
      !inboxSecond.body.threads.some(
        (t) => t.userId === unassigned.user.id,
      ),
    );
  } finally {
    c.close();
  }
});
