import {
  getBlueprintConfig,
  activeEnrollment,
  wibDay,
  currentHari,
  BLUEPRINT_NODE_KEYS,
  isDayUnlocked,
} from "./blueprint.js";
import { newId } from "./auth.js";

export const TEMPLATE_PARTS = ["video", "reading", "audio", "quiz"];

const DURATION_MIN = 45;
const SUBJECTS = ["listening", "structure", "written"];
const ROBLOX_INSTRUCTIONS =
  "Selesaikan tantangan di Roblox Map lalu masukkan Redeem Code di sini.";

const parsePayload = (text) => {
  try {
    const value = JSON.parse(text ?? "null");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
};

const truncate = (value, max = 200) =>
  typeof value === "string"
    ? value.length > max
      ? value.slice(0, max)
      : value
    : "";

const dayTitle = (hari) =>
  `Hari ${hari}: Listening, Structure, Written, Additional, Roblox`;

const dayMeta = (hari) => {
  if (hari === 0) return { role: "pre_test", title: "Pre-Test" };
  if (hari === 1)
    return { role: "live_briefing", title: "Live Briefing + Rapor Diagnostik" };
  if (hari >= 2 && hari <= 6)
    return { role: "intensive", title: dayTitle(hari) };
  return { role: "post_test", title: "Post-Test & Sertifikat" };
};

const dayStatus = (hari, cur) => {
  if (hari === 0) return cur <= 1 ? "current" : "past";
  if (hari === 1) return cur === 1 ? "current" : cur > 1 ? "past" : "upcoming";
  return hari < cur ? "past" : hari === cur ? "current" : "upcoming";
};

export function installBlueprintNodes({
  app,
  db,
  now,
  requireUser,
  requireRole,
}) {
  const fail = (status, message, code, extra = {}) => {
    throw Object.assign(new Error(message), { status, code, ...extra });
  };
  const replyError = (res, error) => {
    const status = error.status || 500;
    return res.status(status).json({
      error:
        status >= 500 ? "Terjadi kesalahan server. Coba lagi." : error.message,
      ...(error.code && status < 500 ? { code: error.code } : {}),
      ...(error.prerequisite ? { prerequisite: error.prerequisite } : {}),
    });
  };
  const guard = (handler) => (req, res, next) => {
    try {
      return handler(req, res, next);
    } catch (error) {
      return res.headersSent ? next(error) : replyError(res, error);
    }
  };
  const requireEnrollment = (req) => {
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
  const parseHari = (value) => {
    const day = Number(value);
    if (!Number.isInteger(day) || day < 2 || day > 6)
      fail(400, "Hari tidak valid.");
    return day;
  };
  const completedSet = (userId, cycleId, day) =>
    new Set(
      db
        .prepare(
          "SELECT node FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND day=?",
        )
        .all(userId, cycleId, day)
        .map((row) => row.node),
    );

  const buildVideo = (hari, idx) => {
    const rows = db
      .prepare(
        "SELECT * FROM bank_materials WHERE kind='video' ORDER BY id ASC",
      )
      .all();
    if (!rows.length)
      return { type: "video", title: "Video pembelajaran", url: null };
    const row = rows[(hari + idx) % rows.length];
    const payload = parsePayload(row.payload);
    let url =
      typeof payload.url === "string" && payload.url ? payload.url : null;
    if (!url && payload.youtube_id)
      url = `https://www.youtube.com/watch?v=${payload.youtube_id}`;
    if (!url && payload.vimeo_id) url = `https://vimeo.com/${payload.vimeo_id}`;
    return {
      type: "video",
      title: payload.title || row.title || "Video pembelajaran",
      url,
    };
  };

  const buildReading = (hari, idx, subject) => {
    const rows = db
      .prepare(
        "SELECT * FROM bank_materials WHERE kind IN ('lesson','grammar') ORDER BY id ASC",
      )
      .all();
    if (!rows.length)
      return { type: "reading", title: "Materi bacaan", body: "" };
    const preferred = rows.filter((row) => row.section === subject);
    const pool = preferred.length ? preferred : rows;
    const row = pool[(hari + idx) % pool.length];
    const payload = parsePayload(row.payload);
    return {
      type: "reading",
      title: row.title,
      body:
        payload.theory ||
        payload.description ||
        payload.rule ||
        payload.example ||
        "",
    };
  };

  const buildAudio = (hari) => {
    const rows = db
      .prepare(
        "SELECT * FROM question_bank WHERE subject='listening' ORDER BY id ASC",
      )
      .all();
    const candidates = rows
      .map((row) => ({ row, payload: parsePayload(row.payload) }))
      .filter((item) => item.payload.audioUrl);
    if (!candidates.length)
      return {
        type: "audio",
        title: "Audio drill",
        audioUrl: null,
        transcript: "",
        transcriptToggle: true,
      };
    const { payload } = candidates[hari % candidates.length];
    return {
      type: "audio",
      title: payload.title || "Audio drill",
      audioUrl: payload.audioUrl,
      transcript: payload.prompt ?? "",
      transcriptToggle: true,
    };
  };

  const buildQuiz = (subject) => {
    const row = db
      .prepare("SELECT COUNT(*) AS n FROM question_bank WHERE subject=?")
      .get(subject);
    return {
      type: "quiz",
      subject,
      questionCount: Math.min(10, Math.max(5, Number(row?.n) || 0)),
      href: "#/quiz-session",
    };
  };

  const buildAdditional = (userId, cycleId) => {
    const unlocked = db
      .prepare(
        "SELECT bm.id, bm.title, bm.kind, bm.section, bm.payload FROM additional_unlocks au JOIN bank_materials bm ON bm.id=au.material_id WHERE au.user_id=? AND au.cycle_id=? ORDER BY au.created_at ASC, bm.id ASC",
      )
      .all(userId, cycleId);
    const rows = unlocked.length
      ? unlocked
      : db
          .prepare(
            "SELECT id, title, kind, section, payload FROM bank_materials WHERE kind IN ('grammar','lesson') ORDER BY id ASC LIMIT 3",
          )
          .all();
    return {
      type: "additional",
      materials: rows.map((row) => {
        const payload = parsePayload(row.payload);
        return {
          id: row.id,
          title: row.title,
          kind: row.kind,
          section: row.section,
          summary: truncate(
            payload.description || payload.definition || payload.rule || "",
          ),
        };
      }),
    };
  };

  app.get(
    "/api/blueprint/days",
    requireUser,
    guard((req, res) => {
      const enrollment = requireEnrollment(req);
      const config = getBlueprintConfig(db, enrollment.cycle_id);
      const cur = currentHari(enrollment, wibDay(now()));
      const days = Array.from({ length: 8 }, (_, hari) => ({
        hari,
        key: `hari${hari}`,
        ...dayMeta(hari),
        status: dayStatus(hari, cur),
      }));
      res.json({ enabled: Boolean(config.enabled), currentHari: cur, days });
    }),
  );

  app.get(
    "/api/blueprint/template",
    requireUser,
    guard((_req, res) => {
      res.json({
        durationMin: DURATION_MIN,
        parts: TEMPLATE_PARTS,
        quizMin: 5,
        quizMax: 10,
        transcriptToggle: true,
      });
    }),
  );

  app.get(
    "/api/blueprint/days/:hari/nodes",
    requireUser,
    guard((req, res) => {
      const enrollment = requireEnrollment(req);
      const hari = parseHari(req.params.hari);
      const userId = req.user.id;
      const cycleId = enrollment.cycle_id;
      const config = getBlueprintConfig(db, cycleId);
      const unlock = isDayUnlocked(db, {
        userId,
        cycleId,
        enrollment,
        day: hari,
        nowMs: now(),
      });
      if (!unlock.unlocked)
        fail(403, "Hari ini belum terbuka.", "LOCKED", {
          prerequisite: unlock.prerequisite,
        });

      const completed = completedSet(userId, cycleId, hari);
      const makeNode = (key, title, parts) => {
        const done = completed.has(key);
        return {
          key,
          title,
          durationMin: DURATION_MIN,
          completed: done,
          status: done ? "completed" : "available",
          parts,
        };
      };
      const audio = buildAudio(hari);
      const nodes = SUBJECTS.map((subject, idx) =>
        makeNode(subject, subject[0].toUpperCase() + subject.slice(1), {
          video: buildVideo(hari, idx),
          reading: buildReading(hari, idx, subject),
          audio,
          quiz: buildQuiz(subject),
        }),
      );
      nodes.push(
        makeNode("additional", "Additional Materials", {
          type: "additional",
          materials: buildAdditional(userId, cycleId).materials,
        }),
      );
      nodes.push(
        makeNode("roblox", "Roblox Fun Activity", {
          type: "roblox",
          instructions: ROBLOX_INSTRUCTIONS,
        }),
      );

      res.json({
        hari,
        day: hari,
        dripPolicy: config.dripPolicy,
        durationMin: DURATION_MIN,
        nodes,
      });
    }),
  );

  app.post(
    "/api/blueprint/nodes/:day/:node/complete",
    requireUser,
    guard((req, res) => {
      const enrollment = requireEnrollment(req);
      const day = parseHari(req.params.day);
      const node = req.params.node;
      if (!BLUEPRINT_NODE_KEYS.includes(node)) fail(400, "Node tidak valid.");
      const unlock = isDayUnlocked(db, {
        userId: req.user.id,
        cycleId: enrollment.cycle_id,
        enrollment,
        day,
        nowMs: now(),
      });
      if (!unlock.unlocked)
        fail(403, "Hari ini belum terbuka.", "LOCKED", {
          prerequisite: unlock.prerequisite,
        });
      if (node === "roblox")
        fail(400, "Selesaikan lewat Redeem Code.", "USE_REDEEM");
      db.prepare(
        "INSERT INTO blueprint_node_progress(id,user_id,cycle_id,day,node,completed_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,cycle_id,day,node) DO NOTHING",
      ).run(newId(), req.user.id, enrollment.cycle_id, day, node, now());
      res.json({ ok: true, day, node, completed: true });
    }),
  );

  app.get(
    "/api/blueprint/progress",
    requireUser,
    guard((req, res) => {
      const enrollment = requireEnrollment(req);
      const rows = db
        .prepare(
          "SELECT day, node FROM blueprint_node_progress WHERE user_id=? AND cycle_id=?",
        )
        .all(req.user.id, enrollment.cycle_id);
      const days = {};
      for (let day = 2; day <= 6; day++)
        days[String(day)] = Object.fromEntries(
          BLUEPRINT_NODE_KEYS.map((key) => [key, false]),
        );
      for (const row of rows) {
        if (days[String(row.day)] && row.node in days[String(row.day)])
          days[String(row.day)][row.node] = true;
      }
      res.json({ days });
    }),
  );
}
