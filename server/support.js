import { newId } from "./auth.js";

const RECIPIENTS = ["guru", "admin"];
const ALLOWED_KEYS = ["recipientRole", "body", "teacherId"];
const REPLY_KEYS = ["body"];
const DEFAULT_ANYCHAT_BASE_URL = "https://api.anychat.one/public/v1";
const SUPPORT_PREFIXES = ["[Sinau · ke ", "[Luma · ke "];
const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};

function sanitizeWidgetId(raw) {
  const cleaned = String(raw || "").trim();
  return /^[a-zA-Z0-9_-]{8,128}$/.test(cleaned) ? cleaned : null;
}

function sanitizeWhatsapp(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "628214009988";
  return digits.startsWith("0") ? "62" + digits.slice(1) : digits;
}

function guruOwnerSql(alias, withTeacherColumn = false) {
  const ownTeacher = withTeacherColumn ? `${alias}.teacher_id, ` : "";
  return `COALESCE(${ownTeacher}(SELECT e.teacher_id FROM enrollments e WHERE e.user_id=${alias}.user_id AND e.status='active' ORDER BY e.created_at DESC LIMIT 1), (SELECT u.teacher_id FROM users u WHERE u.id=${alias}.user_id), (SELECT m2.teacher_id FROM support_messages m2 WHERE m2.user_id=${alias}.user_id AND m2.recipient_role='guru' AND m2.teacher_id IS NOT NULL ORDER BY m2.created_at DESC, m2.rowid DESC LIMIT 1), (SELECT g.id FROM users g WHERE g.role='guru' ORDER BY g.created_at ASC LIMIT 1))`;
}

function effectiveTeacherId(db, studentId) {
  const assigned = assignedTeacherId(db, studentId);
  if (assigned) return assigned;
  const latest = db
    .prepare(
      "SELECT teacher_id FROM support_messages WHERE user_id=? AND recipient_role='guru' AND teacher_id IS NOT NULL ORDER BY created_at DESC, rowid DESC LIMIT 1",
    )
    .get(studentId);
  if (latest?.teacher_id) return latest.teacher_id;
  const legacy = db
    .prepare(
      "SELECT 1 FROM support_messages WHERE user_id=? AND recipient_role='guru' AND teacher_id IS NULL LIMIT 1",
    )
    .get(studentId);
  if (!legacy) return null;
  const firstGuru = db
    .prepare(
      "SELECT id FROM users WHERE role='guru' ORDER BY created_at ASC LIMIT 1",
    )
    .get();
  return firstGuru?.id ?? null;
}

function guruCanAccessStudent(db, guruId, studentId) {
  const owner = effectiveTeacherId(db, studentId);
  if (owner) return owner === guruId;
  const directed = db
    .prepare(
      "SELECT 1 FROM support_messages WHERE user_id=? AND recipient_role='guru' AND teacher_id=? LIMIT 1",
    )
    .get(studentId, guruId);
  return Boolean(directed);
}

function anychatConfig() {
  const apiKey = process.env.ANYCHAT_API_KEY;
  const chatId =
    process.env.ANYCHAT_ADMIN_CHAT_ID || process.env.ANYCHAT_CHAT_ID;
  const agentId = process.env.ANYCHAT_AGENT_ID;
  if (!apiKey || !chatId || !agentId) return null;
  return {
    baseUrl: (process.env.ANYCHAT_BASE_URL || DEFAULT_ANYCHAT_BASE_URL).replace(
      /\/+$/,
      "",
    ),
    apiKey,
    chatId,
    agentId,
  };
}

function assignedTeacherId(db, userId) {
  const enrollment = db
    .prepare(
      "SELECT teacher_id FROM enrollments WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 1",
    )
    .get(userId);
  if (enrollment?.teacher_id) return enrollment.teacher_id;
  const user = db
    .prepare("SELECT teacher_id FROM users WHERE id=?")
    .get(userId);
  return user?.teacher_id || null;
}

function requireStaff(req) {
  if (!["guru", "admin"].includes(req.user.role))
    fail(
      403,
      "Hanya guru atau admin yang dapat membuka inbox bantuan.",
      "FORBIDDEN",
    );
}

function replyItem(row) {
  const senderRole = row.thread_role === "guru" ? "guru" : "admin";
  return {
    id: row.id,
    direction: "in",
    senderRole,
    senderLabel: row.sender_label || (senderRole === "guru" ? "Guru" : "Admin"),
    body: row.body,
    createdAt: row.created_at,
  };
}

async function syncReplies(db, provider, now) {
  if (!provider) return [];
  try {
    const response = await fetch(
      `${provider.baseUrl}/chat/${encodeURIComponent(provider.chatId)}/message`,
      {
        headers: { "x-api-key": provider.apiKey },
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!response.ok) return [];
    const payload = await response.json().catch(() => null);
    const items = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload)
        ? payload
        : [];
    if (!items.length) return [];
    const insert = db.prepare(
      "INSERT OR IGNORE INTO support_replies(id,user_id,provider_message_id,sender_label,sender_user_id,thread_role,body,created_at) VALUES(?,?,?,?,?,?,?,?)",
    );
    const findOwner = db.prepare(
      "SELECT user_id FROM support_messages WHERE recipient_role='admin' AND created_at <= ? ORDER BY created_at DESC, rowid DESC LIMIT 1",
    );
    const inserted = [];
    for (const item of items) {
      if (!item || item.id == null) continue;
      const body = typeof item.message === "string" ? item.message.trim() : "";
      if (!body) continue;
      if (item.is_service || item.is_bot) continue;
      if (
        item.from_guid === provider.agentId &&
        SUPPORT_PREFIXES.some((prefix) => body.startsWith(prefix))
      )
        continue;
      const createdAt = Number(item.created_at) * 1000;
      if (!Number.isFinite(createdAt) || createdAt <= 0) continue;
      const owner = findOwner.get(createdAt);
      if (!owner) continue;
      const replyId = newId();
      const result = insert.run(
        replyId,
        owner.user_id,
        String(item.id),
        "Admin",
        null,
        "admin",
        body,
        createdAt,
      );
      if (result.changes > 0)
        inserted.push({
          userId: owner.user_id,
          reply: {
            id: replyId,
            direction: "in",
            senderRole: "admin",
            senderLabel: "Admin",
            body,
            createdAt,
          },
        });
    }
    return inserted;
  } catch {
    return [];
  }
}

export function installSupport({ app, db, now, requireUser }) {
  const streamClients = new Set();
  let syncTimer = null;
  let syncing = false;

  const broadcast = (predicate, payload) => {
    const data = `data: ${JSON.stringify(payload)}\n\n`;
    for (const client of streamClients) {
      if (!predicate(client.user)) continue;
      try {
        client.res.write(data);
      } catch {
        streamClients.delete(client);
      }
    }
  };

  const notifyReplies = (inserted) => {
    for (const item of inserted) {
      const teacherId = effectiveTeacherId(db, item.userId);
      broadcast((user) => user.id === item.userId, {
        type: "support",
        kind: "reply",
        userId: item.userId,
        reply: item.reply,
      });
      broadcast(
        (user) =>
          user.role === "admin" ||
          (user.role === "guru" && user.id === teacherId),
        { type: "support", kind: "inbox", userId: item.userId },
      );
    }
  };

  const ensureSyncTimer = () => {
    if (syncTimer) return;
    syncTimer = setInterval(async () => {
      if (syncing) return;
      const provider = anychatConfig();
      if (!provider) return;
      syncing = true;
      try {
        const inserted = await syncReplies(db, provider, now);
        notifyReplies(inserted);
      } catch {
        return;
      } finally {
        syncing = false;
      }
    }, 5000);
    syncTimer.unref?.();
  };

  app.get("/api/support/stream", requireUser, (req, res) => {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.write(": connected\n\n");
    const client = { res, user: req.user };
    streamClients.add(client);
    ensureSyncTimer();
    const heartbeat = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(heartbeat);
        streamClients.delete(client);
      }
    }, 25000);
    heartbeat.unref?.();
    req.on("close", () => {
      clearInterval(heartbeat);
      streamClients.delete(client);
      if (!streamClients.size && syncTimer) {
        clearInterval(syncTimer);
        syncTimer = null;
      }
    });
  });

  app.post("/api/support/typing", requireUser, (req, res) => {
    const input = req.body ?? {};
    const allowed = ["typing", "recipientRole", "userId", "teacherId"];
    if (Object.keys(input).some((key) => !allowed.includes(key)))
      fail(400, "Permintaan berisi kolom yang tidak dikenal.", "UNKNOWN_FIELD");
    if (typeof input.typing !== "boolean")
      fail(400, "Status mengetik tidak valid.", "INVALID_BODY");
    const typing = input.typing;
    if (req.user.role === "murid") {
      const { recipientRole } = input;
      if (!RECIPIENTS.includes(recipientRole))
        fail(400, "Penerima pesan tidak valid.", "INVALID_RECIPIENT");
      const teacherId =
        assignedTeacherId(db, req.user.id) ||
        (typeof input.teacherId === "string" && input.teacherId.trim()
          ? input.teacherId.trim()
          : null);
      broadcast(
        (user) =>
          user.role === "admin" ||
          (user.role === "guru" &&
            recipientRole === "guru" &&
            user.id === teacherId),
        {
          type: "support",
          kind: "typing",
          from: "student",
          userId: req.user.id,
          studentName: req.user.name,
          recipientRole,
          typing,
        },
      );
      return res.json({ ok: true });
    }
    requireStaff(req);
    const userId = input.userId;
    if (typeof userId !== "string" || !userId) fail(400, "userId wajib diisi.");
    const student = db
      .prepare("SELECT id, name FROM users WHERE id=?")
      .get(userId);
    if (!student) fail(404, "Murid tidak ditemukan.", "NOT_FOUND");
    if (
      req.user.role === "guru" &&
      !guruCanAccessStudent(db, req.user.id, student.id)
    )
      fail(403, "Ini bukan murid yang ditugaskan kepada Anda.", "FORBIDDEN");
    broadcast((user) => user.id === student.id, {
      type: "support",
      kind: "typing",
      from: req.user.role,
      senderRole: req.user.role,
      senderLabel: req.user.name,
      userId: student.id,
      typing,
    });
    res.json({ ok: true });
  });

  app.get("/api/support/context", requireUser, (req, res) => {
    const teacherId =
      req.user.role === "murid" ? assignedTeacherId(db, req.user.id) : null;
    const teacher = teacherId
      ? db
          .prepare("SELECT id, name, avatar_id FROM users WHERE id=?")
          .get(teacherId)
      : null;
    const teachers = db
      .prepare(
        "SELECT id, name, avatar_id FROM users WHERE role='guru' ORDER BY name COLLATE NOCASE ASC",
      )
      .all()
      .map((t) => ({
        id: t.id,
        name: t.name,
        avatarId: t.avatar_id || null,
      }));
    const displayPhone = process.env.SUPPORT_WA_NUMBER || "0821-4009988";
    res.json({
      teacher: teacher
        ? {
            id: teacher.id,
            name: teacher.name,
            avatarId: teacher.avatar_id || null,
          }
        : null,
      teachers,
      anychatConfigured: Boolean(anychatConfig()),
      anychatWidgetId: sanitizeWidgetId(process.env.ANYCHAT_WIDGET_ID),
      supportWhatsapp: sanitizeWhatsapp(displayPhone),
      supportDisplayPhone: displayPhone,
    });
  });

  app.post("/api/support/messages", requireUser, async (req, res) => {
    const input = req.body ?? {};
    if (Object.keys(input).some((key) => !ALLOWED_KEYS.includes(key)))
      fail(400, "Permintaan berisi kolom yang tidak dikenal.", "UNKNOWN_FIELD");
    const { recipientRole, body } = input;
    if (!RECIPIENTS.includes(recipientRole))
      fail(400, "Penerima pesan tidak valid.", "INVALID_RECIPIENT");
    if (typeof body !== "string")
      fail(400, "Pesan harus berupa teks.", "INVALID_BODY");
    const message = body.trim();
    if (message.length < 1 || message.length > 1000)
      fail(400, "Pesan harus 1–1000 karakter.", "INVALID_BODY");

    const provider = anychatConfig();
    let providerStatus = "skipped";
    let delivered = false;
    let teacherId = null;

    if (recipientRole === "guru") {
      teacherId = assignedTeacherId(db, req.user.id);
      if (
        !teacherId &&
        typeof input.teacherId === "string" &&
        input.teacherId.trim()
      ) {
        const picked = db
          .prepare("SELECT id FROM users WHERE id=? AND role='guru'")
          .get(input.teacherId.trim());
        if (!picked)
          fail(400, "Guru tujuan tidak ditemukan.", "INVALID_RECIPIENT");
        teacherId = picked.id;
      }
      if (!teacherId) {
        const fallbackGuru = db
          .prepare(
            "SELECT id FROM users WHERE role='guru' ORDER BY created_at ASC LIMIT 1",
          )
          .get();
        teacherId = fallbackGuru?.id ?? null;
      }
      providerStatus = "web";
    } else if (provider) {
      try {
        const response = await fetch(
          `${provider.baseUrl}/chat/${encodeURIComponent(provider.chatId)}/message`,
          {
            method: "POST",
            headers: {
              "x-api-key": provider.apiKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              message: `[Sinau · ke admin] ${req.user.name}: ${message}`,
              agent: provider.agentId,
            }),
            signal: AbortSignal.timeout(5000),
          },
        );
        if (response.ok) {
          providerStatus = "sent";
          delivered = true;
        } else {
          providerStatus = "failed";
        }
      } catch {
        providerStatus = "failed";
      }
    }

    const stored = (process.env.SUPPORT_RETENTION || "session") !== "off";
    const createdAt = now();
    if (stored) {
      db.prepare(
        "INSERT INTO support_messages(id,user_id,recipient_role,teacher_id,body,provider_status,created_at) VALUES(?,?,?,?,?,?,?)",
      ).run(
        newId(),
        req.user.id,
        recipientRole,
        teacherId,
        message,
        providerStatus,
        createdAt,
      );
      broadcast(
        (user) =>
          user.role === "admin" ||
          (user.role === "guru" &&
            recipientRole === "guru" &&
            user.id === teacherId),
        {
          type: "support",
          kind: "message",
          userId: req.user.id,
          studentName: req.user.name,
          recipientRole,
          body: message,
          createdAt,
        },
      );
    }
    res.json({ ok: true, delivered, providerStatus, stored });
  });

  app.get("/api/support/messages", requireUser, async (req, res) => {
    const inserted = await syncReplies(db, anychatConfig(), now);
    notifyReplies(inserted);
    const sent = db
      .prepare(
        "SELECT * FROM support_messages WHERE user_id=? ORDER BY created_at DESC, rowid DESC LIMIT 20",
      )
      .all(req.user.id);
    const replies = db
      .prepare(
        "SELECT * FROM support_replies WHERE user_id=? ORDER BY created_at DESC, rowid DESC LIMIT 20",
      )
      .all(req.user.id);
    const messages = [
      ...sent.map((m) => ({
        id: m.id,
        direction: "out",
        recipientRole: m.recipient_role,
        body: m.body,
        providerStatus: m.provider_status,
        createdAt: m.created_at,
      })),
      ...replies.map(replyItem),
    ]
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(-20);
    res.json({ messages });
  });

  app.get("/api/support/unread", requireUser, (req, res) => {
    const readRow = db
      .prepare("SELECT last_read_at FROM support_reads WHERE user_id=?")
      .get(req.user.id);
    const lastRead = readRow?.last_read_at || 0;
    if (req.user.role === "guru") {
      const row = db
        .prepare(
          `SELECT COUNT(*) AS n FROM support_messages m WHERE m.recipient_role='guru' AND ${guruOwnerSql("m", true)} = ? AND m.created_at > ?`,
        )
        .get(req.user.id, lastRead);
      return res.json({ unread: row?.n || 0 });
    }
    if (req.user.role === "admin") {
      const row = db
        .prepare(
          "SELECT COUNT(*) AS n FROM support_messages WHERE created_at > ?",
        )
        .get(lastRead);
      return res.json({ unread: row?.n || 0 });
    }
    const row = db
      .prepare(
        "SELECT COUNT(*) AS n FROM support_replies WHERE user_id=? AND created_at > ?",
      )
      .get(req.user.id, lastRead);
    const latest = db
      .prepare(
        "SELECT * FROM support_replies WHERE user_id=? AND created_at > ? ORDER BY created_at DESC, rowid DESC LIMIT 1",
      )
      .get(req.user.id, lastRead);
    res.json({
      unread: row?.n || 0,
      latest: latest ? replyItem(latest) : null,
    });
  });

  app.post("/api/support/read", requireUser, (req, res) => {
    const at = now();
    db.prepare(
      "INSERT INTO support_reads(user_id,last_read_at) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET last_read_at=excluded.last_read_at",
    ).run(req.user.id, at);
    res.json({ ok: true, lastReadAt: at });
  });

  app.get("/api/support/inbox", requireUser, (req, res) => {
    requireStaff(req);
    const isGuru = req.user.role === "guru";
    const messageRows = isGuru
      ? db
          .prepare(
            `SELECT m.user_id, m.body, m.created_at, 'out' AS direction, NULL AS thread_role, u.name AS student_name, u.avatar_id AS student_avatar_id
             FROM support_messages m JOIN users u ON u.id=m.user_id
             WHERE m.recipient_role='guru' AND ${guruOwnerSql("m", true)} = ?
             ORDER BY m.created_at DESC, m.rowid DESC LIMIT 200`,
          )
          .all(req.user.id)
      : db
          .prepare(
            `SELECT m.user_id, m.body, m.created_at, 'out' AS direction, NULL AS thread_role, u.name AS student_name, u.avatar_id AS student_avatar_id
             FROM support_messages m JOIN users u ON u.id=m.user_id
             ORDER BY m.created_at DESC, m.rowid DESC LIMIT 200`,
          )
          .all();
    const replyRows = isGuru
      ? db
          .prepare(
            `SELECT r.user_id, r.body, r.created_at, 'in' AS direction, r.thread_role, u.name AS student_name, u.avatar_id AS student_avatar_id
             FROM support_replies r JOIN users u ON u.id=r.user_id
             WHERE ${guruOwnerSql("r")} = ?
               AND (r.thread_role='admin' OR r.thread_role IS NULL OR (r.thread_role='guru' AND (r.sender_user_id=? OR r.sender_user_id IS NULL)))
             ORDER BY r.created_at DESC, r.rowid DESC LIMIT 200`,
          )
          .all(req.user.id, req.user.id)
      : db
          .prepare(
            `SELECT r.user_id, r.body, r.created_at, 'in' AS direction, r.thread_role, u.name AS student_name, u.avatar_id AS student_avatar_id
             FROM support_replies r JOIN users u ON u.id=r.user_id
             ORDER BY r.created_at DESC, r.rowid DESC LIMIT 200`,
          )
          .all();
    const threads = new Map();
    for (const row of [...messageRows, ...replyRows]) {
      const current = threads.get(row.user_id);
      if (!current || row.created_at > current.lastAt) {
        threads.set(row.user_id, {
          userId: row.user_id,
          studentName: row.student_name,
          avatarId: row.student_avatar_id || null,
          lastMessage: row.body,
          lastAt: row.created_at,
          lastDirection: row.direction,
          lastSenderRole:
            row.direction === "in"
              ? row.thread_role === "guru"
                ? "guru"
                : "admin"
              : null,
        });
      }
    }
    res.json({
      threads: [...threads.values()].sort((a, b) => b.lastAt - a.lastAt),
    });
  });

  app.get("/api/support/inbox/:userId", requireUser, (req, res) => {
    requireStaff(req);
    const isGuru = req.user.role === "guru";
    const student = db
      .prepare("SELECT id, name, avatar_id FROM users WHERE id=?")
      .get(req.params.userId);
    if (!student) fail(404, "Murid tidak ditemukan.", "NOT_FOUND");
    if (isGuru && !guruCanAccessStudent(db, req.user.id, student.id))
      fail(403, "Ini bukan murid yang ditugaskan kepada Anda.", "FORBIDDEN");
    const sent = isGuru
      ? db
          .prepare(
            `SELECT m.* FROM support_messages m WHERE m.user_id=? AND m.recipient_role='guru' AND ${guruOwnerSql("m", true)} = ? ORDER BY m.created_at ASC, m.rowid ASC LIMIT 100`,
          )
          .all(student.id, req.user.id)
      : db
          .prepare(
            "SELECT * FROM support_messages WHERE user_id=? ORDER BY created_at ASC, rowid ASC LIMIT 100",
          )
          .all(student.id);
    const replies = isGuru
      ? db
          .prepare(
            `SELECT r.* FROM support_replies r WHERE r.user_id=? AND ${guruOwnerSql("r")} = ? AND (r.thread_role='admin' OR r.thread_role IS NULL OR (r.thread_role='guru' AND (r.sender_user_id=? OR r.sender_user_id IS NULL))) ORDER BY r.created_at ASC, r.rowid ASC LIMIT 100`,
          )
          .all(student.id, req.user.id, req.user.id)
      : db
          .prepare(
            "SELECT * FROM support_replies WHERE user_id=? ORDER BY created_at ASC, rowid ASC LIMIT 100",
          )
          .all(student.id);
    const messages = [
      ...sent.map((m) => ({
        id: m.id,
        direction: "out",
        recipientRole: m.recipient_role,
        body: m.body,
        providerStatus: m.provider_status,
        createdAt: m.created_at,
      })),
      ...replies.map(replyItem),
    ]
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(-100);
    res.json({
      student: {
        id: student.id,
        name: student.name,
        avatarId: student.avatar_id || null,
      },
      messages,
    });
  });

  app.post("/api/support/inbox/:userId/reply", requireUser, (req, res) => {
    requireStaff(req);
    const input = req.body ?? {};
    if (Object.keys(input).some((key) => !REPLY_KEYS.includes(key)))
      fail(400, "Permintaan berisi kolom yang tidak dikenal.", "UNKNOWN_FIELD");
    if (typeof input.body !== "string")
      fail(400, "Pesan harus berupa teks.", "INVALID_BODY");
    const body = input.body.trim();
    if (body.length < 1 || body.length > 1000)
      fail(400, "Pesan harus 1–1000 karakter.", "INVALID_BODY");

    const student = db
      .prepare("SELECT id, name FROM users WHERE id=?")
      .get(req.params.userId);
    if (!student) fail(404, "Murid tidak ditemukan.", "NOT_FOUND");
    const isGuru = req.user.role === "guru";
    if (isGuru) {
      if (!guruCanAccessStudent(db, req.user.id, student.id))
        fail(403, "Ini bukan murid yang ditugaskan kepada Anda.", "FORBIDDEN");
      const hasThread = db
        .prepare(
          `SELECT id FROM support_messages m WHERE m.user_id=? AND m.recipient_role='guru' AND ${guruOwnerSql("m", true)} = ? LIMIT 1`,
        )
        .get(student.id, req.user.id);
      if (!hasThread)
        fail(404, "Belum ada pesan bantuan dari murid ini.", "NOT_FOUND");
    } else {
      const hasThread = db
        .prepare("SELECT id FROM support_messages WHERE user_id=? LIMIT 1")
        .get(student.id);
      if (!hasThread)
        fail(404, "Belum ada pesan bantuan dari murid ini.", "NOT_FOUND");
    }
    const id = newId();
    const createdAt = now();
    const senderRole = isGuru ? "guru" : "admin";
    const senderLabel = req.user.name;
    db.prepare(
      "INSERT INTO support_replies(id,user_id,provider_message_id,sender_label,sender_user_id,thread_role,body,created_at) VALUES(?,?,?,?,?,?,?,?)",
    ).run(
      id,
      student.id,
      `web:${id}`,
      senderLabel,
      req.user.id,
      senderRole,
      body,
      createdAt,
    );
    const replyPayload = {
      id,
      direction: "in",
      senderRole,
      senderLabel,
      body,
      createdAt,
    };
    broadcast((user) => user.id === student.id, {
      type: "support",
      kind: "reply",
      userId: student.id,
      reply: replyPayload,
    });
    const teacherId =
      effectiveTeacherId(db, student.id) || (isGuru ? req.user.id : null);
    broadcast(
      (user) =>
        user.role === "admin" ||
        (user.role === "guru" && user.id === teacherId),
      { type: "support", kind: "inbox", userId: student.id },
    );
    res.json({ ok: true, reply: replyPayload });
  });
}
