import { newId } from "./auth.js";
import { transact } from "./db.js";
import { activeEnrollment } from "./blueprint.js";

const TOTAL_ITEMS = 27;

function parseJson(value) {
  if (value == null) return null;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function mapDiagnostic(row) {
  if (!row) return null;
  return {
    attemptRef: row.attempt_ref,
    totalScore: row.total_score,
    subtopics: parseJson(row.subtopics),
    weakTopics: parseJson(row.weak_topics),
    createdAt: row.created_at,
  };
}

function latestDiagnostic(db, userId, cycleId, type) {
  return db
    .prepare(
      "SELECT * FROM diagnostic_results WHERE user_id=? AND cycle_id=? AND assessment_type=? ORDER BY created_at DESC, attempt_ref DESC LIMIT 1",
    )
    .get(userId, cycleId, type);
}

function computeProgress(db, userId, cycleId) {
  const preTest = Boolean(latestDiagnostic(db, userId, cycleId, "pre_test"));
  const postTest = Boolean(latestDiagnostic(db, userId, cycleId, "post_test"));
  const nodesCompleted = db
    .prepare(
      "SELECT COUNT(*) n FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND day IN (2,3,4,5,6)",
    )
    .get(userId, cycleId).n;
  const completed =
    (preTest ? 1 : 0) + (postTest ? 1 : 0) + Math.min(nodesCompleted, 25);
  const percent = Math.floor((completed / TOTAL_ITEMS) * 100);
  return { percent, completed, preTest, postTest, nodesCompleted };
}

function subtopicDeltas(pre, post) {
  const prev = pre && typeof pre === "object" ? pre : {};
  const next = post && typeof post === "object" ? post : {};
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  const deltas = {};
  for (const key of keys) {
    const before = Number(prev[key] ?? 0);
    const after = Number(next[key] ?? 0);
    deltas[key] =
      (Number.isFinite(after) ? after : 0) -
      (Number.isFinite(before) ? before : 0);
  }
  return deltas;
}

function certificateRow(db, userId, cycleId) {
  return db
    .prepare("SELECT * FROM certificates WHERE user_id=? AND cycle_id=?")
    .get(userId, cycleId);
}

export function installCertificate({ app, db, now, requireUser, requireRole }) {
  const fail = (status, message, code) => {
    throw Object.assign(new Error(message), { status, code });
  };
  const guard = (handler) => (req, res, next) => {
    try {
      return handler(req, res, next);
    } catch (error) {
      const status = error.status || 500;
      if (res.headersSent) return next(error);
      return res.status(status).json({
        error:
          status >= 500
            ? "Terjadi kesalahan server. Coba lagi."
            : error.message,
        ...(error.code && status < 500 ? { code: error.code } : {}),
      });
    }
  };
  const requireStudentEnrollment = (req) => {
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

  app.get(
    "/api/blueprint/comparison",
    requireUser,
    guard((req, res) => {
      const enrollment = requireStudentEnrollment(req);
      const cycleId = enrollment.cycle_id;
      const pre = mapDiagnostic(
        latestDiagnostic(db, req.user.id, cycleId, "pre_test"),
      );
      const post = mapDiagnostic(
        latestDiagnostic(db, req.user.id, cycleId, "post_test"),
      );
      res.json({
        pre,
        post,
        missingBaseline: !pre,
        pending: !post,
        deltas:
          pre && post
            ? {
                total: (post.totalScore ?? 0) - (pre.totalScore ?? 0),
                subtopics: subtopicDeltas(pre.subtopics, post.subtopics),
              }
            : null,
      });
    }),
  );

  app.get(
    "/api/blueprint/completion",
    requireUser,
    guard((req, res) => {
      const enrollment = requireStudentEnrollment(req);
      const cycleId = enrollment.cycle_id;
      const progress = computeProgress(db, req.user.id, cycleId);
      const cert = certificateRow(db, req.user.id, cycleId);
      res.json({
        progress: {
          percent: progress.percent,
          completed: progress.completed,
          total: TOTAL_ITEMS,
          preTest: progress.preTest,
          postTest: progress.postTest,
          nodesCompleted: progress.nodesCompleted,
        },
        certificate: cert ? { id: cert.id, issuedAt: cert.issued_at } : null,
      });
    }),
  );

  app.get(
    "/api/blueprint/certificate",
    requireUser,
    guard((req, res) => {
      const enrollment = requireStudentEnrollment(req);
      const cycleId = enrollment.cycle_id;
      const progress = computeProgress(db, req.user.id, cycleId);
      const summary = {
        percent: progress.percent,
        completed: progress.completed,
        total: TOTAL_ITEMS,
      };
      if (progress.completed !== TOTAL_ITEMS) {
        res.json({ issued: false, progress: summary, certificate: null });
        return;
      }
      const cert = transact(db, () => {
        db.prepare(
          "INSERT INTO certificates(id,user_id,cycle_id,issued_at) VALUES(?,?,?,?) ON CONFLICT(user_id,cycle_id) DO NOTHING",
        ).run(newId(), req.user.id, cycleId, now());
        return certificateRow(db, req.user.id, cycleId);
      });
      const user = db
        .prepare("SELECT name FROM users WHERE id=?")
        .get(req.user.id);
      res.json({
        issued: true,
        progress: summary,
        certificate: {
          id: cert.id,
          studentName: user?.name ?? null,
          cycleId: cert.cycle_id,
          day1Date: enrollment.day1_date,
          issuedAt: cert.issued_at,
        },
      });
    }),
  );

  app.get(
    "/api/blueprint/certificates",
    requireUser,
    requireRole("guru", "admin"),
    guard((req, res) => {
      const cycleId =
        typeof req.query.cycleId === "string" && req.query.cycleId
          ? req.query.cycleId
          : null;
      const rows = db
        .prepare(
          `SELECT c.id, c.user_id, u.name student_name, c.cycle_id,
                  COALESCE(
                    (SELECT e.day1_date FROM enrollments e
                      WHERE e.user_id=c.user_id AND e.cycle_id=c.cycle_id
                      ORDER BY e.created_at DESC LIMIT 1),
                    cy.day1_date
                  ) day1_date,
                  c.issued_at
           FROM certificates c
           JOIN users u ON u.id=c.user_id
           LEFT JOIN cycles cy ON cy.id=c.cycle_id
           WHERE (? IS NULL OR c.cycle_id=?)
           ORDER BY c.issued_at DESC, c.id DESC`,
        )
        .all(cycleId, cycleId);
      res.json({
        certificates: rows.map((row) => ({
          id: row.id,
          userId: row.user_id,
          studentName: row.student_name,
          cycleId: row.cycle_id,
          day1Date: row.day1_date,
          issuedAt: row.issued_at,
        })),
      });
    }),
  );
}
