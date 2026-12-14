import { newId } from "./auth.js";
import { transact } from "./db.js";
import { enrichUser, listTeachers, DEFAULT_AVATAR_ID } from "./profiles.js";

const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};

export function sanitizeAnychatWidgetId(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return "";
  return /^[a-zA-Z0-9_-]{8,128}$/.test(cleaned) ? cleaned : "";
}

export function sanitizeWhatsappNumber(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "628214009988";
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  return digits;
}

export function installChat({
  app,
  db,
  now,
  requireUser,
  anychatWidgetId = process.env.ANYCHAT_WIDGET_ID,
  supportWhatsapp = process.env.SUPPORT_WA_NUMBER || "0821-4009988",
}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS chat_threads(
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL CHECK(target_type IN ('teacher','admin')),
      teacher_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      subject TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS chat_threads_student ON chat_threads(student_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS chat_threads_target ON chat_threads(target_type, teacher_id, updated_at DESC);
    CREATE TABLE IF NOT EXISTS chat_messages(
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL CHECK(sender_role IN ('student','teacher','admin')),
      body TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS chat_messages_thread ON chat_messages(thread_id, created_at ASC);
  `);

  const safeWidgetId = sanitizeAnychatWidgetId(anychatWidgetId);
  const safeWa = sanitizeWhatsappNumber(supportWhatsapp);

  const canAccessThread = (user, thread) => {
    if (!thread) return false;
    if (thread.student_id === user.id) return true;
    if (user.role === "teacher" && thread.target_type === "teacher") {
      return !thread.teacher_id || thread.teacher_id === user.id;
    }
    return false;
  };

  const hydrateThreads = (rows) =>
    rows.map((t) => {
      const lastMsg = db
        .prepare(
          "SELECT body, sender_role, created_at FROM chat_messages WHERE thread_id=? ORDER BY created_at DESC LIMIT 1",
        )
        .get(t.id);
      const msgCount = db
        .prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE thread_id=?")
        .get(t.id).n;
      return {
        id: t.id,
        studentId: t.student_id,
        studentName: t.student_name,
        studentAvatarId: t.student_avatar_id || DEFAULT_AVATAR_ID,
        targetType: t.target_type,
        teacherId: t.teacher_id || null,
        teacherName: t.teacher_name || null,
        teacherAvatarId: t.teacher_avatar_id || DEFAULT_AVATAR_ID,
        subject: t.subject,
        status: t.status,
        messageCount: msgCount,
        lastMessage: lastMsg
          ? {
              body: lastMsg.body,
              senderRole: lastMsg.sender_role,
              createdAt: lastMsg.created_at,
            }
          : null,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      };
    });

  // Public (authenticated) chat configuration: AnyChat widget ID (if configured) + WA bridge + teachers
  app.get("/api/chat/config", requireUser, (_req, res) => {
    res.json({
      anychatEnabled: Boolean(safeWidgetId),
      anychatWidgetId: safeWidgetId || null,
      anychatScriptUrl: safeWidgetId
        ? `https://api.anychat.one/widget/${safeWidgetId}`
        : null,
      supportWhatsapp: safeWa,
      supportDisplayPhone: "0821-4009988",
      supportBrand: "Admin OSEE Digital",
      teachers: listTeachers(db),
    });
  });

  // List chat threads for current student or teacher
  app.get("/api/chat/threads", requireUser, (req, res) => {
    const user = enrichUser(db, req.user);
    const scope = String(req.query.scope || "").trim();

    let rows;
    if (user.role === "teacher" && scope === "inbox") {
      rows = db
        .prepare(
          `SELECT t.*,
                  su.name AS student_name, sp.avatar_id AS student_avatar_id,
                  tu.name AS teacher_name, tp.avatar_id AS teacher_avatar_id
           FROM chat_threads t
           JOIN users su ON su.id = t.student_id
           LEFT JOIN user_profiles sp ON sp.user_id = su.id
           LEFT JOIN users tu ON tu.id = t.teacher_id
           LEFT JOIN user_profiles tp ON tp.user_id = tu.id
           WHERE t.target_type = 'teacher' AND (t.teacher_id IS NULL OR t.teacher_id = ?)
           ORDER BY t.updated_at DESC
           LIMIT 50`,
        )
        .all(user.id);
    } else {
      rows = db
        .prepare(
          `SELECT t.*,
                  su.name AS student_name, sp.avatar_id AS student_avatar_id,
                  tu.name AS teacher_name, tp.avatar_id AS teacher_avatar_id
           FROM chat_threads t
           JOIN users su ON su.id = t.student_id
           LEFT JOIN user_profiles sp ON sp.user_id = su.id
           LEFT JOIN users tu ON tu.id = t.teacher_id
           LEFT JOIN user_profiles tp ON tp.user_id = tu.id
           WHERE t.student_id = ?
           ORDER BY t.updated_at DESC
           LIMIT 50`,
        )
        .all(user.id);
    }

    res.json({ threads: hydrateThreads(rows) });
  });

  // Create (or reuse open) chat thread + send initial message
  app.post("/api/chat/threads", requireUser, (req, res) => {
    const user = enrichUser(db, req.user);
    const {
      targetType = "teacher",
      teacherId = null,
      subject = "",
      message = "",
    } = req.body ?? {};

    if (!["teacher", "admin"].includes(targetType)) {
      fail(400, "Tujuan chat harus Guru atau Admin.");
    }
    const cleanMsg = String(message || "").trim();
    if (cleanMsg.length < 1 || cleanMsg.length > 1000) {
      fail(400, "Pesan harus berisi 1–1000 karakter.");
    }
    const cleanSubject = String(subject || "").trim().slice(0, 100);

    let resolvedTeacherId = null;
    if (targetType === "teacher" && teacherId) {
      const targetUser = db
        .prepare(
          `SELECT u.id FROM users u
           JOIN user_profiles p ON p.user_id = u.id
           WHERE u.id = ? AND p.role = 'teacher'`,
        )
        .get(teacherId);
      if (!targetUser) fail(404, "Guru yang dipilih tidak ditemukan.");
      resolvedTeacherId = targetUser.id;
    }

    const out = transact(db, () => {
      const ts = now();
      const threadId = newId();
      db.prepare(
        `INSERT INTO chat_threads(id, student_id, target_type, teacher_id, subject, status, created_at, updated_at)
         VALUES(?,?,?,?,?,'open',?,?)`,
      ).run(
        threadId,
        user.id,
        targetType,
        resolvedTeacherId,
        cleanSubject || (targetType === "admin" ? "Kendala Webapp / Admin" : "Tanya Guru"),
        ts,
        ts,
      );

      const msgId = newId();
      db.prepare(
        `INSERT INTO chat_messages(id, thread_id, sender_id, sender_role, body, created_at)
         VALUES(?,?,?,?,?,?)`,
      ).run(msgId, threadId, user.id, user.role, cleanMsg, ts);

      const tRow = db
        .prepare(
          `SELECT t.*,
                  su.name AS student_name, sp.avatar_id AS student_avatar_id,
                  tu.name AS teacher_name, tp.avatar_id AS teacher_avatar_id
           FROM chat_threads t
           JOIN users su ON su.id = t.student_id
           LEFT JOIN user_profiles sp ON sp.user_id = su.id
           LEFT JOIN users tu ON tu.id = t.teacher_id
           LEFT JOIN user_profiles tp ON tp.user_id = tu.id
           WHERE t.id = ?`,
        )
        .get(threadId);
      return hydrateThreads([tRow])[0];
    });

    res.status(201).json({ thread: out });
  });

  // Read messages in a thread
  app.get("/api/chat/threads/:id/messages", requireUser, (req, res) => {
    const user = enrichUser(db, req.user);
    const thread = db
      .prepare("SELECT * FROM chat_threads WHERE id=?")
      .get(req.params.id);
    if (!canAccessThread(user, thread)) {
      fail(404, "Percakapan tidak ditemukan.");
    }
    const messages = db
      .prepare(
        `SELECT m.id, m.thread_id, m.sender_id, m.sender_role, m.body, m.created_at,
                u.name AS sender_name, p.avatar_id AS sender_avatar_id
         FROM chat_messages m
         JOIN users u ON u.id = m.sender_id
         LEFT JOIN user_profiles p ON p.user_id = u.id
         WHERE m.thread_id = ?
         ORDER BY m.created_at ASC`,
      )
      .all(thread.id)
      .map((m) => ({
        id: m.id,
        senderId: m.sender_id,
        senderName: m.sender_name,
        senderAvatarId: m.sender_avatar_id || DEFAULT_AVATAR_ID,
        senderRole: m.sender_role,
        isMine: m.sender_id === user.id,
        body: m.body,
        createdAt: m.created_at,
      }));
    res.json({ threadId: thread.id, status: thread.status, messages });
  });

  // Post a reply into an existing thread
  app.post("/api/chat/threads/:id/messages", requireUser, (req, res) => {
    const user = enrichUser(db, req.user);
    const body = String(req.body?.body ?? req.body?.message ?? "").trim();
    if (body.length < 1 || body.length > 1000) {
      fail(400, "Pesan harus berisi 1–1000 karakter.");
    }

    const msg = transact(db, () => {
      const thread = db
        .prepare("SELECT * FROM chat_threads WHERE id=?")
        .get(req.params.id);
      if (!canAccessThread(user, thread)) {
        fail(404, "Percakapan tidak ditemukan.");
      }

      const ts = now();
      const id = newId();
      db.prepare(
        `INSERT INTO chat_messages(id, thread_id, sender_id, sender_role, body, created_at)
         VALUES(?,?,?,?,?,?)`,
      ).run(id, thread.id, user.id, user.role, body, ts);

      // If an unassigned teacher thread gets answered by a teacher, assign that teacher
      if (user.role === "teacher" && thread.target_type === "teacher" && !thread.teacher_id) {
        db.prepare(
          "UPDATE chat_threads SET teacher_id=?, updated_at=? WHERE id=?",
        ).run(user.id, ts, thread.id);
      } else {
        db.prepare("UPDATE chat_threads SET updated_at=? WHERE id=?").run(
          ts,
          thread.id,
        );
      }

      return {
        id,
        senderId: user.id,
        senderName: user.name,
        senderAvatarId: user.avatar_id || DEFAULT_AVATAR_ID,
        senderRole: user.role,
        isMine: true,
        body,
        createdAt: ts,
      };
    });

    res.status(201).json({ message: msg });
  });
}
