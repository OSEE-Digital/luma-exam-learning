import { newId } from "./auth.js";
import { transact } from "./db.js";
import { activeEnrollment, getBlueprintConfig, wibDay } from "./blueprint.js";

const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};

const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function parseStoredJson(value, fallback) {
  if (typeof value !== "string") return value ?? fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function mapResult(row) {
  if (!row) return null;
  return {
    id: row.id,
    assessmentType: row.assessment_type,
    attemptRef: row.attempt_ref,
    totalScore: row.total_score ?? null,
    subtopics: parseStoredJson(row.subtopics, {}),
    weakTopics: parseStoredJson(row.weak_topics, []),
  };
}

function deriveWeakTopics(subtopics) {
  if (!isPlainObject(subtopics)) return ["general"];
  const entries = Object.entries(subtopics).filter(
    ([, score]) => typeof score === "number" && Number.isFinite(score),
  );
  if (!entries.length) return ["general"];
  entries.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  const below = entries
    .filter(([, score]) => score < 60)
    .slice(0, 2)
    .map(([key]) => key);
  if (below.length) return below;
  return entries.slice(0, 2).map(([key]) => key);
}

function topicTokens(topic) {
  const lower = topic.toLowerCase().trim();
  const tokens = new Set(
    lower
      .split(/[^a-z0-9]+/)
      .map((part) => part.trim())
      .filter((part) => part.length >= 2),
  );
  if (lower) tokens.add(lower);
  return [...tokens];
}

function unlockAdditional(db, { userId, cycleId, weakTopics, nowMs }) {
  const topics = weakTopics.length ? weakTopics : ["general"];
  const materials = db
    .prepare(
      "SELECT id,kind,section,title,payload FROM bank_materials WHERE kind IN ('grammar','lesson','vocabulary','strategy') ORDER BY title, id",
    )
    .all();
  const selected = [];
  const seen = new Set();
  for (const material of materials) {
    const haystack =
      `${material.title ?? ""} ${material.payload ?? ""}`.toLowerCase();
    let matchedTopic = null;
    for (const topic of topics) {
      const tokens = topicTokens(String(topic));
      if (tokens.some((token) => haystack.includes(token))) {
        matchedTopic = topic;
        break;
      }
    }
    if (matchedTopic && !seen.has(material.id)) {
      seen.add(material.id);
      selected.push({ material, topic: matchedTopic });
    }
  }
  if (selected.length < 3) {
    const grammar = db
      .prepare(
        "SELECT id,kind,section,title,payload FROM bank_materials WHERE kind='grammar' ORDER BY title, id",
      )
      .all();
    const fallbackTopic = topics[0] ?? "general";
    for (const material of grammar) {
      if (selected.length >= 3) break;
      if (seen.has(material.id)) continue;
      seen.add(material.id);
      selected.push({ material, topic: fallbackTopic });
    }
  }
  const insert = db.prepare(
    "INSERT OR IGNORE INTO additional_unlocks(id,user_id,cycle_id,material_id,topic,created_at) VALUES(?,?,?,?,?,?)",
  );
  for (const item of selected) {
    insert.run(
      newId(),
      userId,
      cycleId,
      item.material.id,
      String(item.topic ?? "general"),
      nowMs,
    );
  }
  return db
    .prepare(
      "SELECT COUNT(*) n FROM additional_unlocks WHERE user_id=? AND cycle_id=?",
    )
    .get(userId, cycleId).n;
}

function parseCsvLine(line) {
  const fields = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function installDiagnostic({ app, db, now, requireUser, requireRole }) {
  const guard = (handler) => (req, res, next) => {
    try {
      return handler(req, res, next);
    } catch (error) {
      if (res.headersSent) return next(error);
      const status = error.status || 500;
      res.status(status).json({
        error:
          status >= 500
            ? status === 503
              ? error.message
              : "Terjadi kesalahan server. Coba lagi."
            : error.message,
        ...(error.code && status < 500 ? { code: error.code } : {}),
      });
      return undefined;
    }
  };
  const admin = requireRole("admin");

  const resolveStudent = (body) => {
    for (const key of ["userId", "email", "studentId"]) {
      if (body[key] !== undefined) {
        if (typeof body[key] !== "string" || !body[key].trim())
          fail(400, `${key} tidak valid.`);
      }
    }
    let user = null;
    if (typeof body.userId === "string" && body.userId.trim()) {
      user = db
        .prepare("SELECT * FROM users WHERE id=?")
        .get(body.userId.trim());
    } else if (typeof body.email === "string" && body.email.trim()) {
      user = db
        .prepare("SELECT * FROM users WHERE email=?")
        .get(body.email.trim().toLowerCase());
    } else if (typeof body.studentId === "string" && body.studentId.trim()) {
      const ref = body.studentId.trim();
      user = ref.includes("@")
        ? db.prepare("SELECT * FROM users WHERE email=?").get(ref.toLowerCase())
        : db.prepare("SELECT * FROM users WHERE id=?").get(ref);
      if (!user && !ref.includes("@"))
        user = db
          .prepare("SELECT * FROM users WHERE email=?")
          .get(ref.toLowerCase());
    }
    if (!user) fail(400, "Murid tidak ditemukan.");
    if ((user.role ?? "murid") !== "murid") fail(400, "Akun bukan murid.");
    return user;
  };

  const validatePayload = (body) => {
    if (!isPlainObject(body)) fail(400, "Payload tidak valid.");
    if (body.eventId !== undefined) {
      if (
        typeof body.eventId !== "string" ||
        !body.eventId.trim() ||
        body.eventId.length > 200
      )
        fail(400, "eventId tidak valid.");
    }
    if (!["pre_test", "post_test"].includes(body.assessmentType))
      fail(400, "assessmentType tidak valid.");
    if (
      typeof body.attemptRef !== "string" ||
      !body.attemptRef.trim() ||
      body.attemptRef.trim().length > 100
    )
      fail(400, "attemptRef tidak valid.");
    const attemptRef = body.attemptRef.trim();

    let totalScore = null;
    if (body.totalScore !== undefined && body.totalScore !== null) {
      if (
        typeof body.totalScore !== "number" ||
        !Number.isFinite(body.totalScore)
      )
        fail(400, "totalScore tidak valid.");
      totalScore = body.totalScore;
    }

    let subtopics = {};
    if (body.subtopics !== undefined && body.subtopics !== null) {
      if (!isPlainObject(body.subtopics))
        fail(400, "subtopics harus berupa objek angka.");
      for (const value of Object.values(body.subtopics)) {
        if (typeof value !== "number" || !Number.isFinite(value))
          fail(400, "subtopics harus berupa objek angka.");
      }
      subtopics = body.subtopics;
    }

    let weakTopics;
    if (body.weakTopics !== undefined && body.weakTopics !== null) {
      if (
        !Array.isArray(body.weakTopics) ||
        !body.weakTopics.every((item) => typeof item === "string")
      )
        fail(400, "weakTopics harus berupa array string.");
      weakTopics = body.weakTopics;
    }

    if (body.cycleId !== undefined && body.cycleId !== null) {
      if (typeof body.cycleId !== "string" || !body.cycleId.trim())
        fail(400, "cycleId tidak valid.");
    }

    const user = resolveStudent(body);
    const enrollment = activeEnrollment(db, user.id);
    if (!enrollment) fail(400, "Murid belum terdaftar di cycle aktif.");
    if (
      body.cycleId !== undefined &&
      body.cycleId !== null &&
      body.cycleId !== enrollment.cycle_id
    )
      fail(400, "cycleId tidak sesuai dengan enrollment aktif.");

    return {
      eventId:
        typeof body.eventId === "string" ? body.eventId.trim() : undefined,
      user,
      cycleId: enrollment.cycle_id,
      assessmentType: body.assessmentType,
      attemptRef,
      totalScore,
      subtopics,
      weakTopics,
    };
  };

  const processSync = (body) => {
    if (!isPlainObject(body)) fail(400, "Payload tidak valid.");
    if (body.eventId !== undefined) {
      if (
        typeof body.eventId !== "string" ||
        !body.eventId.trim() ||
        body.eventId.length > 200
      )
        fail(400, "eventId tidak valid.");
      const seen = db
        .prepare("SELECT 1 FROM sync_events WHERE event_id=?")
        .get(body.eventId.trim());
      if (seen) return { status: 200, body: { ok: true, idempotent: true } };
    }
    const data = validatePayload(body);
    const nowMs = now();
    return transact(db, () => {
      if (data.eventId)
        db.prepare(
          "INSERT OR IGNORE INTO sync_events(event_id,created_at) VALUES(?,?)",
        ).run(data.eventId, nowMs);
      const existing = db
        .prepare(
          "SELECT * FROM diagnostic_results WHERE user_id=? AND assessment_type=? AND attempt_ref=?",
        )
        .get(data.user.id, data.assessmentType, data.attemptRef);
      if (existing)
        return {
          status: 200,
          body: { ok: true, idempotent: true, result: mapResult(existing) },
        };
      const weakTopics =
        data.weakTopics !== undefined
          ? data.weakTopics
          : data.assessmentType === "pre_test"
            ? deriveWeakTopics(data.subtopics)
            : [];
      const id = newId();
      db.prepare(
        "INSERT INTO diagnostic_results(id,user_id,cycle_id,assessment_type,attempt_ref,total_score,subtopics,weak_topics,raw,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
      ).run(
        id,
        data.user.id,
        data.cycleId,
        data.assessmentType,
        data.attemptRef,
        data.totalScore,
        JSON.stringify(data.subtopics),
        JSON.stringify(weakTopics),
        JSON.stringify(body),
        nowMs,
      );
      let additionalUnlocked;
      if (data.assessmentType === "pre_test") {
        additionalUnlocked = unlockAdditional(db, {
          userId: data.user.id,
          cycleId: data.cycleId,
          weakTopics,
          nowMs,
        });
      } else {
        additionalUnlocked = db
          .prepare(
            "SELECT COUNT(*) n FROM additional_unlocks WHERE user_id=? AND cycle_id=?",
          )
          .get(data.user.id, data.cycleId).n;
      }
      const result = mapResult(
        db.prepare("SELECT * FROM diagnostic_results WHERE id=?").get(id),
      );
      return {
        status: 201,
        body: { ok: true, result, additionalUnlocked },
      };
    });
  };

  app.post(
    "/api/blueprint/sync",
    guard((req, res) => {
      const secret = process.env.BLUEPRINT_SYNC_SECRET;
      if (!secret) fail(503, "Sync diagnostic belum dikonfigurasi.");
      if (req.get("x-blueprint-sync-secret") !== secret)
        fail(401, "Rahasia sync tidak valid.");
      const out = processSync(req.body);
      res.status(out.status).json(out.body);
    }),
  );

  app.post(
    "/api/blueprint/sync/csv",
    requireUser,
    admin,
    guard((req, res) => {
      const csv = req.body?.csv;
      if (typeof csv !== "string") fail(400, "csv wajib berupa string.");
      const lines = csv.split(/\r?\n/);
      let accepted = 0;
      const rejected = [];
      let sawContent = false;
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (!sawContent && /^email,/i.test(trimmed)) {
          sawContent = true;
          continue;
        }
        sawContent = true;
        const row = i + 1;
        try {
          const cols = parseCsvLine(line);
          const [email, assessmentType, attemptRef] = cols;
          let totalScore;
          if (cols[3] !== undefined && cols[3].trim() !== "") {
            totalScore = Number(cols[3]);
          }
          let subtopics;
          if (cols[4] !== undefined && cols[4].trim() !== "") {
            try {
              subtopics = JSON.parse(cols[4]);
            } catch {
              fail(400, "subtopicsJson tidak valid.");
            }
          }
          let weakTopics;
          if (cols[5] !== undefined && cols[5].trim() !== "") {
            try {
              weakTopics = JSON.parse(cols[5]);
            } catch {
              fail(400, "weakTopicsJson tidak valid.");
            }
          }
          processSync({
            email,
            assessmentType,
            attemptRef,
            totalScore,
            subtopics,
            weakTopics,
            source: "csv",
          });
          accepted += 1;
        } catch (error) {
          rejected.push({ row, error: error.message });
        }
      }
      res.json({ accepted, rejected });
    }),
  );

  app.get(
    "/api/blueprint/diagnostic",
    requireUser,
    guard((req, res) => {
      if ((req.user.role ?? "murid") !== "murid")
        fail(403, "Diagnostic hanya untuk murid.", "NOT_ENROLLED");
      const enrollment = activeEnrollment(db, req.user.id);
      if (!enrollment)
        fail(
          403,
          "Kamu belum terdaftar di cycle belajar. Hubungi admin.",
          "NOT_ENROLLED",
        );
      const preRow = db
        .prepare(
          "SELECT * FROM diagnostic_results WHERE user_id=? AND cycle_id=? AND assessment_type='pre_test' ORDER BY created_at DESC, rowid DESC LIMIT 1",
        )
        .get(req.user.id, enrollment.cycle_id);
      const postRow = db
        .prepare(
          "SELECT * FROM diagnostic_results WHERE user_id=? AND cycle_id=? AND assessment_type='post_test' ORDER BY created_at DESC, rowid DESC LIMIT 1",
        )
        .get(req.user.id, enrollment.cycle_id);
      const pre_test = mapResult(preRow);
      const post_test = mapResult(postRow);
      const additionalUnlocked = db
        .prepare(
          "SELECT m.id,m.title,m.kind,m.section FROM additional_unlocks u JOIN bank_materials m ON m.id=u.material_id WHERE u.user_id=? AND u.cycle_id=? ORDER BY u.created_at,u.id",
        )
        .all(req.user.id, enrollment.cycle_id);
      res.json({
        pre_test,
        post_test,
        pending: !pre_test,
        weakTopics: Array.isArray(pre_test?.weakTopics)
          ? pre_test.weakTopics
          : [],
        additionalUnlocked,
      });
    }),
  );

  for (const assessmentType of ["pre_test", "post_test"]) {
    const path = `/api/blueprint/${assessmentType.replace("_", "-")}/launch`;
    app.get(
      path,
      requireUser,
      guard((req, res) => {
        if ((req.user.role ?? "murid") !== "murid")
          fail(403, "Launch hanya untuk murid.", "NOT_ENROLLED");
        const enrollment = activeEnrollment(db, req.user.id);
        if (!enrollment)
          fail(
            403,
            "Kamu belum terdaftar di cycle belajar. Hubungi admin.",
            "NOT_ENROLLED",
          );
        res.json({
          assessmentType,
          url:
            process.env.MOCKUP_URL ||
            process.env.OSEE_URL ||
            "https://osee.co.id",
        });
      }),
    );
  }
}
