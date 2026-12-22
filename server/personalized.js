import { newId } from "./auth.js";
import { transact } from "./db.js";

const parsePayload = (text) => {
  try {
    const value = JSON.parse(text ?? "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

export function personalizedForUser(db, userId, cycleId) {
  const rows = db
    .prepare(
      "SELECT p.id, p.position, p.question_id, p.created_at, q.subject, q.payload FROM personalized_items p JOIN question_bank q ON q.id=p.question_id WHERE p.user_id=? AND p.cycle_id=? ORDER BY p.position, p.created_at, p.id",
    )
    .all(userId, cycleId);
  return rows.map((row) => ({
    id: row.id,
    position: row.position,
    questionId: row.question_id,
    subject: row.subject,
    question: parsePayload(row.payload),
    createdAt: row.created_at,
  }));
}

export function installPersonalized({
  app,
  db,
  now,
  requireUser,
  requireRole,
}) {
  const staff = requireRole("guru", "admin");
  const fail = (status, message, code) => {
    throw Object.assign(new Error(message), { status, code });
  };
  const guard = (handler) => (req, res, next) => {
    try {
      return handler(req, res, next);
    } catch (error) {
      if (res.headersSent) return next(error);
      const status = error.status || 500;
      return res.status(status).json({
        error:
          status >= 500
            ? "Terjadi kesalahan server. Coba lagi."
            : error.message,
        ...(error.code && status < 500 ? { code: error.code } : {}),
      });
    }
  };
  const activeEnrollment = (userId) =>
    db
      .prepare(
        "SELECT * FROM enrollments WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
  const projectItem = (row) => ({
    id: row.id,
    cycleId: row.cycle_id,
    userId: row.user_id,
    questionId: row.question_id,
    position: row.position,
    subject: row.subject,
    question: parsePayload(row.payload),
    createdAt: row.created_at,
  });

  app.get(
    "/api/personalized",
    requireUser,
    staff,
    guard((req, res) => {
      const userId =
        typeof req.query.userId === "string" ? req.query.userId : "";
      const cycleId =
        typeof req.query.cycleId === "string" ? req.query.cycleId : "";
      if (!userId) fail(400, "userId wajib diisi.");
      const rows = db
        .prepare(
          "SELECT p.*, q.subject, q.payload FROM personalized_items p JOIN question_bank q ON q.id=p.question_id WHERE p.user_id=? AND (?='' OR p.cycle_id=?) ORDER BY p.position, p.created_at, p.id",
        )
        .all(userId, cycleId, cycleId);
      res.json({ items: rows.map(projectItem) });
    }),
  );

  app.post(
    "/api/personalized",
    requireUser,
    staff,
    guard((req, res) => {
      const { cycleId, userId, questionId, position } = req.body ?? {};
      if (typeof userId !== "string" || !userId)
        fail(400, "Murid wajib dipilih.");
      const user = db.prepare("SELECT * FROM users WHERE id=?").get(userId);
      if (!user) fail(404, "Murid tidak ditemukan.");
      if ((user.role ?? "murid") !== "murid")
        fail(400, "Personalized hanya untuk murid.");
      let cycle = null;
      if (typeof cycleId === "string" && cycleId) {
        cycle = db.prepare("SELECT * FROM cycles WHERE id=?").get(cycleId);
        if (!cycle) fail(404, "Cycle tidak ditemukan.");
      } else {
        cycle = activeEnrollment(userId);
        if (!cycle) fail(400, "Murid belum terdaftar di cycle.");
      }
      if (typeof questionId !== "string" || !questionId)
        fail(400, "Soal wajib dipilih.");
      const question = db
        .prepare("SELECT id,subject,payload FROM question_bank WHERE id=?")
        .get(questionId);
      if (!question) fail(404, "Soal tidak ditemukan di question bank.");
      const existing = db
        .prepare(
          "SELECT * FROM personalized_items WHERE user_id=? AND question_id=? AND cycle_id=?",
        )
        .get(userId, questionId, cycle.id);
      if (existing)
        return res.status(409).json({
          error: "Soal ini sudah ada di Kurikulum 4 murid.",
          code: "DUPLICATE",
        });
      const last = db
        .prepare(
          "SELECT COALESCE(MAX(position), -1) AS max FROM personalized_items WHERE user_id=? AND cycle_id=?",
        )
        .get(userId, cycle.id);
      let pos = Number.isSafeInteger(position)
        ? position
        : (last?.max ?? -1) + 1;
      if (pos < 0) pos = 0;
      const id = newId();
      db.prepare(
        "INSERT INTO personalized_items(id,cycle_id,user_id,question_id,position,created_by,created_at) VALUES(?,?,?,?,?,?,?)",
      ).run(id, cycle.id, userId, questionId, pos, req.user.id, now());
      const row = db
        .prepare(
          "SELECT p.*, q.subject, q.payload FROM personalized_items p JOIN question_bank q ON q.id=p.question_id WHERE p.id=?",
        )
        .get(id);
      res.status(201).json({ item: projectItem(row) });
    }),
  );

  app.patch(
    "/api/personalized/reorder",
    requireUser,
    staff,
    guard((req, res) => {
      const { userId, cycleId, ids } = req.body ?? {};
      if (typeof userId !== "string" || !userId) fail(400, "userId wajib.");
      if (!Array.isArray(ids) || ids.length > 500)
        fail(400, "Urutan soal tidak valid.");
      if (!ids.every((id) => typeof id === "string"))
        fail(400, "Urutan soal tidak valid.");
      const rows = db
        .prepare(
          "SELECT id FROM personalized_items WHERE user_id=? AND (?='' OR cycle_id=?)",
        )
        .all(userId, cycleId ?? "", cycleId ?? "");
      const owned = new Set(rows.map((r) => r.id));
      if (ids.some((id) => !owned.has(id)))
        fail(400, "Ada soal yang bukan milik murid ini.");
      transact(db, () => {
        const update = db.prepare(
          "UPDATE personalized_items SET position=? WHERE id=? AND user_id=?",
        );
        ids.forEach((id, index) => update.run(index, id, userId));
      });
      res.json({ ok: true, count: ids.length });
    }),
  );

  app.delete(
    "/api/personalized/:id",
    requireUser,
    staff,
    guard((req, res) => {
      const row = db
        .prepare("SELECT * FROM personalized_items WHERE id=?")
        .get(req.params.id);
      if (!row) fail(404, "Soal personalized tidak ditemukan.");
      transact(db, () => {
        db.prepare("DELETE FROM personalized_items WHERE id=?").run(row.id);
        const rest = db
          .prepare(
            "SELECT id FROM personalized_items WHERE user_id=? AND cycle_id=? ORDER BY position, created_at, id",
          )
          .all(row.user_id, row.cycle_id);
        const update = db.prepare(
          "UPDATE personalized_items SET position=? WHERE id=?",
        );
        rest.forEach((item, index) => update.run(index, item.id));
      });
      res.json({ ok: true });
    }),
  );

  app.get(
    "/api/personalized/me",
    requireUser,
    guard((req, res) => {
      if ((req.user.role ?? "murid") !== "murid")
        fail(403, "Kurikulum 4 hanya untuk murid.", "NOT_ENROLLED");
      const enrollment = activeEnrollment(req.user.id);
      if (!enrollment)
        fail(
          403,
          "Kamu belum terdaftar di cycle belajar. Hubungi admin.",
          "NOT_ENROLLED",
        );
      const items = personalizedForUser(
        db,
        req.user.id,
        enrollment.cycle_id,
      ).map((item) => ({
        id: item.id,
        position: item.position,
        questionId: item.questionId,
        subject: item.subject,
        prompt: item.question?.prompt ?? "",
        options: Array.isArray(item.question?.options)
          ? item.question.options
          : [],
        audioUrl: item.question?.audioUrl ?? null,
      }));
      res.json({ cycleId: enrollment.cycle_id, items });
    }),
  );

  app.get(
    "/api/personalized/question/:id",
    requireUser,
    staff,
    guard((req, res) => {
      const row = db
        .prepare("SELECT id,subject,payload FROM question_bank WHERE id=?")
        .get(req.params.id);
      if (!row) fail(404, "Soal tidak ditemukan.");
      res.json({
        question: {
          id: row.id,
          subject: row.subject,
          ...(parsePayload(row.payload) ?? {}),
        },
      });
    }),
  );
}
