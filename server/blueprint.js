const DAY_MS = 86400000;
const WIB_OFFSET = 7 * 3600000;

export const wibDay = (ms) =>
  new Date(ms + WIB_OFFSET).toISOString().slice(0, 10);

export function dayNumber(day1Date, today) {
  return (
    Math.floor(
      (Date.parse(today + "T00:00:00.000Z") -
        Date.parse(day1Date + "T00:00:00.000Z")) /
        DAY_MS,
    ) + 1
  );
}

export function activeEnrollment(db, userId) {
  return db
    .prepare(
      "SELECT * FROM enrollments WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 1",
    )
    .get(userId);
}

export function getBlueprintConfig(db, cycleId) {
  const row = db
    .prepare("SELECT * FROM cycle_blueprint_config WHERE cycle_id=?")
    .get(cycleId);
  if (!row)
    return {
      cycleId,
      enabled: 0,
      dripPolicy: "completion",
      liveProvider: "jitsi",
    };
  return {
    cycleId,
    enabled: row.enabled ? 1 : 0,
    dripPolicy: row.drip_policy,
    liveProvider: row.live_provider,
  };
}

export function setBlueprintConfig(db, cycleId, patch, nowMs) {
  const cur = getBlueprintConfig(db, cycleId);
  const enabled =
    patch.enabled === undefined ? cur.enabled : patch.enabled ? 1 : 0;
  const dripPolicy = patch.dripPolicy ?? patch.drip_policy ?? cur.dripPolicy;
  const liveProvider =
    patch.liveProvider ?? patch.live_provider ?? cur.liveProvider;
  if (!["completion", "time"].includes(dripPolicy))
    throw Object.assign(new Error("drip_policy tidak valid."), { status: 400 });
  if (!["jitsi", "zoom"].includes(liveProvider))
    throw Object.assign(new Error("live_provider tidak valid."), {
      status: 400,
    });
  db.prepare(
    "INSERT INTO cycle_blueprint_config(cycle_id,enabled,drip_policy,live_provider,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(cycle_id) DO UPDATE SET enabled=excluded.enabled,drip_policy=excluded.drip_policy,live_provider=excluded.live_provider,updated_at=excluded.updated_at",
  ).run(cycleId, enabled, dripPolicy, liveProvider, nowMs);
  return getBlueprintConfig(db, cycleId);
}

/** Map WIKI day number (1..7) to Padepokan hari (0..7). Default: day 1 = Hari 0/1, day 2..7 = Hari 2..7. */
export function hariFromDayNumber(n) {
  if (n <= 0) return 0;
  if (n === 1) return 1;
  return Math.min(7, n);
}

/** Map Padepokan hari to WIKI day number for date comparison. */
export function dayNumberForHari(hari) {
  return hari <= 1 ? 1 : Math.min(7, hari);
}

export function currentHari(enrollment, today) {
  return hariFromDayNumber(dayNumber(enrollment.day1_date, today));
}

export const BLUEPRINT_NODE_KEYS = [
  "listening",
  "structure",
  "written",
  "additional",
  "roblox",
];

export function isDayComplete(db, userId, cycleId, day) {
  const row = db
    .prepare(
      "SELECT COUNT(*) n FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND day=? AND node IN ('listening','structure','written','additional')",
    )
    .get(userId, cycleId, day);
  return row.n >= 4;
}

export function isDayUnlocked(db, { userId, cycleId, enrollment, day, nowMs }) {
  if (day <= 1) return { unlocked: true, prerequisite: null };
  const cfg = getBlueprintConfig(db, cycleId);
  if (cfg.dripPolicy === "time") {
    const today = wibDay(nowMs);
    const target = new Date(
      Date.parse(enrollment.day1_date + "T00:00:00.000Z") + (day - 1) * DAY_MS,
    )
      .toISOString()
      .slice(0, 10);
    return {
      unlocked: today >= target,
      prerequisite: { type: "time", date: target },
    };
  }
  if (day === 2) {
    const pre = db
      .prepare(
        "SELECT 1 FROM diagnostic_results WHERE user_id=? AND cycle_id=? AND assessment_type='pre_test'",
      )
      .get(userId, cycleId);
    return {
      unlocked: Boolean(pre),
      prerequisite: { type: "completion", requires: "pre_test" },
    };
  }
  return {
    unlocked: isDayComplete(db, userId, cycleId, day - 1),
    prerequisite: { type: "completion", day: day - 1 },
  };
}

export function installBlueprint({ app, db, now, requireUser, requireRole }) {
  const fail = (status, message, code) => {
    throw Object.assign(new Error(message), { status, code });
  };
  const guard = (handler) => (req, res, next) => {
    try {
      return handler(req, res, next);
    } catch (error) {
      return next(error);
    }
  };
  const admin = requireRole("admin");
  const staff = requireRole("guru", "admin");

  app.get(
    "/api/admin/cycles/:cycleId/blueprint",
    requireUser,
    admin,
    guard((req, res) => {
      const cycle = db
        .prepare("SELECT id FROM cycles WHERE id=?")
        .get(req.params.cycleId);
      if (!cycle) fail(404, "Cycle tidak ditemukan.");
      res.json({ config: getBlueprintConfig(db, req.params.cycleId) });
    }),
  );

  app.patch(
    "/api/admin/cycles/:cycleId/blueprint",
    requireUser,
    admin,
    guard((req, res) => {
      const cycle = db
        .prepare("SELECT id FROM cycles WHERE id=?")
        .get(req.params.cycleId);
      if (!cycle) fail(404, "Cycle tidak ditemukan.");
      const config = setBlueprintConfig(
        db,
        req.params.cycleId,
        req.body ?? {},
        now(),
      );
      res.json({ config });
    }),
  );

  app.get(
    "/api/teacher/blueprint/:enrollmentId",
    requireUser,
    staff,
    guard((req, res) => {
      const e = db
        .prepare("SELECT * FROM enrollments WHERE id=? AND status='active'")
        .get(req.params.enrollmentId);
      if (!e) fail(404, "Enrollment tidak ditemukan.");
      if (
        (req.user.role ?? "murid") !== "admin" &&
        e.teacher_id !== req.user.id
      )
        fail(403, "Murid ini bukan binaanmu.");
      const student = db
        .prepare("SELECT id,name,email,avatar_id FROM users WHERE id=?")
        .get(e.user_id);
      const latest = (type) =>
        db
          .prepare(
            "SELECT * FROM diagnostic_results WHERE user_id=? AND cycle_id=? AND assessment_type=? ORDER BY created_at DESC LIMIT 1",
          )
          .get(e.user_id, e.cycle_id, type);
      const project = (r) =>
        r
          ? {
              attemptRef: r.attempt_ref,
              totalScore: r.total_score,
              subtopics: r.subtopics ? JSON.parse(r.subtopics) : null,
              weakTopics: r.weak_topics ? JSON.parse(r.weak_topics) : [],
              createdAt: r.created_at,
            }
          : null;
      const progressRows = db
        .prepare(
          "SELECT day,node,completed_at FROM blueprint_node_progress WHERE user_id=? AND cycle_id=?",
        )
        .all(e.user_id, e.cycle_id);
      const nodes = {};
      for (const r of progressRows) {
        nodes[r.day] = nodes[r.day] || {};
        nodes[r.day][r.node] = true;
      }
      const cert = db
        .prepare(
          "SELECT id,issued_at FROM certificates WHERE user_id=? AND cycle_id=?",
        )
        .get(e.user_id, e.cycle_id);
      const sessions = db
        .prepare(
          "SELECT s.id,s.kind,s.day,s.provider,a.joined_at FROM blueprint_sessions s LEFT JOIN blueprint_attendance a ON a.session_id=s.id AND a.user_id=? WHERE s.cycle_id=? ORDER BY s.day",
        )
        .all(e.user_id, e.cycle_id);
      res.json({
        student,
        cycleId: e.cycle_id,
        day1Date: e.day1_date,
        diagnostic: {
          preTest: project(latest("pre_test")),
          postTest: project(latest("post_test")),
        },
        nodes,
        robloxCompletedDays: progressRows
          .filter((r) => r.node === "roblox")
          .map((r) => r.day),
        certificate: cert ? { id: cert.id, issuedAt: cert.issued_at } : null,
        checkups: sessions.map((s) => ({
          id: s.id,
          kind: s.kind,
          day: s.day,
          provider: s.provider,
          attended: Boolean(s.joined_at),
          joinedAt: s.joined_at ?? null,
        })),
      });
    }),
  );

  app.get(
    "/api/blueprint",
    requireUser,
    guard((req, res) => {
      if ((req.user.role ?? "murid") !== "murid")
        fail(403, "Blueprint hanya untuk murid.", "NOT_ENROLLED");
      const enrollment = activeEnrollment(db, req.user.id);
      if (!enrollment)
        fail(
          403,
          "Kamu belum terdaftar di cycle belajar. Hubungi admin.",
          "NOT_ENROLLED",
        );
      const config = getBlueprintConfig(db, enrollment.cycle_id);
      const today = wibDay(now());
      const dn = dayNumber(enrollment.day1_date, today);
      res.json({
        enabled: Boolean(config.enabled),
        cycleId: enrollment.cycle_id,
        config,
        day1Date: enrollment.day1_date,
        today,
        dayNumber: dn,
        currentHari: hariFromDayNumber(dn),
      });
    }),
  );
}
