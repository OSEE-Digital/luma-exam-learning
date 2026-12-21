import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID, createHash } from "node:crypto";
import { createApp } from "../server/app.js";

const FIXED = Date.parse("2026-12-09T02:00:00.000Z");

const BLOCK = {
  block_id: "blk1",
  name: "Pendaftaran Padepokan TOEFL",
  price: 150000,
  checkout_mode: "link",
  checkout_url: "https://lynk.id/demo/blk1/checkout",
};

function withEnv(vars, fn) {
  const previous = {};
  for (const [k, v] of Object.entries(vars)) {
    previous[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [k, v] of Object.entries(previous)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    });
}

function withFetchStub(fn) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("/v1/blocks/")) {
      return new Response(
        JSON.stringify({
          status: "success",
          code: "BLOCK_DETAIL_OK",
          data: BLOCK,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return original(url, opts);
  };
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.fetch = original;
    });
}

async function register(c, name = "Murid") {
  const agent = request.agent(c.app);
  const r = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  return { agent, user: r.body.user };
}

function lynkSignature(grandTotal, refId, messageId, secret) {
  return createHash("sha256")
    .update(`${grandTotal}${refId}${messageId}${secret}`)
    .digest("hex");
}

test("lynk checkout creates a pending link checkout with utm_content=orderId", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    await withEnv(
      {
        LYNK_API_KEY: "lynk_sk_test",
        LYNK_BLOCK_ID: "blk1",
        LYNK_MERCHANT_KEY: "merchant-test",
        LYNK_AUTO_ENROLL: "1",
      },
      () =>
        withFetchStub(async () => {
          const { agent } = await register(c);
          const before = await agent.get("/api/orders/checkout");
          assert.equal(before.status, 200);
          assert.ok(before.body.order);

          const res = await agent.post("/api/orders/checkout").send({});
          assert.equal(res.status, 201);
          assert.equal(res.body.amount, 150000);
          assert.equal(res.body.mode, "link");
          assert.match(res.body.checkoutUrl, /utm_content=/);
          const url = new URL(res.body.checkoutUrl);
          assert.equal(url.searchParams.get("utm_source"), "sinau");
          assert.equal(url.searchParams.get("utm_content"), res.body.orderId);

          const after = await agent.get("/api/orders/checkout");
          assert.equal(after.body.order.status, "pending");
          assert.equal(after.body.checkout.price, 150000);
        }),
    );
  } finally {
    c.close();
  }
});

test("lynk webhook verifies signature, marks paid, is idempotent, and auto-enrolls", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    await withEnv(
      {
        LYNK_API_KEY: "lynk_sk_test",
        LYNK_BLOCK_ID: "blk1",
        LYNK_MERCHANT_KEY: "merchant-test",
        LYNK_AUTO_ENROLL: "1",
      },
      () =>
        withFetchStub(async () => {
          const { agent, user } = await register(c);
          const checkout = await agent.post("/api/orders/checkout").send({});
          assert.equal(checkout.status, 201);
          const orderId = checkout.body.orderId;

          const event = {
            event: "payment.received",
            data: {
              message_id: "msg-1",
              message_data: {
                refId: "lynk-order-1",
                items: [{ utm_params: { utm_content: orderId } }],
                totals: { grandTotal: 150000, customerPay: 150000 },
              },
            },
          };
          const signature = lynkSignature(
            150000,
            "lynk-order-1",
            "msg-1",
            "merchant-test",
          );

          const bad = await request(c.app)
            .post("/api/payments/lynk/webhook")
            .set("x-lynk-signature", "deadbeef")
            .send(event);
          assert.equal(bad.status, 401);

          const ok = await request(c.app)
            .post("/api/payments/lynk/webhook")
            .set("x-lynk-signature", signature)
            .send(event);
          assert.equal(ok.status, 200);
          assert.equal(ok.body.matched, true);

          const after = await agent.get("/api/orders/checkout");
          assert.equal(after.body.order.status, "paid");
          assert.equal(after.body.enrolled, true);

          const userRow = c.db
            .prepare("SELECT payment_status FROM users WHERE id=?")
            .get(user.id);
          assert.equal(userRow.payment_status, "paid");

          const enrollCount = c.db
            .prepare(
              "SELECT COUNT(*) n FROM enrollments WHERE user_id=? AND status='active'",
            )
            .get(user.id).n;
          assert.equal(enrollCount, 1);

          const duplicate = await request(c.app)
            .post("/api/payments/lynk/webhook")
            .set("x-lynk-signature", signature)
            .send(event);
          assert.equal(duplicate.status, 200);
          assert.equal(duplicate.body.idempotent, true);
          assert.equal(
            c.db
              .prepare(
                "SELECT COUNT(*) n FROM enrollments WHERE user_id=? AND status='active'",
              )
              .get(user.id).n,
            1,
          );
        }),
    );
  } finally {
    c.close();
  }
});

test("lynk webhook: test_event ok, payment.expired fails pending order, missing key 503", async () => {
  const c = createApp({ dbPath: ":memory:", now: () => FIXED });
  try {
    await withEnv(
      {
        LYNK_API_KEY: "lynk_sk_test",
        LYNK_BLOCK_ID: "blk1",
        LYNK_MERCHANT_KEY: "merchant-test",
        LYNK_AUTO_ENROLL: "1",
      },
      () =>
        withFetchStub(async () => {
          const testEvent = await request(c.app)
            .post("/api/payments/lynk/webhook")
            .send({ event: "test_event" });
          assert.equal(testEvent.status, 200);

          const { agent } = await register(c);
          const checkout = await agent.post("/api/orders/checkout").send({});
          const orderId = checkout.body.orderId;
          const body = {
            event: "payment.expired",
            data: {
              message_id: "msg-exp",
              message_data: {
                refId: "lynk-order-exp",
                items: [{ utm_params: { utm_content: orderId } }],
                totals: { grandTotal: 150000, customerPay: 150000 },
              },
            },
          };
          const signature = lynkSignature(
            150000,
            "lynk-order-exp",
            "msg-exp",
            "merchant-test",
          );
          const expired = await request(c.app)
            .post("/api/payments/lynk/webhook")
            .set("x-lynk-signature", signature)
            .send(body);
          assert.equal(expired.status, 200);
          const after = await agent.get("/api/orders/checkout");
          assert.equal(after.body.order.status, "failed");
        }),
    );

    await withEnv({ LYNK_MERCHANT_KEY: undefined }, async () => {
      const res = await request(c.app)
        .post("/api/payments/lynk/webhook")
        .send({ event: "payment.received", data: {} });
      assert.equal(res.status, 503);
    });
  } finally {
    c.close();
  }
});
