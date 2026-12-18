import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { installSupport } from "../server/support.js";

const FIXED_MS = Date.parse("2026-12-10T03:00:00.000Z");

async function setup() {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED_MS });
  installSupport({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
  });
  const agent = request.agent(c.app);
  const registered = await agent.post("/api/auth/register").send({
    name: "Sari",
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(registered.status, 201);
  return { c, agent, user: registered.body.user };
}

function clearAnychatEnv() {
  const saved = {
    ANYCHAT_BASE_URL: process.env.ANYCHAT_BASE_URL,
    ANYCHAT_API_KEY: process.env.ANYCHAT_API_KEY,
    ANYCHAT_CHAT_ID: process.env.ANYCHAT_CHAT_ID,
    ANYCHAT_ADMIN_CHAT_ID: process.env.ANYCHAT_ADMIN_CHAT_ID,
    ANYCHAT_AGENT_ID: process.env.ANYCHAT_AGENT_ID,
  };
  for (const key of Object.keys(saved)) delete process.env[key];
  return () => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

test("unauthenticated request is rejected with 401", async () => {
  const { c } = await setup();
  try {
    const res = await request(c.app)
      .post("/api/support/messages")
      .send({ recipientRole: "guru", body: "Halo" });
    assert.equal(res.status, 401);
  } finally {
    c.close();
  }
});

test("invalid recipient role is rejected with 400", async () => {
  const { c, agent } = await setup();
  try {
    const res = await agent
      .post("/api/support/messages")
      .send({ recipientRole: "student", body: "Halo" });
    assert.equal(res.status, 400);
  } finally {
    c.close();
  }
});

test("empty or whitespace body is rejected with 400", async () => {
  const { c, agent } = await setup();
  try {
    const res = await agent
      .post("/api/support/messages")
      .send({ recipientRole: "guru", body: "   " });
    assert.equal(res.status, 400);
  } finally {
    c.close();
  }
});

test("unknown extra key is rejected with 400", async () => {
  const { c, agent } = await setup();
  try {
    const res = await agent
      .post("/api/support/messages")
      .send({ recipientRole: "guru", body: "Halo", urgent: true });
    assert.equal(res.status, 400);
  } finally {
    c.close();
  }
});

test("with AnyChat env unset the message is stored and reported skipped", async () => {
  const { c, agent } = await setup();
  const restore = clearAnychatEnv();
  try {
    const post = await agent
      .post("/api/support/messages")
      .send({ recipientRole: "admin", body: "Butuh bantuan" });
    assert.equal(post.status, 200);
    assert.deepEqual(post.body, {
      ok: true,
      delivered: false,
      providerStatus: "skipped",
      stored: true,
    });

    const get = await agent.get("/api/support/messages");
    assert.equal(get.status, 200);
    assert.equal(get.body.messages.length, 1);
    const [message] = get.body.messages;
    assert.equal(typeof message.id, "string");
    assert.equal(message.recipientRole, "admin");
    assert.equal(message.body, "Butuh bantuan");
    assert.equal(message.providerStatus, "skipped");
    assert.equal(message.createdAt, FIXED_MS);
  } finally {
    restore();
    c.close();
  }
});

test("with AnyChat API key and chat id the message is forwarded and marked sent", async () => {
  const { c, agent } = await setup();
  const restore = clearAnychatEnv();
  const originalFetch = globalThis.fetch;
  const calls = [];
  process.env.ANYCHAT_API_KEY = "anychat-test-key";
  process.env.ANYCHAT_CHAT_ID = "chat-123";
  process.env.ANYCHAT_AGENT_ID = "agent-456";
  globalThis.fetch = async (url, options) => {
    calls.push({
      url: String(url),
      method: options?.method,
      headers: options?.headers,
      body: options?.body,
    });
    return new Response(JSON.stringify({ id: 1 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  try {
    const post = await agent
      .post("/api/support/messages")
      .send({ recipientRole: "admin", body: "Halo admin" });
    assert.equal(post.status, 200);
    assert.deepEqual(post.body, {
      ok: true,
      delivered: true,
      providerStatus: "sent",
      stored: true,
    });
    assert.equal(calls.length, 1);
    assert.equal(
      calls[0].url,
      "https://api.anychat.one/public/v1/chat/chat-123/message",
    );
    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].headers["x-api-key"], "anychat-test-key");
    assert.equal(calls[0].headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(calls[0].body), {
      message: "[Luma · ke admin] Sari: Halo admin",
      agent: "agent-456",
    });
  } finally {
    globalThis.fetch = originalFetch;
    restore();
    c.close();
  }
});

test("guru messages are routed to the assigned teacher without AnyChat", async () => {
  const { c, agent, user } = await setup();
  const restore = clearAnychatEnv();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  process.env.ANYCHAT_API_KEY = "anychat-test-key";
  process.env.ANYCHAT_CHAT_ID = "chat-123";
  process.env.ANYCHAT_AGENT_ID = "agent-456";
  globalThis.fetch = async () => {
    calls++;
    return new Response("{}", { status: 200 });
  };
  c.db
    .prepare("UPDATE users SET teacher_id=? WHERE id=?")
    .run("teacher-999", user.id);
  try {
    const post = await agent
      .post("/api/support/messages")
      .send({ recipientRole: "guru", body: "Halo guru" });
    assert.equal(post.status, 200);
    assert.deepEqual(post.body, {
      ok: true,
      delivered: false,
      providerStatus: "web",
      stored: true,
    });
    assert.equal(calls, 0);
    const row = c.db
      .prepare(
        "SELECT recipient_role, teacher_id FROM support_messages LIMIT 1",
      )
      .get();
    assert.equal(row.recipient_role, "guru");
    assert.equal(row.teacher_id, "teacher-999");
  } finally {
    globalThis.fetch = originalFetch;
    restore();
    c.close();
  }
});

test("replies from AnyChat are pulled into the support messages list", async () => {
  const { c, agent } = await setup();
  const restore = clearAnychatEnv();
  const originalFetch = globalThis.fetch;
  process.env.ANYCHAT_API_KEY = "anychat-test-key";
  process.env.ANYCHAT_CHAT_ID = "chat-123";
  process.env.ANYCHAT_AGENT_ID = "agent-456";
  const replySeconds = Math.floor(FIXED_MS / 1000) + 30;
  const sentSeconds = Math.floor(FIXED_MS / 1000) + 1;
  globalThis.fetch = async (url, options) => {
    if (options?.method === "POST")
      return new Response(JSON.stringify({ id: 1 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    return new Response(
      JSON.stringify({
        data: [
          {
            id: "m-ours",
            from_guid: "agent-456",
            message: "[Luma · ke admin] Sari: Halo admin",
            created_at: sentSeconds,
          },
          {
            id: "m-reply",
            from_guid: "contact-999",
            message: "Halo Sari, ada yang bisa dibantu?",
            created_at: replySeconds,
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  try {
    const post = await agent
      .post("/api/support/messages")
      .send({ recipientRole: "admin", body: "Halo admin" });
    assert.equal(post.status, 200);

    const get = await agent.get("/api/support/messages");
    assert.equal(get.status, 200);
    assert.equal(get.body.messages[0].direction, "out");
    assert.equal(get.body.messages.at(-1).direction, "in");
    const incoming = get.body.messages.filter((m) => m.direction === "in");
    assert.equal(incoming.length, 1);
    assert.equal(incoming[0].body, "Halo Sari, ada yang bisa dibantu?");
    assert.equal(incoming[0].senderLabel, "Admin");
    assert.equal(incoming[0].senderRole, "admin");
    assert.equal(incoming[0].createdAt, replySeconds * 1000);
    const outgoing = get.body.messages.find((m) => m.direction === "out");
    assert.equal(outgoing.body, "Halo admin");

    const again = await agent.get("/api/support/messages");
    assert.equal(
      again.body.messages.filter((m) => m.direction === "in").length,
      1,
    );
  } finally {
    globalThis.fetch = originalFetch;
    restore();
    c.close();
  }
});

test("guru and admin inboxes list threads, reply from web, and students receive replies", async () => {
  const { c, agent: studentAgent, user: student } = await setup();
  const restore = clearAnychatEnv();
  const guruAgent = request.agent(c.app);
  const greg = await guruAgent.post("/api/auth/register").send({
    name: "Guru Satu",
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  const guruId = greg.body.user.id;
  c.db.prepare("UPDATE users SET role='guru' WHERE id=?").run(guruId);
  const adminAgent = request.agent(c.app);
  const areg = await adminAgent.post("/api/auth/register").send({
    name: "Admin Satu",
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  const adminId = areg.body.user.id;
  c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(adminId);
  c.db
    .prepare("UPDATE users SET teacher_id=? WHERE id=?")
    .run(guruId, student.id);
  try {
    const context = await studentAgent.get("/api/support/context");
    assert.equal(context.status, 200);
    assert.equal(context.body.teacher.id, guruId);
    assert.equal(context.body.teacher.name, "Guru Satu");

    const post = await studentAgent
      .post("/api/support/messages")
      .send({ recipientRole: "guru", body: "Halo guru" });
    assert.equal(post.status, 200);
    assert.equal(post.body.providerStatus, "web");

    const forbidden = await studentAgent.get("/api/support/inbox");
    assert.equal(forbidden.status, 403);

    const inbox = await guruAgent.get("/api/support/inbox");
    assert.equal(inbox.status, 200);
    assert.equal(inbox.body.threads.length, 1);
    assert.equal(inbox.body.threads[0].userId, student.id);

    const thread = await guruAgent.get(`/api/support/inbox/${student.id}`);
    assert.equal(thread.status, 200);
    assert.equal(thread.body.messages.length, 1);
    assert.equal(thread.body.messages[0].body, "Halo guru");

    const reply = await guruAgent
      .post(`/api/support/inbox/${student.id}/reply`)
      .send({ body: "Halo dari guru" });
    assert.equal(reply.status, 200);
    assert.equal(reply.body.reply.senderLabel, "Guru Satu");
    assert.equal(reply.body.reply.senderRole, "guru");

    const adminInbox = await adminAgent.get("/api/support/inbox");
    assert.equal(adminInbox.status, 200);
    assert.equal(adminInbox.body.threads.length, 1);
    const adminThread = await adminAgent.get(
      `/api/support/inbox/${student.id}`,
    );
    assert.equal(adminThread.body.messages.length, 2);

    const adminReply = await adminAgent
      .post(`/api/support/inbox/${student.id}/reply`)
      .send({ body: "Halo dari admin" });
    assert.equal(adminReply.status, 200);
    assert.equal(adminReply.body.reply.senderLabel, "Admin Satu");
    assert.equal(adminReply.body.reply.senderRole, "admin");

    const studentMessages = await studentAgent.get("/api/support/messages");
    const replies = studentMessages.body.messages.filter(
      (m) => m.direction === "in",
    );
    assert.equal(replies.length, 2);
    const byRole = Object.fromEntries(replies.map((r) => [r.senderRole, r]));
    assert.equal(byRole.guru.body, "Halo dari guru");
    assert.equal(byRole.guru.senderLabel, "Guru Satu");
    assert.equal(byRole.admin.body, "Halo dari admin");
    assert.equal(byRole.admin.senderLabel, "Admin Satu");
  } finally {
    restore();
    c.close();
  }
});

test("AnyChat API failure stores the message with failed status", async () => {
  const { c, agent } = await setup();
  const restore = clearAnychatEnv();
  const originalFetch = globalThis.fetch;
  process.env.ANYCHAT_API_KEY = "anychat-test-key";
  process.env.ANYCHAT_CHAT_ID = "chat-123";
  process.env.ANYCHAT_AGENT_ID = "agent-456";
  globalThis.fetch = async () => new Response("nope", { status: 500 });
  try {
    const post = await agent
      .post("/api/support/messages")
      .send({ recipientRole: "admin", body: "Butuh bantuan" });
    assert.equal(post.status, 200);
    assert.deepEqual(post.body, {
      ok: true,
      delivered: false,
      providerStatus: "failed",
      stored: true,
    });

    const get = await agent.get("/api/support/messages");
    assert.equal(get.body.messages[0].providerStatus, "failed");
  } finally {
    globalThis.fetch = originalFetch;
    restore();
    c.close();
  }
});

test("typing endpoint validates and accepts student and staff events", async () => {
  const { c, agent: student, user } = await setup();
  const guruAgent = request.agent(c.app);
  const greg = await guruAgent.post("/api/auth/register").send({
    name: "Guru Ketik",
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  const guruId = greg.body.user.id;
  c.db.prepare("UPDATE users SET role='guru' WHERE id=?").run(guruId);
  c.db.prepare("UPDATE users SET teacher_id=? WHERE id=?").run(guruId, user.id);
  try {
    const okStudent = await student
      .post("/api/support/typing")
      .send({ recipientRole: "guru", typing: true });
    assert.equal(okStudent.status, 200);
    const badRole = await student
      .post("/api/support/typing")
      .send({ recipientRole: "student", typing: true });
    assert.equal(badRole.status, 400);
    const badType = await student
      .post("/api/support/typing")
      .send({ recipientRole: "guru", typing: "yes" });
    assert.equal(badType.status, 400);
    const okGuru = await guruAgent
      .post("/api/support/typing")
      .send({ userId: user.id, typing: false });
    assert.equal(okGuru.status, 200);
    const forbidden = await student
      .post("/api/support/typing")
      .send({ userId: user.id, typing: true });
    assert.equal(forbidden.status, 400);
  } finally {
    c.close();
  }
});

test("unread counts and read markers work for students, gurus and admins", async () => {
  const restore = clearAnychatEnv();
  let clock = Date.parse("2026-12-10T03:00:00.000Z");
  const c = createApp({ dbPath: ":memory:", now: () => clock });
  installSupport({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
  });
  const tick = () => {
    clock += 1000;
  };
  const student = request.agent(c.app);
  const sreg = await student.post("/api/auth/register").send({
    name: "Sari",
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  const studentId = sreg.body.user.id;
  const guru = request.agent(c.app);
  const greg = await guru.post("/api/auth/register").send({
    name: "Guru",
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  const guruId = greg.body.user.id;
  c.db.prepare("UPDATE users SET role='guru' WHERE id=?").run(guruId);
  const admin = request.agent(c.app);
  const areg = await admin.post("/api/auth/register").send({
    name: "Admin",
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  const adminId = areg.body.user.id;
  c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(adminId);
  c.db
    .prepare("UPDATE users SET teacher_id=? WHERE id=?")
    .run(guruId, studentId);
  try {
    assert.equal((await student.get("/api/support/unread")).body.unread, 0);
    tick();
    await student
      .post("/api/support/messages")
      .send({ recipientRole: "guru", body: "Halo guru" });
    assert.equal((await guru.get("/api/support/unread")).body.unread, 1);
    assert.equal((await admin.get("/api/support/unread")).body.unread, 1);
    tick();
    await guru.post("/api/support/read").send({});
    assert.equal((await guru.get("/api/support/unread")).body.unread, 0);

    tick();
    await guru
      .post(`/api/support/inbox/${studentId}/reply`)
      .send({ body: "Halo dari guru" });
    const studentUnread = await student.get("/api/support/unread");
    assert.equal(studentUnread.body.unread, 1);
    assert.equal(studentUnread.body.latest.body, "Halo dari guru");
    assert.equal(studentUnread.body.latest.senderLabel, "Guru");
    tick();
    await student.post("/api/support/read").send({});
    const studentAgain = await student.get("/api/support/unread");
    assert.equal(studentAgain.body.unread, 0);
    assert.equal(studentAgain.body.latest, null);

    tick();
    await admin.post("/api/support/read").send({});
    assert.equal((await admin.get("/api/support/unread")).body.unread, 0);
  } finally {
    restore();
    c.close();
  }
});

test("unassigned student can pick any registered guru, context exposes WA bridge without leaking secrets", async () => {
  const { c, agent: student, user: studentUser } = await setup();
  const restore = clearAnychatEnv();
  const guru1 = request.agent(c.app);
  const g1reg = await guru1.post("/api/auth/register").send({
    name: "Guru Alfa",
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  const guru1Id = g1reg.body.user.id;
  c.db.prepare("UPDATE users SET role='guru' WHERE id=?").run(guru1Id);

  const guru2 = request.agent(c.app);
  const g2reg = await guru2.post("/api/auth/register").send({
    name: "Guru Beta",
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  const guru2Id = g2reg.body.user.id;
  c.db.prepare("UPDATE users SET role='guru' WHERE id=?").run(guru2Id);

  try {
    const ctx = await student.get("/api/support/context");
    assert.equal(ctx.status, 200);
    assert.equal(ctx.body.teacher, null);
    assert.equal(ctx.body.teachers.length, 2);
    assert.equal(ctx.body.anychatConfigured, false);
    assert.equal(ctx.body.supportWhatsapp, "628214009988");
    assert.equal(ctx.body.supportDisplayPhone, "0821-4009988");
    assert.equal("apiKey" in ctx.body, false);

    // Unassigned student sends directly to Guru Beta
    const sent = await student
      .post("/api/support/messages")
      .send({
        recipientRole: "guru",
        teacherId: guru2Id,
        body: "Halo Guru Beta, mau tanya soal",
      });
    assert.equal(sent.status, 200);
    assert.deepEqual(sent.body, {
      ok: true,
      delivered: false,
      providerStatus: "web",
      stored: true,
    });

    // Guru Beta sees the thread; Guru Alfa does not and gets 403 on direct access
    const inboxBeta = await guru2.get("/api/support/inbox");
    assert.equal(inboxBeta.status, 200);
    assert.equal(inboxBeta.body.threads.length, 1);
    assert.equal(inboxBeta.body.threads[0].userId, studentUser.id);

    const inboxAlfa = await guru1.get("/api/support/inbox");
    assert.equal(inboxAlfa.status, 200);
    assert.equal(inboxAlfa.body.threads.length, 0);

    const alfaForbidden = await guru1.get(
      `/api/support/inbox/${studentUser.id}`,
    );
    assert.equal(alfaForbidden.status, 403);

    // Guru Beta replies and student receives it
    const reply = await guru2
      .post(`/api/support/inbox/${studentUser.id}/reply`)
      .send({ body: "Halo, silakan tanyakan ya!" });
    assert.equal(reply.status, 200);
    assert.equal(reply.body.reply.senderLabel, "Guru Beta");

    const msgs = await student.get("/api/support/messages");
    assert.equal(msgs.status, 200);
    assert.ok(
      msgs.body.messages.some(
        (m) => m.direction === "in" && m.body === "Halo, silakan tanyakan ya!",
      ),
    );
  } finally {
    restore();
    c.close();
  }
});
