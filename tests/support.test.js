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
      .send({ recipientRole: "guru", body: "Halo guru" });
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
      message: "[Luma · ke guru] Sari: Halo guru",
      agent: "agent-456",
    });
  } finally {
    globalThis.fetch = originalFetch;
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
