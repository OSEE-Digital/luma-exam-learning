import {
  getBlueprintConfig,
  activeEnrollment,
  wibDay,
  currentHari,
  BLUEPRINT_NODE_KEYS,
  isDayUnlocked,
  dayNumber,
} from "./blueprint.js";
import { newId } from "./auth.js";
import { personalizedForUser } from "./personalized.js";

export const TEMPLATE_PARTS = ["video", "reading", "audio", "quiz"];
export const CURRICULUM_NODES = [
  "listening",
  "structure",
  "written",
  "additional",
];
export const NODE_MINUTES = {
  listening: 45,
  structure: 45,
  written: 45,
  additional: 45,
  roblox: 30,
};
export const DAILY_TARGET_MINUTES = 180;
export const GAME_TARGET_MINUTES = 30;
const WIB_OFFSET = 7 * 3600000;
const CURRICULUM_LABELS = {
  listening: "Curriculum 1 · Listening",
  structure: "Curriculum 2 · Structure",
  written: "Curriculum 3 · Written",
  additional: "Curriculum 4 · Personalized Learning",
  roblox: "Game · Roblox Fun Activity",
};

const DURATION_MIN = 45;
const SUBJECTS = ["listening", "structure", "written"];
const ROBLOX_INSTRUCTIONS =
  "Selesaikan tantangan di Roblox Map lalu masukkan Redeem Code di sini.";

export function curriculumStatus(completed, key) {
  if (completed.has(key)) return "completed";
  if (key === "roblox") return "available";
  const index = CURRICULUM_NODES.indexOf(key);
  if (index > 0 && !completed.has(CURRICULUM_NODES[index - 1])) return "locked";
  return "in_progress";
}

function completedNodes(db, userId, cycleId, day) {
  return new Set(
    db
      .prepare(
        "SELECT node FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND day=?",
      )
      .all(userId, cycleId, day)
      .map((row) => row.node),
  );
}

export function completeNodeIfUnlocked(
  db,
  { userId, cycleId, day, node, nowMs },
) {
  if (!CURRICULUM_NODES.includes(node)) return false;
  const done = completedNodes(db, userId, cycleId, day);
  if (done.has(node)) return true;
  const index = CURRICULUM_NODES.indexOf(node);
  if (index > 0 && !done.has(CURRICULUM_NODES[index - 1])) return false;
  db.prepare(
    "INSERT INTO blueprint_node_progress(id,user_id,cycle_id,day,node,completed_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,cycle_id,day,node) DO NOTHING",
  ).run(newId(), userId, cycleId, day, node, nowMs);
  return true;
}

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

  const assignedMaterial = ({
    cycleId,
    userId,
    day,
    type,
    section,
    curriculum,
  }) =>
    db
      .prepare(
        `SELECT m.* FROM assignments a JOIN materials m ON m.id=a.ref_id
         WHERE a.cycle_id=? AND a.day=? AND a.kind='material' AND m.type=?
           AND (a.user_id IS NULL OR a.user_id=?)
           AND (?='' OR m.section=?)
           AND (a.curriculum IS NULL OR a.curriculum=?)
         ORDER BY a.position ASC, a.created_at ASC, a.id ASC LIMIT 1`,
      )
      .get(
        cycleId,
        day,
        type,
        userId,
        section ?? "",
        section ?? "",
        curriculum ?? 0,
      );

  const buildVideo = (hari, idx, { cycleId, userId, subject } = {}) => {
    if (cycleId) {
      const assigned = assignedMaterial({
        cycleId,
        userId,
        day: hari,
        type: "video",
        section: subject,
      });
      if (assigned)
        return {
          type: "video",
          title: assigned.title,
          url: assigned.url ?? null,
          mediaId: assigned.media_id ?? null,
        };
    }
    const rows = db
      .prepare(
        "SELECT * FROM bank_materials WHERE kind='video' ORDER BY id ASC",
      )
      .all()
      .map((row) => {
        const payload = parsePayload(row.payload);
        let url =
          typeof payload.url === "string" && payload.url ? payload.url : null;
        if (!url && payload.youtube_id && payload.youtube_id !== "Various")
          url = `https://www.youtube.com/watch?v=${payload.youtube_id}`;
        if (!url && payload.vimeo_id)
          url = `https://vimeo.com/${payload.vimeo_id}`;
        return {
          row,
          payload,
          url,
        };
      })
      .filter((item) => item.url);
    if (!rows.length)
      return { type: "video", title: "Video pembelajaran", url: null };
    const picked = rows[(hari + idx) % rows.length];
    return {
      type: "video",
      title:
        picked.payload.title || picked.row.title || "Video pembelajaran",
      url: picked.url,
    };
  };

  const buildReading = (hari, idx, subject, { cycleId, userId } = {}) => {
    if (cycleId) {
      const assigned = assignedMaterial({
        cycleId,
        userId,
        day: hari,
        type: "text",
        section: subject,
      });
      if (assigned && assigned.body)
        return {
          type: "reading",
          title: assigned.title,
          body: assigned.body,
          materialId: assigned.id,
        };
    }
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

  const buildAudio = (
    hari,
    { cycleId, userId, subject, curriculum } = {},
  ) => {
    if (cycleId) {
      const assigned = assignedMaterial({
        cycleId,
        userId,
        day: hari,
        type: "audio",
        section: subject ?? "",
        curriculum,
      });
      if (assigned)
        return {
          type: "audio",
          title: assigned.title,
          audioUrl: assigned.url ?? null,
          transcript: assigned.description ?? "",
          transcriptToggle: true,
          materialId: assigned.id,
        };
    }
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
    const available = Number(row?.n) || 0;
    return {
      type: "quiz",
      subject,
      questionCount: Math.min(10, Math.max(5, available)),
      canStart: available >= 10,
      href: `#/quiz-session/${subject}`,
    };
  };

  const buildAdditional = (hari, userId, cycleId) => {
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
    const assigned = cycleId
      ? db
          .prepare(
            "SELECT m.id, m.title, m.type AS kind, m.section, m.description, m.body FROM assignments a JOIN materials m ON m.id=a.ref_id WHERE a.cycle_id=? AND a.day=? AND a.kind='material' AND (a.user_id IS NULL OR a.user_id=?) AND a.curriculum=4 ORDER BY a.position, a.created_at, a.id",
          )
          .all(cycleId, hari, userId)
      : [];
    const seen = new Set();
    const materials = [
      ...assigned.map((row) => ({
        id: row.id,
        title: row.title,
        kind: row.kind,
        section: row.section,
        summary: truncate(row.description || row.body || ""),
      })),
      ...rows.map((row) => {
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
    ].filter((row) => {
      if (seen.has(row.id)) return false;
      seen.add(row.id);
      return true;
    });
    const personalized = personalizedForUser(db, userId, cycleId).map(
      (item) => ({
        id: item.id,
        position: item.position,
        questionId: item.questionId,
        subject: item.subject,
        prompt: item.question?.prompt ?? "",
        options: Array.isArray(item.question?.options)
          ? item.question.options
          : [],
        audioUrl: item.question?.audioUrl ?? null,
      }),
    );
    return {
      type: "additional",
      curriculum: 4,
      materials,
      personalized,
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
      const context = { cycleId, userId };
      const makeNode = (key, title, parts) => {
        const done = completed.has(key);
        const status = curriculumStatus(completed, key);
        const curriculumIndex = CURRICULUM_NODES.indexOf(key);
        const locked = status === "locked";
        return {
          key,
          title,
          displayTitle: CURRICULUM_LABELS[key] ?? title,
          curriculum: curriculumIndex >= 0 ? curriculumIndex + 1 : null,
          durationMin: NODE_MINUTES[key] ?? DURATION_MIN,
          optional: key === "roblox",
          completed: done,
          locked,
          status,
          ...(locked
            ? {
                prerequisite: {
                  type: "curriculum",
                  node: CURRICULUM_NODES[curriculumIndex - 1],
                },
              }
            : {}),
          parts: locked ? {} : parts,
        };
      };
      const nodes = SUBJECTS.map((subject, idx) =>
        makeNode(subject, subject[0].toUpperCase() + subject.slice(1), {
          video: buildVideo(hari, idx, {
            ...context,
            subject,
            curriculum: idx + 1,
          }),
          reading: buildReading(hari, idx, subject, {
            ...context,
            curriculum: idx + 1,
          }),
          audio: buildAudio(hari, {
            ...context,
            subject,
            curriculum: idx + 1,
          }),
          quiz: buildQuiz(subject),
        }),
      );
      const additional = buildAdditional(hari, userId, cycleId);
      nodes.push(
        makeNode("additional", "Additional Materials", {
          ...additional,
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
        targetMinutes: DAILY_TARGET_MINUTES,
        gameTargetMinutes: GAME_TARGET_MINUTES,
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
      if (CURRICULUM_NODES.includes(node)) {
        const done = completedSet(req.user.id, enrollment.cycle_id, day);
        const index = CURRICULUM_NODES.indexOf(node);
        if (index > 0 && !done.has(CURRICULUM_NODES[index - 1]))
          fail(
            403,
            "Selesaikan kurikulum sebelumnya terlebih dahulu.",
            "NODE_LOCKED",
            {
              prerequisite: {
                type: "curriculum",
                node: CURRICULUM_NODES[index - 1],
              },
            },
          );
      }
      db.prepare(
        "INSERT INTO blueprint_node_progress(id,user_id,cycle_id,day,node,completed_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,cycle_id,day,node) DO NOTHING",
      ).run(newId(), req.user.id, enrollment.cycle_id, day, node, now());
      res.json({ ok: true, day, node, completed: true });
    }),
  );

  app.post(
    "/api/study-time",
    requireUser,
    guard((req, res) => {
      const enrollment = requireEnrollment(req);
      const day = Number(req.body?.day);
      if (!Number.isInteger(day) || day < 2 || day > 6)
        fail(400, "Hari tidak valid.");
      const node = String(req.body?.node ?? "");
      if (!CURRICULUM_NODES.includes(node))
        fail(400, "Kurikulum tidak valid.");
      const seconds = Number(req.body?.seconds);
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > 60)
        fail(400, "Durasi aktivitas tidak valid.");
      const unlock = isDayUnlocked(db, {
        userId: req.user.id,
        cycleId: enrollment.cycle_id,
        enrollment,
        day,
        nowMs: now(),
      });
      if (!unlock.unlocked)
        fail(403, "Hari ini belum terbuka.", "LOCKED");
      const done = completedSet(req.user.id, enrollment.cycle_id, day);
      if (curriculumStatus(done, node) === "locked")
        fail(
          403,
          "Selesaikan kurikulum sebelumnya terlebih dahulu.",
          "NODE_LOCKED",
        );
      const timestamp = now();
      const recent = db
        .prepare(
          "SELECT COALESCE(SUM(seconds),0) AS s FROM study_time WHERE user_id=? AND created_at>?",
        )
        .get(req.user.id, timestamp - 60000).s;
      if (Number(recent) + seconds > 60)
        fail(429, "Terlalu cepat. Lanjutkan belajar beberapa saat lagi.", "RATE_LIMIT");
      db.prepare(
        "INSERT INTO study_time(id,user_id,cycle_id,day,node,seconds,created_at) VALUES(?,?,?,?,?,?,?)",
      ).run(
        newId(),
        req.user.id,
        enrollment.cycle_id,
        day,
        node,
        seconds,
        timestamp,
      );
      const today = wibDay(timestamp);
      const startMs = Date.parse(`${today}T00:00:00.000Z`) - WIB_OFFSET;
      const todaySeconds = db
        .prepare(
          "SELECT COALESCE(SUM(seconds),0) AS s FROM study_time WHERE user_id=? AND cycle_id=? AND created_at>=? AND created_at<?",
        )
        .get(
          req.user.id,
          enrollment.cycle_id,
          startMs,
          startMs + 86400000,
        ).s;
      res.status(201).json({
        ok: true,
        seconds,
        todaySeconds: Number(todaySeconds),
        trackedMinutes: Math.min(
          DAILY_TARGET_MINUTES,
          Math.floor(Number(todaySeconds) / 60),
        ),
      });
    }),
  );

  app.get(
    "/api/daily-progress",
    requireUser,
    guard((req, res) => {
      const enrollment = requireEnrollment(req);
      const timestamp = now();
      const today = wibDay(timestamp);
      const startMs = Date.parse(`${today}T00:00:00.000Z`) - WIB_OFFSET;
      const endMs = startMs + 86400000;
      const todayRows = db
        .prepare(
          "SELECT day, node FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND completed_at>=? AND completed_at<?",
        )
        .all(req.user.id, enrollment.cycle_id, startMs, endMs);
      const doneCurriculaToday = new Set(
        todayRows
          .filter((row) => CURRICULUM_NODES.includes(row.node))
          .map((row) => row.node),
      ).size;
      const gameDoneToday = todayRows.some((row) => row.node === "roblox");
      const completionMinutes = Math.min(
        DAILY_TARGET_MINUTES,
        doneCurriculaToday * DURATION_MIN,
      );
      const studySeconds = db
        .prepare(
          "SELECT COALESCE(SUM(seconds),0) AS s FROM study_time WHERE user_id=? AND cycle_id=? AND created_at>=? AND created_at<?",
        )
        .get(req.user.id, enrollment.cycle_id, startMs, endMs).s;
      const trackedMinutes = Math.min(
        DAILY_TARGET_MINUTES,
        Math.floor(Number(studySeconds) / 60),
      );
      const minutes = Math.max(completionMinutes, trackedMinutes);
      const requested = Number(req.query.hari);
      const todayHari = currentHari(enrollment, today);
      const hari =
        Number.isInteger(requested) && requested >= 2 && requested <= 6
          ? requested
          : todayHari >= 2 && todayHari <= 6
            ? todayHari
            : 2;
      const done = completedSet(req.user.id, enrollment.cycle_id, hari);
      const curricula = CURRICULUM_NODES.map((key, index) => {
        const status = curriculumStatus(done, key);
        return {
          key,
          curriculum: index + 1,
          label: CURRICULUM_LABELS[key],
          minutes: NODE_MINUTES[key],
          completed: status === "completed",
          status,
        };
      });
      const gameStatus = gameDoneToday ? "completed" : "available";
      res.json({
        date: today,
        timezone: "Asia/Jakarta",
        targetMinutes: DAILY_TARGET_MINUTES,
        minutes,
        completionMinutes,
        trackedMinutes,
        studySeconds,
        curriculumMinutes: DURATION_MIN,
        completedCurricula: Math.min(
          CURRICULUM_NODES.length,
          doneCurriculaToday,
        ),
        totalCurricula: CURRICULUM_NODES.length,
        gameTargetMinutes: GAME_TARGET_MINUTES,
        gameMinutes: gameDoneToday ? GAME_TARGET_MINUTES : 0,
        gameOptional: true,
        gameCompleted: gameDoneToday,
        gameStatus,
        day: hari,
        curricula,
        complete: minutes >= DAILY_TARGET_MINUTES,
      });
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
