import { cleanCredentials, hashPassword, newId, safeUser } from "./auth.js";
import { rotationWeek } from "./bank.js";
import { transact } from "./db.js";
import { AVATAR_IDS } from "./profiles.js";

const DAY = 86400000;
const WIB_OFFSET = 7 * 3600000;
const ROLES = ["murid", "guru", "admin"];

export const wibDay = (ms) =>
  new Date(ms + WIB_OFFSET).toISOString().slice(0, 10);

const validDay = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const time = Date.parse(value + "T00:00:00.000Z");
  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
  );
};
const parseDay = (value, message = "Tanggal tidak valid.") => {
  if (!validDay(value))
    throw Object.assign(new Error(message), { status: 400 });
  return value;
};
const addDays = (day, n) =>
  new Date(Date.parse(day + "T00:00:00.000Z") + n * DAY)
    .toISOString()
    .slice(0, 10);
const weekdayOf = (day) =>
  new Date(Date.parse(day + "T00:00:00.000Z")).getUTCDay();
const isMonday = (day) => weekdayOf(day) === 1;

/** Day 1 for a registration/confirmation day: Sun or earlier -> next Monday; after Sun -> following week. */
export function upcomingMonday(fromDay) {
  parseDay(fromDay);
  const w = weekdayOf(fromDay);
  return addDays(fromDay, w === 0 ? 1 : 8 - w);
}

/** 1-based cycle day number for `today` relative to `day1` (can be <=0 before start or >7 after). */
export function dayNumber(day1, today) {
  parseDay(day1);
  parseDay(today);
  return (
    Math.floor(
      (Date.parse(today + "T00:00:00.000Z") -
        Date.parse(day1 + "T00:00:00.000Z")) /
        DAY,
    ) + 1
  );
}

const SUBJECTS = [
  "Listening Comprehension",
  "Structure",
  "Written Expression",
  "Reading Comprehension",
];

const DAY_PLAN = [
  {
    day: 1,
    type: "mockup_vc",
    title: "Mockup TOEFL ITP + Video Conference",
    hasMockup: true,
    hasClass: true,
  },
  {
    day: 2,
    type: "self_learning",
    title: "Self-Learning · 4 Mapel",
    subjects: SUBJECTS,
  },
  {
    day: 3,
    type: "vc_self_learning",
    title: "Video Conference + Self-Learning",
    hasClass: true,
    subjects: SUBJECTS,
  },
  {
    day: 4,
    type: "self_learning",
    title: "Self-Learning · 4 Mapel",
    subjects: SUBJECTS,
  },
  {
    day: 5,
    type: "vc_self_learning",
    title: "Video Conference + Self-Learning",
    hasClass: true,
    subjects: SUBJECTS,
  },
  { day: 6, type: "post_test", title: "Post-Test" },
  {
    day: 7,
    type: "official_test",
    title: "Tes TOEFL ITP Resmi (osee.co.id)",
    hasOfficial: true,
  },
];

const dayStatus = (day, currentDay) => {
  if (currentDay > 7) return "past";
  if (day < currentDay) return "past";
  if (day === currentDay) return "current";
  return "upcoming";
};

export function installCohort({ app, db, now, requireUser, requireRole }) {
  const fail = (status, message, code) => {
    throw Object.assign(new Error(message), { status, code });
  };
  const admin = requireRole("admin");
  const getUser = (id) => db.prepare("SELECT * FROM users WHERE id=?").get(id);

  const activeEnrollment = (userId) =>
    db
      .prepare(
        "SELECT * FROM enrollments WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);

  const findCycle = (day1) =>
    db.prepare("SELECT * FROM cycles WHERE day1_date=?").get(day1);

  const ensureCycle = (day1, label) => {
    const existing = findCycle(day1);
    if (existing) return existing;
    const id = newId();
    db.prepare(
      "INSERT INTO cycles(id,day1_date,label,status,created_at) VALUES(?,?,?,'active',?)",
    ).run(id, day1, label ?? `Cycle ${day1}`, now());
    return db.prepare("SELECT * FROM cycles WHERE id=?").get(id);
  };

  const projectEnrollment = (row) => {
    const user = getUser(row.user_id);
    return {
      id: row.id,
      userId: row.user_id,
      name: user?.name ?? null,
      email: user?.email ?? null,
      cycleId: row.cycle_id,
      teacherId: row.teacher_id,
      day1Date: row.day1_date,
      status: row.status,
    };
  };

  app.get("/api/roadmap", requireUser, (req, res) => {
    if ((req.user.role ?? "murid") !== "murid")
      fail(403, "Roadmap hanya untuk murid.");
    const enrollment = activeEnrollment(req.user.id);
    if (!enrollment)
      return res.status(403).json({
        error: "Kamu belum terdaftar di cycle belajar. Hubungi admin.",
        code: "NOT_ENROLLED",
      });
    const today = wibDay(now());
    const currentDay = dayNumber(enrollment.day1_date, today);
    const day1Ms = Date.parse(enrollment.day1_date + "T00:00:00.000Z");
    const assignments = db
      .prepare(
        "SELECT * FROM assignments WHERE cycle_id=? AND (user_id IS NULL OR user_id=?) ORDER BY day, curriculum, position, created_at",
      )
      .all(enrollment.cycle_id, req.user.id);
    const doneMaterials = new Set(
      db
        .prepare("SELECT material_id FROM material_progress WHERE user_id=?")
        .all(req.user.id)
        .map((r) => r.material_id),
    );
    const sessions = db
      .prepare("SELECT * FROM class_sessions WHERE cycle_id=?")
      .all(enrollment.cycle_id);
    const grants = db
      .prepare("SELECT * FROM voucher_grants WHERE enrollment_id=?")
      .all(enrollment.id);
    const attempts = db
      .prepare(
        "SELECT * FROM quiz_attempts WHERE user_id=? AND status='completed'",
      )
      .all(req.user.id);
    const nowMs = now();
    const bankCounts = {
      listening: 0,
      structure: 0,
      written: 0,
      reading: 0,
    };
    for (const row of db
      .prepare("SELECT subject, COUNT(*) n FROM question_bank GROUP BY subject")
      .all()) {
      if (row.subject in bankCounts) bankCounts[row.subject] = row.n;
    }
    const voucherFor = (type) => {
      const g = grants.find((x) => x.type === type);
      if (!g) return null;
      const v = db
        .prepare("SELECT * FROM vouchers WHERE id=?")
        .get(g.voucher_id);
      if (!v) return null;
      const expires =
        v.expires_at != null
          ? v.expires_at
          : type === "official"
            ? day1Ms + 30 * DAY
            : null;
      const used = g.used_at != null || v.status === "used";
      const expired = !used && expires != null && nowMs > expires;
      return {
        id: v.id,
        code: v.code,
        type,
        status: used ? "used" : expired ? "expired" : "active",
        expiresAt:
          expires != null ? new Date(expires).toISOString().slice(0, 10) : null,
      };
    };
    const days = DAY_PLAN.map((d) => {
      const dayAssignments = assignments.filter((a) => a.day === d.day);
      const materials = dayAssignments
        .filter((a) => a.kind === "material")
        .map((a) => {
          const m = db
            .prepare("SELECT * FROM materials WHERE id=?")
            .get(a.ref_id);
          if (!m) return null;
          return {
            id: m.id,
            title: m.title,
            type: m.type,
            section: m.section,
            url: m.url,
            curriculum: a.curriculum ?? null,
            completed: doneMaterials.has(m.id),
          };
        })
        .filter(Boolean);
      const quizzes = dayAssignments
        .filter((a) => a.kind === "quiz")
        .map((a) => {
          const q = db
            .prepare("SELECT * FROM quizzes WHERE id=?")
            .get(a.ref_id);
          if (!q) return null;
          const best = attempts
            .filter((at) => at.quiz_id === q.id)
            .map((at) => JSON.parse(at.state).result)
            .filter(Boolean)
            .reduce((m, r) => Math.max(m, r.score ?? 0), 0);
          return {
            id: q.id,
            title: q.title,
            section: q.section,
            timeLimit: q.time_limit ?? null,
            curriculum: a.curriculum ?? null,
            bestScore: best,
          };
        })
        .filter(Boolean);
      const session = sessions.find((s) => s.day === d.day) ?? null;
      const voucher =
        d.day === 1
          ? voucherFor("mockup")
          : d.day === 7
            ? voucherFor("official")
            : null;
      return {
        ...d,
        status: dayStatus(d.day, currentDay),
        materials,
        quizzes,
        classSession: session
          ? {
              id: session.id,
              roomUrl: session.room_url,
              started: Boolean(session.started_at),
            }
          : null,
        voucher,
        ...(d.subjects
          ? {
              bank: { rotationWeek: rotationWeek(now()), subjects: bankCounts },
            }
          : {}),
      };
    });
    res.json({
      enrolled: true,
      cycle: { id: enrollment.cycle_id, day1Date: enrollment.day1_date },
      teacherId: enrollment.teacher_id,
      today,
      timezone: "Asia/Jakarta",
      currentDay: Math.min(Math.max(currentDay, 1), 7),
      days,
    });
  });

  app.get("/api/admin/users", requireUser, admin, (req, res) => {
    const rows = req.query.role
      ? db
          .prepare("SELECT * FROM users WHERE role=? ORDER BY created_at")
          .all(req.query.role)
      : db.prepare("SELECT * FROM users ORDER BY created_at").all();
    res.json({ users: rows.map(safeUser) });
  });

  app.post("/api/admin/users", requireUser, admin, async (req, res) => {
    const role = req.body?.role;
    if (!ROLES.includes(role)) fail(400, "Peran tidak valid.");
    const avatarId = req.body?.avatarId;
    if (
      avatarId !== undefined &&
      avatarId !== null &&
      !AVATAR_IDS.includes(avatarId)
    )
      fail(400, "Avatar tidak valid.");
    const data = cleanCredentials(req.body, true);
    if (db.prepare("SELECT id FROM users WHERE email=?").get(data.email))
      return res.status(409).json({ error: "Email sudah terdaftar." });
    const id = newId();
    const passwordHash = await hashPassword(data.password);
    try {
      db.prepare(
        "INSERT INTO users(id,name,email,password_hash,created_at,daily_goal,role,avatar_id) VALUES(?,?,?,?,?,?,?,?)",
      ).run(
        id,
        data.name,
        data.email,
        passwordHash,
        now(),
        data.dailyGoal,
        role,
        avatarId ?? null,
      );
    } catch (error) {
      if (error.code?.includes("CONSTRAINT") || /UNIQUE/.test(error.message))
        return res.status(409).json({ error: "Email sudah terdaftar." });
      throw error;
    }
    res.status(201).json({ user: safeUser(getUser(id)) });
  });

  app.patch("/api/admin/users/:id", requireUser, admin, (req, res) => {
    const role = req.body?.role;
    if (!ROLES.includes(role)) fail(400, "Peran tidak valid.");
    const target = getUser(req.params.id);
    if (!target) fail(404, "Pengguna tidak ditemukan.");
    if (target.id === req.user.id && role !== target.role)
      return res
        .status(400)
        .json({ error: "Tidak dapat mengubah peran akun sendiri." });
    if (target.role === "admin" && role !== "admin") {
      const { count } = db
        .prepare("SELECT COUNT(*) AS count FROM users WHERE role='admin'")
        .get();
      if (count <= 1)
        return res.status(409).json({ error: "Minimal harus ada satu admin." });
    }
    db.prepare("UPDATE users SET role=? WHERE id=?").run(role, target.id);
    res.json({ user: safeUser(getUser(target.id)) });
  });

  app.get("/api/admin/cycles", requireUser, admin, (req, res) => {
    const today = wibDay(now());
    const cycles = db
      .prepare(
        "SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.cycle_id=c.id AND e.status='active') AS students FROM cycles c ORDER BY c.day1_date DESC",
      )
      .all()
      .map((cycle) => {
        const periodEnd =
          cycle.end_date ||
          (cycle.day1_date
            ? new Date(
                Date.parse(`${cycle.day1_date}T00:00:00.000Z`) + 6 * DAY,
              )
                .toISOString()
                .slice(0, 10)
            : null);
        const effectiveStatus =
          cycle.status === "closed"
            ? "closed"
            : cycle.day1_date && today < cycle.day1_date
              ? "upcoming"
              : periodEnd && today > periodEnd
                ? "expired"
                : "active";
        return {
          ...cycle,
          name: cycle.label ?? `Cycle ${cycle.day1_date}`,
          endDate: cycle.end_date ?? null,
          periodEndDate: periodEnd,
          effectiveStatus,
        };
      });
    res.json({ cycles });
  });

  app.post("/api/admin/cycles", requireUser, admin, (req, res) => {
    const { day1Date, label, name, endDate } = req.body ?? {};
    const day1 = day1Date ? parseDay(day1Date) : upcomingMonday(wibDay(now()));
    if (!isMonday(day1))
      fail(400, "Day 1 harus hari Senin (WIB).", "NOT_MONDAY");
    if (typeof label !== "undefined" && typeof label !== "string")
      fail(400, "Label tidak valid.");
    if (typeof name !== "undefined" && typeof name !== "string")
      fail(400, "Nama tidak valid.");
    if (typeof endDate !== "undefined" && endDate !== null && endDate !== "")
      parseDay(endDate, "Tanggal selesai tidak valid.");
    const cycle = transact(db, () => {
      const existing = ensureCycle(day1, name?.trim() || label);
      if (name?.trim() || endDate) {
        db.prepare(
          "UPDATE cycles SET label=?, end_date=COALESCE(?, end_date) WHERE id=?",
        ).run(
          name?.trim() || existing.label,
          endDate || null,
          existing.id,
        );
      }
      return db.prepare("SELECT * FROM cycles WHERE id=?").get(existing.id);
    });
    res.status(201).json({ cycle });
  });

  app.get("/api/admin/enrollments", requireUser, admin, (req, res) => {
    const rows = db
      .prepare(
        "SELECT * FROM enrollments WHERE status='active' ORDER BY created_at DESC",
      )
      .all();
    res.json({ enrollments: rows.map(projectEnrollment) });
  });

  app.post("/api/admin/enrollments", requireUser, admin, (req, res) => {
    const { userId, teacherId, cycleId, day1Date } = req.body ?? {};
    if (typeof userId !== "string" || !userId) fail(400, "userId wajib diisi.");
    const user = getUser(userId);
    if (!user) fail(404, "Murid tidak ditemukan.");
    if ((user.role ?? "murid") !== "murid")
      fail(400, "Hanya akun murid yang dapat didaftarkan ke cycle.");
    if (typeof teacherId !== "undefined" && teacherId !== null) {
      const teacher = getUser(teacherId);
      if (!teacher || (teacher.role ?? "murid") !== "guru")
        fail(400, "Guru tidak ditemukan.");
    }
    if (activeEnrollment(userId))
      fail(409, "Murid sudah terdaftar di cycle aktif.", "ALREADY_ENROLLED");

    const enrollment = transact(db, () => {
      let cycle;
      if (cycleId) {
        cycle = db.prepare("SELECT * FROM cycles WHERE id=?").get(cycleId);
        if (!cycle) fail(404, "Cycle tidak ditemukan.");
      } else {
        const day1 = day1Date
          ? parseDay(day1Date)
          : upcomingMonday(wibDay(now()));
        if (!isMonday(day1))
          fail(400, "Day 1 harus hari Senin (WIB).", "NOT_MONDAY");
        cycle = ensureCycle(day1);
      }
      const id = newId();
      db.prepare(
        "INSERT INTO enrollments(id,user_id,cycle_id,teacher_id,day1_date,status,created_at) VALUES(?,?,?,?,?, 'active', ?)",
      ).run(id, userId, cycle.id, teacherId ?? null, cycle.day1_date, now());
      return db.prepare("SELECT * FROM enrollments WHERE id=?").get(id);
    });
    res.status(201).json({ enrollment: projectEnrollment(enrollment) });
  });
}
