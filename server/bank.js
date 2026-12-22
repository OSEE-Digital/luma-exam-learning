import { newId } from "./auth.js";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const AUDIO_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "content",
  "bank",
  "audio",
);

const SUBJECTS = ["listening", "structure", "written", "reading"];
const MATERIAL_KINDS = [
  "grammar",
  "lesson",
  "vocabulary",
  "strategy",
  "video",
  "writing",
  "listening",
  "pronunciation",
  "speaking",
  "band",
  "diagnostic",
];
const WINDOW_SIZE = 20;
const WIB_OFFSET = 7 * 3600000;
const WEEK_MS = 7 * 86400000;
const EPOCH_MS = Date.parse("2026-01-04T00:00:00+07:00");

export function rotationWeek(ms) {
  return Math.floor((ms - EPOCH_MS) / WEEK_MS);
}

const payloadValid = (payload) => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    return false;
  if (payload.kind !== "choice") return false;
  if (typeof payload.prompt !== "string" || !payload.prompt.trim())
    return false;
  const { options, accepted } = payload;
  if (!Array.isArray(options) || options.length < 1) return false;
  if (!options.every((option) => typeof option === "string")) return false;
  if (!Array.isArray(accepted) || accepted.length < 1) return false;
  if (!accepted.every((answer) => typeof answer === "string")) return false;
  return options.includes(accepted[0]);
};

const poolFor = (db, subject) =>
  db
    .prepare(
      "SELECT id,subject,payload FROM question_bank WHERE subject=? ORDER BY id",
    )
    .all(subject);

function rotate(rows, week) {
  const total = rows.length;
  if (!total) return [];
  const offset = (((week * WINDOW_SIZE) % total) + total) % total;
  const count = Math.min(WINDOW_SIZE, total);
  const slice = [];
  for (let i = 0; i < count; i += 1) slice.push(rows[(offset + i) % total]);
  return slice;
}

export function installBank({ app, db, now, requireUser, requireRole }) {
  const fail = (status, message, code) => {
    throw Object.assign(new Error(message), { status, code });
  };
  const guard = (handler) => (req, res, next) => {
    try {
      handler(req, res, next);
    } catch (error) {
      if (res.headersSent) return next(error);
      const status = error.status || 500;
      res.status(status).json({
        error:
          status >= 500
            ? "Terjadi kesalahan server. Coba lagi."
            : error.message,
        ...(error.code && status < 500 ? { code: error.code } : {}),
      });
    }
  };
  const admin = requireRole("admin");
  const staff = requireRole("guru", "admin");
  const activeEnrollment = (userId) =>
    db
      .prepare(
        "SELECT * FROM enrollments WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
  const ensureBankMaterialAccess = (req) => {
    const role = req.user.role ?? "murid";
    if (role === "guru" || role === "admin") return;
    if (role !== "murid")
      fail(403, "Bank materi hanya untuk murid.", "NOT_ENROLLED");
    if (!activeEnrollment(req.user.id))
      fail(
        403,
        "Kamu belum terdaftar di cycle belajar. Hubungi admin.",
        "NOT_ENROLLED",
      );
  };

  app.post(
    "/api/admin/bank/import",
    requireUser,
    admin,
    guard((req, res) => {
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      let created = 0;
      for (const item of items) {
        const subject = item?.subject;
        const payload = item?.payload;
        if (!SUBJECTS.includes(subject) || !payloadValid(payload)) continue;
        db.prepare(
          "INSERT INTO question_bank(id,subject,payload,created_at) VALUES(?,?,?,?)",
        ).run(newId(), subject, JSON.stringify(payload), now());
        created += 1;
      }
      res.status(201).json({ created });
    }),
  );

  app.get(
    "/api/bank/slice",
    requireUser,
    guard((req, res) => {
      if ((req.user.role ?? "murid") !== "murid")
        fail(403, "Bank soal hanya untuk murid.", "NOT_ENROLLED");
      if (!activeEnrollment(req.user.id))
        fail(
          403,
          "Kamu belum terdaftar di cycle belajar. Hubungi admin.",
          "NOT_ENROLLED",
        );
      const week = rotationWeek(now());
      const subjects = {};
      for (const subject of SUBJECTS) {
        subjects[subject] = rotate(poolFor(db, subject), week).map((row) => ({
          id: row.id,
          subject: row.subject,
          payload: JSON.parse(row.payload),
        }));
      }
      res.json({ rotationWeek: week, subjects });
    }),
  );

  app.get(
    "/api/bank/materials",
    requireUser,
    guard((req, res) => {
      ensureBankMaterialAccess(req);
      const counts = {};
      for (const row of db
        .prepare("SELECT kind, COUNT(*) n FROM bank_materials GROUP BY kind")
        .all())
        counts[row.kind] = row.n;
      res.json({
        rotationWeek: rotationWeek(now()),
        kinds: MATERIAL_KINDS.filter((k) => counts[k] > 0).map((k) => ({
          kind: k,
          count: counts[k],
        })),
      });
    }),
  );

  app.get(
    "/api/bank/materials/:kind",
    requireUser,
    guard((req, res) => {
      ensureBankMaterialAccess(req);
      const kind = req.params.kind;
      if (!MATERIAL_KINDS.includes(kind))
        fail(404, "Jenis materi tidak ditemukan.");
      const rows = db
        .prepare(
          "SELECT id,kind,section,test_type,title,payload FROM bank_materials WHERE kind=? ORDER BY created_at, id",
        )
        .all(kind);
      res.json({
        kind,
        items: rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          section: r.section,
          testType: r.test_type,
          title: r.title,
          payload: JSON.parse(r.payload),
        })),
      });
    }),
  );

  app.get(
    "/api/admin/bank/rotation",
    requireUser,
    staff,
    guard((req, res) => {
      const week = rotationWeek(now());
      const counts = {};
      const windows = {};
      for (const subject of SUBJECTS) {
        const rows = poolFor(db, subject);
        counts[subject] = rows.length;
        windows[subject] = rotate(rows, week).map((row) => row.id);
      }
      res.json({ rotationWeek: week, counts, windows });
    }),
  );

  app.get(
    "/api/admin/bank/questions",
    requireUser,
    staff,
    guard((req, res) => {
      const subject =
        typeof req.query.subject === "string" ? req.query.subject : "";
      const search = typeof req.query.q === "string" ? req.query.q.trim() : "";
      let page = Number.parseInt(req.query.page, 10);
      let pageSize = Number.parseInt(req.query.pageSize, 10);
      if (!Number.isSafeInteger(page) || page < 1) page = 1;
      if (!Number.isSafeInteger(pageSize)) pageSize = 12;
      pageSize = Math.min(Math.max(pageSize, 1), 100);

      const where = [];
      const params = [];
      if (SUBJECTS.includes(subject)) {
        where.push("subject = ?");
        params.push(subject);
      }
      if (search) {
        where.push("payload LIKE ?");
        params.push(`%${search}%`);
      }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const total = db
        .prepare(`SELECT COUNT(*) n FROM question_bank ${whereSql}`)
        .get(...params).n;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      if (page > pages) page = pages;
      const offset = (page - 1) * pageSize;
      const rows = db
        .prepare(
          `SELECT id,subject,payload,created_at FROM question_bank ${whereSql} ORDER BY subject, created_at, id LIMIT ? OFFSET ?`,
        )
        .all(...params, pageSize, offset);
      res.json({
        total,
        page,
        pageSize,
        pages,
        questions: rows.map((row) => ({
          id: row.id,
          subject: row.subject,
          createdAt: row.created_at,
          payload: JSON.parse(row.payload),
        })),
      });
    }),
  );

  app.delete(
    "/api/admin/bank/questions/:id",
    requireUser,
    admin,
    guard((req, res) => {
      const result = db
        .prepare("DELETE FROM question_bank WHERE id=?")
        .run(req.params.id);
      if (!result.changes) fail(404, "Soal tidak ditemukan.");
      res.json({ ok: true });
    }),
  );

  app.get("/api/bank/audio/:file", requireUser, (req, res) => {
    const file = req.params.file;
    if (!/^[A-Za-z0-9_-]+\.mp3$/.test(file))
      return res.status(400).json({ error: "Nama file audio tidak valid." });
    const abs = path.join(AUDIO_DIR, file);
    if (!abs.startsWith(AUDIO_DIR + path.sep) || !fs.existsSync(abs))
      return res.status(404).json({ error: "Audio tidak ditemukan." });
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Cache-Control", "private, no-store");
    res.sendFile(file, { root: AUDIO_DIR, dotfiles: "deny" });
  });
}
