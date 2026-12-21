import { createHash, timingSafeEqual } from "node:crypto";
import { newId } from "./auth.js";
import { transact } from "./db.js";
import { wibDay } from "./blueprint.js";
import { upcomingMonday } from "./cohort.js";

const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};

function lynkConfig() {
  return {
    apiKey: process.env.LYNK_API_KEY || "",
    baseUrl: (process.env.LYNK_BASE_URL || "https://api.lynk.id").replace(
      /\/+$/,
      "",
    ),
    blockId: process.env.LYNK_BLOCK_ID || "",
    merchantKey: process.env.LYNK_MERCHANT_KEY || "",
  };
}

async function lynkRequest(path) {
  const { apiKey, baseUrl } = lynkConfig();
  if (!apiKey)
    fail(503, "LYNK_API_KEY belum dikonfigurasi.", "LYNK_NOT_CONFIGURED");
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    fail(
      502,
      `Gagal menghubungi Lynk API: ${error.message}`,
      "LYNK_UNREACHABLE",
    );
  }
  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  if (!response.ok || !json || json.status === "error") {
    fail(
      502,
      json?.message || "Lynk API menolak permintaan.",
      json?.code || `LYNK_HTTP_${response.status}`,
    );
  }
  return json.data;
}

function signLynk(grandTotal, refId, messageId, secret) {
  return createHash("sha256")
    .update(`${grandTotal}${refId}${messageId}${secret}`)
    .digest("hex");
}

export function installLynk({ app, db, now, requireUser, requireRole }) {
  const latestOrder = (userId) =>
    db
      .prepare(
        "SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
  const checkoutFor = (orderId) =>
    db.prepare("SELECT * FROM lynk_checkouts WHERE order_id=?").get(orderId);
  const isMurid = (req) => (req.user.role ?? "murid") === "murid";

  app.get("/api/orders/checkout", requireUser, (req, res) => {
    if (!isMurid(req))
      fail(403, "Hanya murid yang dapat membayar pendaftaran.");
    const order = latestOrder(req.user.id);
    if (!order) return res.json({ order: null, checkout: null });
    const checkout = checkoutFor(order.id);
    res.json({
      order: {
        id: order.id,
        status: order.status,
        amount: order.amount,
        paidAt: order.paid_at ?? null,
      },
      checkout: checkout
        ? {
            productName: checkout.product_name,
            price: checkout.price,
            mode: checkout.mode,
            checkoutUrl: checkout.checkout_url,
          }
        : null,
      enrolled: Boolean(
        db
          .prepare(
            "SELECT 1 FROM enrollments WHERE user_id=? AND status='active'",
          )
          .get(req.user.id),
      ),
    });
  });

  app.post("/api/orders/checkout", requireUser, async (req, res) => {
    if (!isMurid(req))
      fail(403, "Hanya murid yang dapat membayar pendaftaran.");
    const cfg = lynkConfig();
    if (!cfg.blockId)
      fail(503, "LYNK_BLOCK_ID belum dikonfigurasi.", "LYNK_NOT_CONFIGURED");
    let order = latestOrder(req.user.id);
    if (order && order.status === "paid")
      fail(409, "Pembayaran sudah lunas.", "ALREADY_PAID");
    if (!order || order.status !== "pending") {
      const id = newId();
      db.prepare(
        "INSERT INTO orders(id,user_id,status,amount,provider_ref,created_at,paid_at) VALUES(?,?,'pending',NULL,NULL,?,NULL)",
      ).run(id, req.user.id, now());
      order = db.prepare("SELECT * FROM orders WHERE id=?").get(id);
    }
    const block = await lynkRequest(
      `/v1/blocks/${encodeURIComponent(cfg.blockId)}`,
    );
    if (!block || !block.checkout_url)
      fail(
        502,
        "Produk Lynk tidak memiliki checkout URL.",
        "LYNK_BLOCK_INVALID",
      );
    if (typeof block.price !== "number")
      fail(
        422,
        "Harga produk Lynk tidak tersedia (pay-as-you-wish/event tidak didukung).",
        "LYNK_PRICE_UNSUPPORTED",
      );
    const url = new URL(block.checkout_url);
    url.searchParams.set("utm_source", "sinau");
    url.searchParams.set("utm_content", order.id);
    const checkoutUrl = url.toString();
    transact(db, () => {
      db.prepare("UPDATE orders SET amount=? WHERE id=?").run(
        block.price,
        order.id,
      );
      const existing = checkoutFor(order.id);
      if (existing) {
        db.prepare(
          "UPDATE lynk_checkouts SET product_block_id=?,product_name=?,price=?,checkout_url=?,mode='link' WHERE order_id=?",
        ).run(
          block.block_id ?? cfg.blockId,
          block.name ?? "",
          block.price,
          checkoutUrl,
          order.id,
        );
      } else {
        db.prepare(
          "INSERT INTO lynk_checkouts(id,order_id,product_block_id,product_name,price,checkout_url,mode,created_at) VALUES(?,?,?,?,?,?,'link',?)",
        ).run(
          newId(),
          order.id,
          block.block_id ?? cfg.blockId,
          block.name ?? "",
          block.price,
          checkoutUrl,
          now(),
        );
      }
    });
    res.status(201).json({
      orderId: order.id,
      status: "pending",
      amount: block.price,
      mode: "link",
      checkoutUrl,
      product: {
        blockId: block.block_id ?? cfg.blockId,
        name: block.name ?? "",
        price: block.price,
      },
    });
  });

  app.post("/api/payments/lynk/webhook", (req, res) => {
    const body = req.body ?? {};
    const event = body.event;
    if (event === "test_event") return res.json({ ok: true, test: true });
    if (!["payment.received", "payment.expired"].includes(event))
      return res.status(400).json({ error: "Event tidak dikenal." });
    const cfg = lynkConfig();
    if (!cfg.merchantKey)
      return res
        .status(503)
        .json({ error: "LYNK_MERCHANT_KEY belum dikonfigurasi." });
    const md = body.data?.message_data;
    const messageId = body.data?.message_id;
    if (!md || typeof messageId !== "string")
      return res.status(400).json({ error: "Payload tidak lengkap." });
    const grandTotal = md.totals?.grandTotal;
    const refId = md.refId;
    if (grandTotal === undefined || refId === undefined)
      return res.status(400).json({ error: "Payload tidak lengkap." });
    const signature = req.get("x-lynk-signature") || "";
    const expected = signLynk(grandTotal, refId, messageId, cfg.merchantKey);
    const sigBuf = Buffer.from(signature, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf))
      return res.status(401).json({ error: "Signature Lynk tidak valid." });

    const items = Array.isArray(md.items) ? md.items : [];
    let orderId = null;
    for (const item of items) {
      const utm = item?.utm_params || {};
      if (typeof utm.utm_content === "string") {
        const candidate = db
          .prepare("SELECT id FROM orders WHERE id=?")
          .get(utm.utm_content);
        if (candidate) {
          orderId = candidate.id;
          break;
        }
      }
    }
    if (!orderId) {
      const candidate = db
        .prepare("SELECT id FROM orders WHERE provider_ref=?")
        .get(String(refId));
      if (candidate) orderId = candidate.id;
    }

    let idempotent = false;
    transact(db, () => {
      const inserted = db
        .prepare(
          "INSERT OR IGNORE INTO sync_events(event_id,created_at) VALUES(?,?)",
        )
        .run(`lynk:${messageId}`, now());
      if (!inserted.changes) {
        idempotent = true;
        return;
      }
      if (!orderId) return;
      const order = db.prepare("SELECT * FROM orders WHERE id=?").get(orderId);
      if (!order) return;
      if (event === "payment.received") {
        db.prepare(
          "UPDATE orders SET status='paid', paid_at=?, provider_ref=? WHERE id=?",
        ).run(now(), String(refId), order.id);
        db.prepare("UPDATE users SET payment_status='paid' WHERE id=?").run(
          order.user_id,
        );
        if (process.env.LYNK_AUTO_ENROLL !== "off") {
          const enrolled = db
            .prepare(
              "SELECT 1 FROM enrollments WHERE user_id=? AND status='active'",
            )
            .get(order.user_id);
          if (!enrolled) {
            const day1 = upcomingMonday(wibDay(now()));
            let cycle = db
              .prepare("SELECT * FROM cycles WHERE day1_date=?")
              .get(day1);
            if (!cycle) {
              const cycleId = newId();
              db.prepare(
                "INSERT INTO cycles(id,day1_date,label,status,created_at) VALUES(?,?,?,'active',?)",
              ).run(cycleId, day1, `Cycle ${day1}`, now());
              cycle = db
                .prepare("SELECT * FROM cycles WHERE id=?")
                .get(cycleId);
            }
            let teacherId = process.env.LYNK_DEFAULT_TEACHER_ID || null;
            if (teacherId) {
              const teacher = db
                .prepare("SELECT id FROM users WHERE id=? AND role='guru'")
                .get(teacherId);
              if (!teacher) teacherId = null;
            }
            db.prepare(
              "INSERT INTO enrollments(id,user_id,cycle_id,teacher_id,day1_date,status,created_at) VALUES(?,?,?,?,?,'active',?)",
            ).run(newId(), order.user_id, cycle.id, teacherId, day1, now());
          }
        }
      } else if (event === "payment.expired") {
        if (order.status === "pending")
          db.prepare("UPDATE orders SET status='failed' WHERE id=?").run(
            order.id,
          );
      }
    });
    res.json({
      ok: true,
      idempotent,
      matched: Boolean(orderId),
      event,
    });
  });
}
