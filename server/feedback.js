import { newId } from "./auth.js";

const FIELDS = [
  "motivation",
  "appreciation",
  "note",
  "evaluation",
  "recommendation",
];

const FAIL_MESSAGES = {
  motivation: "Motivasi",
  appreciation: "Apresiasi",
  note: "Catatan guru",
  evaluation: "Evaluasi",
  recommendation: "Rekomendasi",
};

export function installFeedback({ app, db, now, requireUser, requireRole }) {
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
  const project = (row) =>
    row
      ? {
          id: row.id,
          userId: row.user_id,
          authorId: row.author_id,
          motivation: row.motivation ?? "",
          appreciation: row.appreciation ?? "",
          note: row.note ?? "",
          evaluation: row.evaluation ?? "",
          recommendation: row.recommendation ?? "",
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }
      : null;
  const getUser = (id) =>
    db.prepare("SELECT id,role FROM users WHERE id=?").get(id);

  app.get(
    "/api/feedback/me",
    requireUser,
    guard((req, res) => {
      if ((req.user.role ?? "murid") !== "murid")
        fail(403, "Feedback hanya untuk murid.");
      const row = db
        .prepare("SELECT * FROM student_feedback WHERE user_id=?")
        .get(req.user.id);
      res.json({ feedback: project(row) });
    }),
  );

  app.get(
    "/api/feedback",
    requireUser,
    staff,
    guard((req, res) => {
      const userId =
        typeof req.query.userId === "string" ? req.query.userId : "";
      const rows = userId
        ? db
            .prepare("SELECT * FROM student_feedback WHERE user_id=?")
            .all(userId)
        : db
            .prepare(
              "SELECT f.*, u.name AS user_name, u.email AS user_email FROM student_feedback f JOIN users u ON u.id=f.user_id ORDER BY f.updated_at DESC",
            )
            .all();
      res.json({
        feedback: rows.map((row) => ({
          ...project(row),
          userName: row.user_name ?? undefined,
          userEmail: row.user_email ?? undefined,
        })),
      });
    }),
  );

  app.put(
    "/api/feedback/:userId",
    requireUser,
    staff,
    guard((req, res) => {
      const target = getUser(req.params.userId);
      if (!target) fail(404, "Pengguna tidak ditemukan.");
      if ((target.role ?? "murid") !== "murid")
        fail(400, "Feedback hanya untuk murid.");
      const payload = req.body ?? {};
      for (const field of FIELDS) {
        const value = payload[field];
        if (value === undefined || value === null) continue;
        if (typeof value !== "string")
          fail(400, `${FAIL_MESSAGES[field]} harus berupa teks.`);
        if (value.length > 2000)
          fail(400, `${FAIL_MESSAGES[field]} maksimal 2000 karakter.`);
      }
      const existing = db
        .prepare("SELECT * FROM student_feedback WHERE user_id=?")
        .get(target.id);
      const values = Object.fromEntries(
        FIELDS.map((field) => [
          field,
          payload[field] !== undefined && payload[field] !== null
            ? payload[field].trim()
            : (existing?.[field] ?? ""),
        ]),
      );
      if (Object.values(values).every((value) => !value))
        fail(400, "Isi minimal satu pesan feedback.");
      const timestamp = now();
      if (existing) {
        db.prepare(
          "UPDATE student_feedback SET author_id=?,motivation=?,appreciation=?,note=?,evaluation=?,recommendation=?,updated_at=? WHERE user_id=?",
        ).run(
          req.user.id,
          values.motivation,
          values.appreciation,
          values.note,
          values.evaluation,
          values.recommendation,
          timestamp,
          target.id,
        );
      } else {
        db.prepare(
          "INSERT INTO student_feedback(id,user_id,author_id,motivation,appreciation,note,evaluation,recommendation,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        ).run(
          newId(),
          target.id,
          req.user.id,
          values.motivation,
          values.appreciation,
          values.note,
          values.evaluation,
          values.recommendation,
          timestamp,
          timestamp,
        );
      }
      const row = db
        .prepare("SELECT * FROM student_feedback WHERE user_id=?")
        .get(target.id);
      res.json({ feedback: project(row) });
    }),
  );

  app.delete(
    "/api/feedback/:userId",
    requireUser,
    staff,
    guard((req, res) => {
      const result = db
        .prepare("DELETE FROM student_feedback WHERE user_id=?")
        .run(req.params.userId);
      if (!result.changes) fail(404, "Feedback tidak ditemukan.");
      res.json({ ok: true });
    }),
  );
}

export function feedbackForUser(db, userId) {
  const row = db
    .prepare("SELECT * FROM student_feedback WHERE user_id=?")
    .get(userId);
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    authorId: row.author_id,
    motivation: row.motivation ?? "",
    appreciation: row.appreciation ?? "",
    note: row.note ?? "",
    evaluation: row.evaluation ?? "",
    recommendation: row.recommendation ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
