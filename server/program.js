import { newId, tokenDigest } from "./auth.js";
import { transact } from "./db.js";
import { gradeAnswer, publicQuestion, answerLabel } from "./grading.js";

const DAY = 86400000;
const WIB = 7 * 3600000;
const wibDay = (ms) => new Date(ms + WIB).toISOString().slice(0, 10);
export const SECTIONS = ["listening", "structure", "written", "reading"];
const SECTION_LABEL = {
  listening: "Listening Comprehension",
  structure: "Structure",
  written: "Written Expression",
  reading: "Reading Comprehension",
};
const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};
const dayNumber = (day1, today) =>
  Math.floor(
    (Date.parse(today + "T00:00:00.000Z") -
      Date.parse(day1 + "T00:00:00.000Z")) /
      DAY,
  ) + 1;

function projectVoucher(voucher, grant, nowMs) {
  const used = grant.used_at != null || voucher.status === "used";
  const expired =
    !used && voucher.expires_at != null && nowMs > voucher.expires_at;
  const status = used ? "used" : expired ? "expired" : "active";
  return {
    id: voucher.id,
    type: voucher.type,
    code: voucher.code,
    status,
    expiresAt:
      voucher.expires_at != null
        ? new Date(voucher.expires_at).toISOString().slice(0, 10)
        : null,
    claimedAt:
      grant && grant.created_at != null
        ? new Date(grant.created_at).toISOString()
        : null,
  };
}

export function installProgram({ app, db, now, requireUser, requireRole }) {
  const staff = requireRole("guru", "admin");
  const admin = requireRole("admin");
  const getUser = (id) => db.prepare("SELECT * FROM users WHERE id=?").get(id);
  const activeEnrollment = (userId) =>
    db
      .prepare(
        "SELECT * FROM enrollments WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
  const isStudent = (req) => (req.user.role ?? "murid") === "murid";

  // ---------- config ----------
  app.get("/api/config", (_req, res) =>
    res.json({
      oseeUrl: process.env.OSEE_URL || "https://osee.co.id",
      oseeGuide:
        process.env.OSEE_GUIDE ||
        "Masuk ke osee.co.id, pilih ujian, lalu masukkan kode voucher saat diminta.",
      vcDomain: process.env.VC_DOMAIN || "meet.jit.si",
    }),
  );

  // ---------- materials ----------
  const projectMaterial = (m, done) => ({
    id: m.id,
    type: m.type,
    title: m.title,
    section: m.section,
    sectionLabel: SECTION_LABEL[m.section],
    body: m.body ?? null,
    url: m.url ?? null,
    completed: Boolean(done),
  });
  app.get("/api/materials", requireUser, staff, (_req, res) =>
    res.json({
      materials: db
        .prepare("SELECT * FROM materials ORDER BY created_at DESC")
        .all()
        .map((m) => projectMaterial(m)),
    }),
  );
  app.get("/api/materials/:id", requireUser, (req, res) => {
    const m = db
      .prepare("SELECT * FROM materials WHERE id=?")
      .get(req.params.id);
    if (!m) fail(404, "Materi tidak ditemukan.");
    const done = db
      .prepare(
        "SELECT 1 FROM material_progress WHERE user_id=? AND material_id=?",
      )
      .get(req.user.id, m.id);
    res.json({ material: projectMaterial(m, done) });
  });
  const validateMaterial = (body) => {
    const { type, title, section, body: text, url } = body ?? {};
    if (!["text", "video", "audio"].includes(type))
      fail(400, "Tipe materi tidak valid.");
    if (
      typeof title !== "string" ||
      title.trim().length < 2 ||
      title.length > 120
    )
      fail(400, "Judul materi harus 2–120 karakter.");
    if (!SECTIONS.includes(section)) fail(400, "Mapel tidak valid.");
    if (type === "text" && (typeof text !== "string" || !text.trim()))
      fail(400, "Materi teks butuh isi.");
    if (
      type !== "text" &&
      (typeof url !== "string" || !/^https?:\/\//.test(url))
    )
      fail(400, "Materi video/audio butuh URL http(s) yang valid.");
    return {
      type,
      title: title.trim(),
      section,
      body: type === "text" ? text : null,
      url: type === "text" ? null : url,
    };
  };
  app.post("/api/materials", requireUser, staff, (req, res) => {
    const data = validateMaterial(req.body);
    const id = newId();
    db.prepare(
      "INSERT INTO materials(id,type,title,section,body,url,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)",
    ).run(
      id,
      data.type,
      data.title,
      data.section,
      data.body,
      data.url,
      req.user.id,
      now(),
    );
    res.status(201).json({
      material: projectMaterial(
        db.prepare("SELECT * FROM materials WHERE id=?").get(id),
      ),
    });
  });
  app.delete("/api/materials/:id", requireUser, staff, (req, res) => {
    const r = db.prepare("DELETE FROM materials WHERE id=?").run(req.params.id);
    if (!r.changes) fail(404, "Materi tidak ditemukan.");
    res.json({ ok: true });
  });
  app.post("/api/materials/:id/complete", requireUser, (req, res) => {
    if (!isStudent(req)) fail(403, "Hanya murid yang menandai materi.");
    const m = db
      .prepare("SELECT * FROM materials WHERE id=?")
      .get(req.params.id);
    if (!m) fail(404, "Materi tidak ditemukan.");
    db.prepare(
      "INSERT INTO material_progress(user_id,material_id,completed_at) VALUES(?,?,?) ON CONFLICT(user_id,material_id) DO NOTHING",
    ).run(req.user.id, m.id, now());
    res.json({ ok: true, completed: true });
  });

  // ---------- quizzes ----------
  const publicQuiz = (q) => ({
    id: q.id,
    title: q.title,
    section: q.section,
    sectionLabel: SECTION_LABEL[q.section],
    timeLimit: q.time_limit ?? null,
    questionCount: JSON.parse(q.questions).length,
  });
  const normalizeQuestions = (input) => {
    if (!Array.isArray(input) || input.length < 1 || input.length > 200)
      fail(400, "Soal harus berupa daftar 1–200 butir.");
    return input.map((raw, i) => {
      const prompt = raw?.prompt;
      const options = raw?.options;
      const accepted = raw?.accepted;
      if (typeof prompt !== "string" || !prompt.trim())
        fail(400, `Soal ${i + 1} tanpa pertanyaan.`);
      if (!Array.isArray(options) || options.length < 2 || options.length > 6)
        fail(400, `Soal ${i + 1} butuh 2–6 pilihan.`);
      if (!options.every((o) => typeof o === "string" && o.length <= 300))
        fail(400, `Pilihan soal ${i + 1} tidak valid.`);
      if (!Array.isArray(accepted) || accepted.length !== 1)
        fail(400, `Soal ${i + 1} butuh tepat satu kunci.`);
      if (!options.includes(accepted[0]))
        fail(400, `Kunci soal ${i + 1} harus salah satu pilihan.`);
      return {
        id: raw.id ?? `q${i + 1}`,
        kind: "choice",
        prompt: prompt.trim(),
        options,
        accepted: [accepted[0]],
        explanation:
          typeof raw.explanation === "string" ? raw.explanation : undefined,
      };
    });
  };
  app.get("/api/quizzes", requireUser, staff, (_req, res) =>
    res.json({
      quizzes: db
        .prepare("SELECT * FROM quizzes ORDER BY created_at DESC")
        .all()
        .map(publicQuiz),
    }),
  );
  app.get("/api/quizzes/:id", requireUser, staff, (req, res) => {
    const q = db.prepare("SELECT * FROM quizzes WHERE id=?").get(req.params.id);
    if (!q) fail(404, "Quiz tidak ditemukan.");
    res.json({
      quiz: { ...publicQuiz(q), questions: JSON.parse(q.questions) },
    });
  });
  app.post("/api/quizzes", requireUser, staff, (req, res) => {
    const { title, section, timeLimit } = req.body ?? {};
    if (
      typeof title !== "string" ||
      title.trim().length < 2 ||
      title.length > 120
    )
      fail(400, "Judul quiz harus 2–120 karakter.");
    if (!SECTIONS.includes(section)) fail(400, "Mapel tidak valid.");
    let limit = null;
    if (timeLimit != null) {
      if (
        !Number.isSafeInteger(timeLimit) ||
        timeLimit < 30 ||
        timeLimit > 3600
      )
        fail(400, "Batas waktu 30–3600 detik.");
      limit = timeLimit;
    }
    const questions = normalizeQuestions(req.body?.questions);
    const id = newId();
    db.prepare(
      "INSERT INTO quizzes(id,title,section,time_limit,questions,created_by,created_at) VALUES(?,?,?,?,?,?,?)",
    ).run(
      id,
      title.trim(),
      section,
      limit,
      JSON.stringify(questions),
      req.user.id,
      now(),
    );
    res.status(201).json({
      quiz: publicQuiz(db.prepare("SELECT * FROM quizzes WHERE id=?").get(id)),
    });
  });
  app.delete("/api/quizzes/:id", requireUser, staff, (req, res) => {
    const r = db.prepare("DELETE FROM quizzes WHERE id=?").run(req.params.id);
    if (!r.changes) fail(404, "Quiz tidak ditemukan.");
    res.json({ ok: true });
  });

  const getQuizAttempt = (uid, id) =>
    db
      .prepare("SELECT * FROM quiz_attempts WHERE id=? AND user_id=?")
      .get(id, uid) || fail(404, "Sesi quiz tidak ditemukan.");
  const projectQuizAttempt = (a) => {
    const s = JSON.parse(a.state),
      quiz = s.quizSnapshot;
    return {
      id: a.id,
      quizId: quiz.id,
      title: quiz.title,
      section: quiz.section,
      completed: a.status === "completed",
      step: s.cursor,
      solved: s.solved.length,
      total: quiz.questions.length,
      mistakes: s.mistakes,
      deadline: s.deadline ?? null,
      result: s.result,
      question:
        a.status === "active"
          ? publicQuestion(quiz.questions[s.queue[s.cursor]])
          : null,
    };
  };
  const finalizeQuiz = (s, quiz) => {
    s.result = {
      score: s.solved.length,
      total: quiz.questions.length,
      accuracy: Math.round((s.solved.length / quiz.questions.length) * 100),
      mistakes: s.mistakes,
      section: quiz.section,
      title: quiz.title,
      review: quiz.questions.map((q, i) => {
        const rec = s.answers.find((x) => x.index === i);
        return {
          id: q.id,
          correct: rec?.correct === true,
          correctAnswer: answerLabel(q),
          explanation: q.explanation ?? null,
        };
      }),
    };
  };
  app.post("/api/quizzes/:id/start", requireUser, (req, res) => {
    if (!isStudent(req)) fail(403, "Hanya murid yang mengerjakan quiz.");
    const quiz = db
      .prepare("SELECT * FROM quizzes WHERE id=?")
      .get(req.params.id);
    if (!quiz) fail(404, "Quiz tidak ditemukan.");
    const data = transact(db, () => {
      let a = db
        .prepare(
          "SELECT * FROM quiz_attempts WHERE user_id=? AND quiz_id=? AND status='active' ORDER BY created_at DESC LIMIT 1",
        )
        .get(req.user.id, quiz.id);
      if (!a) {
        const id = newId(),
          questions = JSON.parse(quiz.questions),
          timeLimit = quiz.time_limit;
        db.prepare(
          "INSERT INTO quiz_attempts(id,user_id,quiz_id,status,state,created_at) VALUES(?,?,?, 'active', ?, ?)",
        ).run(
          id,
          req.user.id,
          quiz.id,
          JSON.stringify({
            queue: questions.map((_, i) => i),
            cursor: 0,
            solved: [],
            mistakes: 0,
            answers: [],
            result: null,
            deadline: timeLimit ? now() + timeLimit * 1000 : null,
            quizSnapshot: {
              id: quiz.id,
              title: quiz.title,
              section: quiz.section,
              questions,
            },
          }),
          now(),
        );
        a = getQuizAttempt(req.user.id, id);
      }
      return projectQuizAttempt(a);
    });
    res.status(201).json(data);
  });
  app.get("/api/quiz-attempts/:id", requireUser, (req, res) =>
    res.json(projectQuizAttempt(getQuizAttempt(req.user.id, req.params.id))),
  );
  app.post("/api/quiz-attempts/:id/answer", requireUser, (req, res) => {
    const { step, answer, requestId } = req.body ?? {};
    if (
      !Number.isSafeInteger(step) ||
      step < 0 ||
      typeof requestId !== "string" ||
      !/^[-\w]{8,100}$/.test(requestId)
    )
      fail(400, "Format jawaban tidak valid.");
    if (typeof answer !== "string" || answer.length > 200)
      fail(400, "Jawaban tidak valid.");
    const reply = transact(db, () => {
      const a = getQuizAttempt(req.user.id, req.params.id),
        fingerprint = tokenDigest(JSON.stringify({ step, answer })),
        old = db
          .prepare(
            "SELECT * FROM quiz_receipts WHERE attempt_id=? AND request_id=?",
          )
          .get(a.id, requestId);
      if (old) {
        if (old.fingerprint !== fingerprint)
          fail(409, "ID jawaban ini sudah dipakai untuk jawaban lain.");
        return JSON.parse(old.response);
      }
      const s = JSON.parse(a.state),
        quiz = s.quizSnapshot;
      if (a.status !== "active")
        fail(409, "Sesi quiz sudah selesai. Muat ulang.", "QUIZ_DONE");
      if (s.deadline && now() > s.deadline) {
        finalizeQuiz(s, quiz);
        db.prepare(
          "UPDATE quiz_attempts SET state=?,status='completed' WHERE id=?",
        ).run(JSON.stringify(s), a.id);
        const expired = {
          correct: false,
          correctAnswer: "",
          explanation: "",
          completed: true,
          expired: true,
          solved: s.solved.length,
          total: quiz.questions.length,
          result: s.result,
          deadline: s.deadline,
        };
        db.prepare("INSERT INTO quiz_receipts VALUES(?,?,?,?)").run(
          a.id,
          requestId,
          fingerprint,
          JSON.stringify(expired),
        );
        return expired;
      }
      if (s.cursor !== step)
        fail(409, "Sesi sudah berubah. Muat ulang.", "STALE_STEP");
      const index = s.queue[s.cursor],
        q = quiz.questions[index],
        correct = gradeAnswer(q, answer);
      s.answers.push({ index, correct });
      if (correct) {
        if (!s.solved.includes(index)) s.solved.push(index);
      } else {
        s.mistakes++;
        s.queue.push(index);
      }
      s.cursor++;
      const done = s.solved.length === quiz.questions.length;
      if (done) finalizeQuiz(s, quiz);
      db.prepare("UPDATE quiz_attempts SET state=?,status=? WHERE id=?").run(
        JSON.stringify(s),
        done ? "completed" : "active",
        a.id,
      );
      const result = {
        correct,
        correctAnswer: answerLabel(q),
        explanation: q.explanation ?? null,
        solved: s.solved.length,
        total: quiz.questions.length,
        completed: done,
        result: s.result,
        deadline: s.deadline,
      };
      db.prepare("INSERT INTO quiz_receipts VALUES(?,?,?,?)").run(
        a.id,
        requestId,
        fingerprint,
        JSON.stringify(result),
      );
      return result;
    });
    res.json(reply);
  });

  // ---------- assignments ----------
  app.get("/api/cycles", requireUser, staff, (_req, res) =>
    res.json({
      cycles: db.prepare("SELECT * FROM cycles ORDER BY day1_date DESC").all(),
    }),
  );
  app.get("/api/assignments", requireUser, staff, (req, res) => {
    const rows = req.query.cycleId
      ? db
          .prepare("SELECT * FROM assignments WHERE cycle_id=? ORDER BY day")
          .all(req.query.cycleId)
      : db.prepare("SELECT * FROM assignments ORDER BY created_at DESC").all();
    res.json({ assignments: rows });
  });
  app.post("/api/assignments", requireUser, staff, (req, res) => {
    const { cycleId, day, kind, refId, userId } = req.body ?? {};
    if (!db.prepare("SELECT 1 FROM cycles WHERE id=?").get(cycleId))
      fail(404, "Cycle tidak ditemukan.");
    if (!Number.isSafeInteger(day) || day < 1 || day > 7)
      fail(400, "Hari harus 1–7.");
    if (!["material", "quiz"].includes(kind))
      fail(400, "Jenis assignment tidak valid.");
    const table = kind === "material" ? "materials" : "quizzes";
    if (!db.prepare(`SELECT 1 FROM ${table} WHERE id=?`).get(refId))
      fail(404, "Konten tidak ditemukan.");
    if (userId && !db.prepare("SELECT 1 FROM users WHERE id=?").get(userId))
      fail(404, "Murid tidak ditemukan.");
    const id = newId();
    db.prepare(
      "INSERT INTO assignments(id,cycle_id,day,kind,ref_id,user_id,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)",
    ).run(id, cycleId, day, kind, refId, userId ?? null, req.user.id, now());
    res.status(201).json({
      assignment: db.prepare("SELECT * FROM assignments WHERE id=?").get(id),
    });
  });
  app.delete("/api/assignments/:id", requireUser, staff, (req, res) => {
    const r = db
      .prepare("DELETE FROM assignments WHERE id=?")
      .run(req.params.id);
    if (!r.changes) fail(404, "Assignment tidak ditemukan.");
    res.json({ ok: true });
  });

  // ---------- vouchers ----------
  app.get("/api/vouchers", requireUser, (req, res) => {
    if (!isStudent(req)) fail(403, "Voucher hanya untuk murid.");
    const enrollment = activeEnrollment(req.user.id);
    if (!enrollment)
      return res
        .status(403)
        .json({ error: "Belum terdaftar di cycle.", code: "NOT_ENROLLED" });
    const grants = db
      .prepare("SELECT * FROM voucher_grants WHERE enrollment_id=?")
      .all(enrollment.id);
    const nowMs = now(),
      day1Ms = Date.parse(enrollment.day1_date + "T00:00:00.000Z"),
      cfg = {
        oseeUrl: process.env.OSEE_URL || "https://osee.co.id",
        oseeGuide:
          process.env.OSEE_GUIDE ||
          "Masuk ke osee.co.id, pilih ujian, lalu masukkan kode voucher saat diminta.",
      },
      byType = {};
    for (const g of grants) {
      const v = db
        .prepare("SELECT * FROM vouchers WHERE id=?")
        .get(g.voucher_id);
      if (!v) continue;
      const expires =
        v.expires_at != null
          ? v.expires_at
          : v.type === "official"
            ? day1Ms + 30 * DAY
            : null;
      const p = projectVoucher({ ...v, expires_at: expires }, g, nowMs);
      byType[v.type] = { ...p, oseeUrl: cfg.oseeUrl, oseeGuide: cfg.oseeGuide };
    }
    res.json({
      day1Date: enrollment.day1_date,
      mockup: byType.mockup ?? null,
      official: byType.official ?? null,
    });
  });
  app.get("/api/admin/vouchers", requireUser, admin, (_req, res) => {
    const nowMs = now();
    res.json({
      vouchers: db
        .prepare("SELECT * FROM vouchers ORDER BY created_at DESC")
        .all()
        .map((v) => {
          const grant = db
            .prepare("SELECT * FROM voucher_grants WHERE voucher_id=?")
            .get(v.id);
          return {
            id: v.id,
            code: v.code,
            type: v.type,
            status: v.status,
            expiresAt: v.expires_at
              ? new Date(v.expires_at).toISOString()
              : null,
            assigned: Boolean(grant),
            used: v.status === "used",
            effective: projectVoucher(v, grant ?? {}, nowMs).status,
          };
        }),
    });
  });
  app.post("/api/admin/vouchers", requireUser, admin, (req, res) => {
    const { codes, type, expiresAt } = req.body ?? {};
    if (!["mockup", "official"].includes(type))
      fail(400, "Tipe voucher tidak valid.");
    if (!Array.isArray(codes) || !codes.length || codes.length > 500)
      fail(400, "Daftar kode 1–500 baris.");
    let expiresMs = null;
    if (expiresAt != null) {
      const t = typeof expiresAt === "string" ? Date.parse(expiresAt) : NaN;
      if (!Number.isFinite(t)) fail(400, "Tanggal kadaluarsa tidak valid.");
      expiresMs = t;
    }
    let created = 0;
    transact(db, () => {
      for (const raw of codes) {
        const code = String(raw).trim();
        if (!code || code.length > 120) continue;
        if (db.prepare("SELECT 1 FROM vouchers WHERE code=?").get(code))
          continue;
        db.prepare(
          "INSERT INTO vouchers(id,code,type,status,expires_at,created_at) VALUES(?,?,?, 'unused', ?, ?)",
        ).run(newId(), code, type, expiresMs, now());
        created++;
      }
    });
    res.status(201).json({ created });
  });
  app.post("/api/admin/vouchers/:id/assign", requireUser, admin, (req, res) => {
    const { enrollmentId } = req.body ?? {};
    const v = db
      .prepare("SELECT * FROM vouchers WHERE id=?")
      .get(req.params.id);
    if (!v) fail(404, "Voucher tidak ditemukan.");
    if (v.status !== "unused") fail(409, "Voucher sudah dipakai/di-assign.");
    const e = db
      .prepare("SELECT * FROM enrollments WHERE id=?")
      .get(enrollmentId);
    if (!e) fail(404, "Enrollment tidak ditemukan.");
    const existing = db
      .prepare("SELECT 1 FROM voucher_grants WHERE enrollment_id=? AND type=?")
      .get(e.id, v.type);
    if (existing) fail(409, "Murid sudah punya voucher tipe ini.");
    transact(db, () => {
      db.prepare("UPDATE vouchers SET status='assigned' WHERE id=?").run(v.id);
      db.prepare(
        "INSERT INTO voucher_grants(id,enrollment_id,voucher_id,type,created_at,used_at) VALUES(?,?,?,?,?,NULL)",
      ).run(newId(), e.id, v.id, v.type, now());
    });
    res.json({ ok: true });
  });
  app.patch("/api/admin/vouchers/:id", requireUser, admin, (req, res) => {
    const { status } = req.body ?? {};
    if (status !== "used") fail(400, "Status voucher tidak valid.");
    const v = db
      .prepare("SELECT * FROM vouchers WHERE id=?")
      .get(req.params.id);
    if (!v) fail(404, "Voucher tidak ditemukan.");
    transact(db, () => {
      db.prepare("UPDATE vouchers SET status='used' WHERE id=?").run(v.id);
      db.prepare("UPDATE voucher_grants SET used_at=? WHERE voucher_id=?").run(
        now(),
        v.id,
      );
    });
    res.json({ ok: true });
  });

  // ---------- class sessions ----------
  app.get("/api/class-sessions", requireUser, (req, res) => {
    let cycleId = req.query.cycleId;
    if (isStudent(req)) {
      const e = activeEnrollment(req.user.id);
      if (!e) return res.json({ sessions: [] });
      cycleId = e.cycle_id;
    }
    const rows = cycleId
      ? db
          .prepare("SELECT * FROM class_sessions WHERE cycle_id=? ORDER BY day")
          .all(cycleId)
      : db
          .prepare("SELECT * FROM class_sessions ORDER BY created_at DESC")
          .all();
    res.json({ sessions: rows });
  });
  app.post("/api/class-sessions", requireUser, staff, (req, res) => {
    const { cycleId, day, roomUrl, scheduledAt } = req.body ?? {};
    if (!db.prepare("SELECT 1 FROM cycles WHERE id=?").get(cycleId))
      fail(404, "Cycle tidak ditemukan.");
    if (![1, 3, 5].includes(day))
      fail(400, "Sesi kelas hanya Day 1, 3, atau 5.");
    const domain = process.env.VC_DOMAIN || "meet.jit.si";
    const room =
      typeof roomUrl === "string" && /^https?:\/\//.test(roomUrl)
        ? roomUrl
        : `https://${domain}/sinau-${cycleId.slice(0, 8)}-d${day}`;
    let scheduled = null;
    if (scheduledAt != null) {
      const t = Date.parse(scheduledAt);
      if (Number.isFinite(t)) scheduled = t;
    }
    const existing = db
      .prepare("SELECT * FROM class_sessions WHERE cycle_id=? AND day=?")
      .get(cycleId, day);
    if (existing) {
      db.prepare(
        "UPDATE class_sessions SET room_url=?, scheduled_at=? WHERE id=?",
      ).run(room, scheduled, existing.id);
      return res.json({
        session: db
          .prepare("SELECT * FROM class_sessions WHERE id=?")
          .get(existing.id),
      });
    }
    const id = newId();
    db.prepare(
      "INSERT INTO class_sessions(id,cycle_id,day,room_url,scheduled_at,started_at,created_at) VALUES(?,?,?,?,?,NULL,?)",
    ).run(id, cycleId, day, room, scheduled, now());
    res.status(201).json({
      session: db.prepare("SELECT * FROM class_sessions WHERE id=?").get(id),
    });
  });
  app.post("/api/class-sessions/:id/join", requireUser, (req, res) => {
    const s = db
      .prepare("SELECT * FROM class_sessions WHERE id=?")
      .get(req.params.id);
    if (!s) fail(404, "Sesi kelas tidak ditemukan.");
    if (isStudent(req)) {
      const e = activeEnrollment(req.user.id);
      if (!e || e.cycle_id !== s.cycle_id) fail(403, "Bukan kelas cycle kamu.");
    }
    transact(db, () => {
      db.prepare(
        "INSERT INTO attendance(session_id,user_id,joined_at) VALUES(?,?,?) ON CONFLICT(session_id,user_id) DO NOTHING",
      ).run(s.id, req.user.id, now());
      if (!s.started_at)
        db.prepare("UPDATE class_sessions SET started_at=? WHERE id=?").run(
          now(),
          s.id,
        );
    });
    res.json({ roomUrl: s.room_url });
  });
  app.get(
    "/api/class-sessions/:id/attendance",
    requireUser,
    staff,
    (req, res) => {
      const s = db
        .prepare("SELECT * FROM class_sessions WHERE id=?")
        .get(req.params.id);
      if (!s) fail(404, "Sesi kelas tidak ditemukan.");
      const rows = db
        .prepare(
          "SELECT a.joined_at, u.id AS userId, u.name FROM attendance a JOIN users u ON u.id=a.user_id WHERE a.session_id=? ORDER BY a.joined_at",
        )
        .all(s.id);
      res.json({ session: s, attendance: rows });
    },
  );

  // ---------- teacher monitoring ----------
  const scopeEnrollments = (req) => {
    if ((req.user.role ?? "murid") === "admin")
      return db
        .prepare(
          "SELECT * FROM enrollments WHERE status='active' ORDER BY created_at DESC",
        )
        .all();
    return db
      .prepare(
        "SELECT * FROM enrollments WHERE status='active' AND teacher_id=? ORDER BY created_at DESC",
      )
      .all(req.user.id);
  };
  app.get("/api/teacher/students", requireUser, staff, (req, res) => {
    const today = wibDay(now());
    const list = scopeEnrollments(req).map((e) => {
      const u = getUser(e.user_id);
      return {
        enrollmentId: e.id,
        userId: e.user_id,
        name: u?.name ?? null,
        email: u?.email ?? null,
        avatarId: u?.avatar_id ?? null,
        cycleId: e.cycle_id,
        day1Date: e.day1_date,
        currentDay: Math.min(Math.max(dayNumber(e.day1_date, today), 1), 7),
      };
    });
    res.json({ students: list });
  });
  app.get(
    "/api/teacher/students/:enrollmentId",
    requireUser,
    staff,
    (req, res) => {
      const e = db
        .prepare("SELECT * FROM enrollments WHERE id=? AND status='active'")
        .get(req.params.enrollmentId);
      if (!e) fail(404, "Enrollment tidak ditemukan.");
      if (
        (req.user.role ?? "murid") !== "admin" &&
        e.teacher_id !== req.user.id
      )
        fail(403, "Murid ini bukan binaanmu.");
      const student = getUser(e.user_id);
      const today = wibDay(now());
      const currentDay = dayNumber(e.day1_date, today);
      const assignments = db
        .prepare(
          "SELECT * FROM assignments WHERE cycle_id=? AND (user_id IS NULL OR user_id=?) ORDER BY day",
        )
        .all(e.cycle_id, e.user_id);
      const completedMaterials = new Set(
        db
          .prepare("SELECT material_id FROM material_progress WHERE user_id=?")
          .all(e.user_id)
          .map((r) => r.material_id),
      );
      const sessions = db
        .prepare("SELECT * FROM class_sessions WHERE cycle_id=?")
        .all(e.cycle_id);
      const attendance = new Set(
        db
          .prepare("SELECT session_id FROM attendance WHERE user_id=?")
          .all(e.user_id)
          .map((r) => r.session_id),
      );
      const quizzes = new Map(
        db
          .prepare("SELECT * FROM quizzes")
          .all()
          .map((q) => [q.id, q]),
      );
      const attempts = db
        .prepare(
          "SELECT * FROM quiz_attempts WHERE user_id=? AND status='completed'",
        )
        .all(e.user_id);
      const grants = db
        .prepare("SELECT * FROM voucher_grants WHERE enrollment_id=?")
        .all(e.id);
      const day1Ms = Date.parse(e.day1_date + "T00:00:00.000Z");
      const days = Array.from({ length: 7 }, (_, i) => {
        const day = i + 1;
        const dayAssignments = assignments.filter((a) => a.day === day);
        const materials = dayAssignments
          .filter((a) => a.kind === "material")
          .map((a) => {
            const m = db
              .prepare("SELECT * FROM materials WHERE id=?")
              .get(a.ref_id);
            return {
              id: a.ref_id,
              title: m?.title ?? "(materi dihapus)",
              completed: completedMaterials.has(a.ref_id),
            };
          });
        const quizParts = dayAssignments
          .filter((a) => a.kind === "quiz")
          .map((a) => {
            const q = quizzes.get(a.ref_id);
            const best = attempts
              .filter((at) => at.quiz_id === a.ref_id)
              .map((at) => JSON.parse(at.state).result)
              .filter(Boolean)
              .reduce((m, r) => Math.max(m, r.score ?? 0), 0);
            return {
              id: a.ref_id,
              title: q?.title ?? "(quiz dihapus)",
              bestScore: best,
              total: q ? JSON.parse(q.questions).length : 0,
            };
          });
        const session = sessions.find((s) => s.day === day) ?? null;
        const voucher = day === 1 ? "mockup" : day === 7 ? "official" : null;
        let voucherState = null;
        if (voucher) {
          const g = grants.find((x) => x.type === voucher);
          const v = g
            ? db.prepare("SELECT * FROM vouchers WHERE id=?").get(g.voucher_id)
            : null;
          const expires =
            voucher === "official" && v && v.expires_at == null
              ? day1Ms + 30 * DAY
              : v?.expires_at;
          voucherState = v
            ? projectVoucher({ ...v, expires_at: expires }, g, now()).status
            : "none";
        }
        return {
          day,
          status:
            currentDay > 7 || day < currentDay
              ? "past"
              : day === currentDay
                ? "current"
                : "upcoming",
          materials,
          quizzes: quizParts,
          attendance: session ? attendance.has(session.id) : null,
          hasSession: Boolean(session),
          voucher,
          voucherStatus: voucherState,
        };
      });
      res.json({
        student: {
          id: student.id,
          name: student.name,
          email: student.email,
          avatarId: student.avatar_id ?? null,
        },
        cycleId: e.cycle_id,
        teacherId: e.teacher_id,
        day1Date: e.day1_date,
        currentDay: Math.min(Math.max(currentDay, 1), 7),
        days,
      });
    },
  );

  // ---------- orders / payments ----------
  app.get("/api/orders/me", requireUser, (req, res) => {
    const row = db
      .prepare(
        "SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 1",
      )
      .get(req.user.id);
    res.json({ order: row ?? null });
  });
  app.get("/api/admin/orders", requireUser, admin, (_req, res) => {
    const rows = db
      .prepare(
        "SELECT o.*, u.name, u.email FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.created_at DESC",
      )
      .all();
    res.json({ orders: rows });
  });
  app.post("/api/admin/orders/:id/confirm", requireUser, admin, (req, res) => {
    const o = db.prepare("SELECT * FROM orders WHERE id=?").get(req.params.id);
    if (!o) fail(404, "Order tidak ditemukan.");
    transact(db, () => {
      db.prepare("UPDATE orders SET status='paid',paid_at=? WHERE id=?").run(
        now(),
        o.id,
      );
      db.prepare("UPDATE users SET payment_status='paid' WHERE id=?").run(
        o.user_id,
      );
    });
    res.json({ ok: true });
  });
  app.post("/api/payments/webhook", (req, res) => {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret)
      return res
        .status(503)
        .json({ error: "Webhook pembayaran belum dikonfigurasi." });
    if (req.get("x-webhook-secret") !== secret)
      return res
        .status(401)
        .json({ error: "Tanda tangan webhook tidak valid." });
    const { orderId, status } = req.body ?? {};
    if (!["paid", "failed", "refunded"].includes(status))
      return res.status(400).json({ error: "Status tidak valid." });
    const o = db.prepare("SELECT * FROM orders WHERE id=?").get(orderId);
    if (!o) return res.status(404).json({ error: "Order tidak ditemukan." });
    if (o.status === "paid" && status === "paid")
      return res.json({ ok: true, idempotent: true });
    transact(db, () => {
      db.prepare("UPDATE orders SET status=?,paid_at=? WHERE id=?").run(
        status,
        status === "paid" ? now() : o.paid_at,
        o.id,
      );
      if (status === "paid")
        db.prepare("UPDATE users SET payment_status='paid' WHERE id=?").run(
          o.user_id,
        );
    });
    res.json({ ok: true });
  });
}
