import { newId } from "./auth.js";
import { activeEnrollment, isDayUnlocked } from "./blueprint.js";
import { transact } from "./db.js";

const DAYS = [2, 3, 4, 5, 6];

const mapCode = (row) => ({
  id: row.id,
  code: row.code,
  userId: row.user_id,
  cycleId: row.cycle_id,
  day: row.day,
  expiresAt: row.expires_at,
  redeemedAt: row.redeemed_at,
  createdAt: row.created_at,
});

function parseExpiresAt(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value))
      throw Object.assign(new Error("expiresAt tidak valid."), {
        status: 400,
        code: "INVALID_EXPIRES_AT",
      });
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed)
      throw Object.assign(new Error("expiresAt tidak valid."), {
        status: 400,
        code: "INVALID_EXPIRES_AT",
      });
    const ms = /^-?\d+$/.test(trimmed) ? Number(trimmed) : Date.parse(trimmed);
    if (!Number.isFinite(ms))
      throw Object.assign(new Error("expiresAt tidak valid."), {
        status: 400,
        code: "INVALID_EXPIRES_AT",
      });
    return ms;
  }
  throw Object.assign(new Error("expiresAt tidak valid."), {
    status: 400,
    code: "INVALID_EXPIRES_AT",
  });
}

export function installRoblox({ app, db, now, requireUser, requireRole }) {
  const fail = (status, message, code, extra = {}) => {
    throw Object.assign(new Error(message), { status, code, ...extra });
  };
  const guard = (handler) => (req, res, next) => {
    try {
      return handler(req, res, next);
    } catch (error) {
      const status = error.status || 500;
      if (res.headersSent) return next(error);
      if (status >= 500) return next(error);
      return res.status(status).json({
        error: error.message,
        ...(error.code ? { code: error.code } : {}),
        ...(error.prerequisite ? { prerequisite: error.prerequisite } : {}),
      });
    }
  };
  const requireMuridEnrollment = (req) => {
    if ((req.user.role ?? "murid") !== "murid")
      fail(403, "Blueprint hanya untuk murid.", "NOT_ENROLLED");
    const enrollment = activeEnrollment(db, req.user.id);
    if (!enrollment)
      fail(
        403,
        "Kamu belum terdaftar di cycle belajar. Hubungi admin.",
        "NOT_ENROLLED",
      );
    return enrollment;
  };

  app.post(
    "/api/blueprint/redeem-codes",
    requireUser,
    requireRole("guru", "admin"),
    guard((req, res) => {
      const body = req.body ?? {};
      let rawCodes;
      if (body.codes !== undefined) {
        if (!Array.isArray(body.codes))
          fail(400, "codes harus berupa array.", "INVALID_CODES");
        rawCodes = [...body.codes];
        if (body.code !== undefined) rawCodes.push(body.code);
      } else if (body.code !== undefined) {
        rawCodes = [body.code];
      } else {
        fail(400, "Kode wajib diisi.", "INVALID_CODES");
      }
      if (!rawCodes.length) fail(400, "Kode wajib diisi.", "INVALID_CODES");

      const codes = rawCodes.map((value) => {
        if (typeof value !== "string" || !value.trim())
          fail(400, "Kode tidak valid.", "INVALID_CODES");
        return value.trim();
      });
      if (new Set(codes).size !== codes.length)
        fail(400, "Kode dalam daftar harus unik.", "DUPLICATE_CODE");

      const { userId, day } = body;
      if (typeof userId !== "string" || !userId)
        fail(400, "userId wajib diisi.", "INVALID_USER");
      const target = db
        .prepare("SELECT id, role FROM users WHERE id=?")
        .get(userId);
      if (!target || (target.role ?? "murid") !== "murid")
        fail(400, "Murid tidak ditemukan.", "INVALID_USER");

      if (!Number.isInteger(day) || !DAYS.includes(day))
        fail(400, "Hari harus antara 2 dan 6.", "INVALID_DAY");

      const enrollment = activeEnrollment(db, userId);
      if (!enrollment)
        fail(400, "Murid belum terdaftar di cycle aktif.", "NOT_ENROLLED");
      let cycleId =
        body.cycleId === undefined ||
        body.cycleId === null ||
        body.cycleId === ""
          ? enrollment.cycle_id
          : body.cycleId;
      if (typeof cycleId !== "string")
        fail(400, "cycleId tidak valid.", "INVALID_CYCLE");
      if (cycleId !== enrollment.cycle_id)
        fail(
          400,
          "cycleId tidak sesuai dengan cycle enrollment aktif murid.",
          "CYCLE_MISMATCH",
        );

      const expiresAt = parseExpiresAt(body.expiresAt);
      const createdAt = now();
      let created = 0;
      let skipped = 0;
      transact(db, () => {
        const stmt = db.prepare(
          "INSERT INTO roblox_codes(id,code,user_id,cycle_id,day,expires_at,redeemed_at,created_at) VALUES(?,?,?,?,?,?,NULL,?) ON CONFLICT(code) DO NOTHING",
        );
        for (const code of codes) {
          const info = stmt.run(
            newId(),
            code,
            userId,
            cycleId,
            day,
            expiresAt,
            createdAt,
          );
          if (info.changes > 0) created += 1;
          else skipped += 1;
        }
      });
      res.status(201).json({ created, skipped });
    }),
  );

  app.get(
    "/api/blueprint/redeem-codes",
    requireUser,
    requireRole("guru", "admin"),
    guard((req, res) => {
      const clauses = [];
      const params = [];
      if (typeof req.query.cycleId === "string" && req.query.cycleId) {
        clauses.push("cycle_id=?");
        params.push(req.query.cycleId);
      }
      if (typeof req.query.userId === "string" && req.query.userId) {
        clauses.push("user_id=?");
        params.push(req.query.userId);
      }
      let sql = "SELECT * FROM roblox_codes";
      if (clauses.length) sql += ` WHERE ${clauses.join(" AND ")}`;
      sql += " ORDER BY created_at ASC, code ASC";
      const rows = db.prepare(sql).all(...params);
      res.json({ codes: rows.map(mapCode) });
    }),
  );

  app.post(
    "/api/blueprint/roblox/redeem",
    requireUser,
    guard((req, res) => {
      const enrollment = requireMuridEnrollment(req);
      const rawCode = req.body?.code;
      if (typeof rawCode !== "string" || !rawCode.trim())
        fail(400, "Kode tidak valid.", "INVALID_CODE");
      const code = rawCode.trim();
      const row = db
        .prepare("SELECT * FROM roblox_codes WHERE code=?")
        .get(code);
      if (!row) fail(404, "Kode tidak valid.", "INVALID_CODE");
      if (row.user_id !== req.user.id)
        fail(403, "Kode ini bukan milikmu.", "FORBIDDEN");
      if (row.cycle_id !== enrollment.cycle_id)
        fail(403, "Kode bukan untuk cycle aktifmu.", "FORBIDDEN");
      if (!Number.isInteger(row.day) || !DAYS.includes(row.day))
        fail(400, "Hari tidak valid.", "INVALID_DAY");

      const nowMs = now();
      const unlock = isDayUnlocked(db, {
        userId: req.user.id,
        cycleId: enrollment.cycle_id,
        enrollment,
        day: row.day,
        nowMs,
      });
      if (!unlock.unlocked)
        fail(403, "Hari ini belum terbuka.", "LOCKED", {
          prerequisite: unlock.prerequisite,
        });

      if (row.expires_at != null && nowMs > row.expires_at)
        fail(400, "Kode sudah kedaluwarsa.", "EXPIRED");

      if (row.redeemed_at != null)
        return res.json({ ok: true, idempotent: true, day: row.day });

      transact(db, () => {
        db.prepare(
          "UPDATE roblox_codes SET redeemed_at=? WHERE id=? AND redeemed_at IS NULL",
        ).run(nowMs, row.id);
        db.prepare(
          "INSERT INTO blueprint_node_progress(id,user_id,cycle_id,day,node,completed_at) VALUES(?,?,?,?, 'roblox', ?) ON CONFLICT(user_id,cycle_id,day,node) DO NOTHING",
        ).run(newId(), req.user.id, enrollment.cycle_id, row.day, nowMs);
      });
      res.json({
        ok: true,
        day: row.day,
        completed: true,
        node: "roblox",
      });
    }),
  );

  app.get(
    "/api/blueprint/roblox",
    requireUser,
    guard((req, res) => {
      const enrollment = requireMuridEnrollment(req);
      const rows = db
        .prepare(
          "SELECT day FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND node='roblox' AND day BETWEEN 2 AND 6",
        )
        .all(req.user.id, enrollment.cycle_id);
      const done = new Set(rows.map((r) => r.day));
      res.json({
        completedDays: DAYS.map((day) => done.has(day)),
        pendingDays: DAYS.filter((day) => !done.has(day)),
      });
    }),
  );
}
