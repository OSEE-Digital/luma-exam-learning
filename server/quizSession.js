import { newId, tokenDigest } from "./auth.js";
import { transact } from "./db.js";
import { gradeAnswer, publicQuestion, answerLabel } from "./grading.js";
import {
  activeEnrollment,
  currentHari,
  getBlueprintConfig,
  isDayUnlocked,
  wibDay,
} from "./blueprint.js";
import {
  completeNodeIfUnlocked,
  curriculumStatus,
} from "./blueprintNodes.js";

const VALID_SUBJECTS = ["listening", "structure", "written", "reading"];
const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};
const isStudent = (req) => (req.user.role ?? "murid") === "murid";

function markBlueprintProgress(db, userId, subject, nowMs, explicitDay) {
  const enrollment = activeEnrollment(db, userId);
  if (!enrollment) return;
  const config = getBlueprintConfig(db, enrollment.cycle_id);
  if (!config.enabled) return;
  const day =
    Number.isInteger(explicitDay) && explicitDay >= 2 && explicitDay <= 6
      ? explicitDay
      : currentHari(enrollment, wibDay(nowMs));
  if (day < 2 || day > 6) return;
  const unlock = isDayUnlocked(db, {
    userId,
    cycleId: enrollment.cycle_id,
    enrollment,
    day,
    nowMs,
  });
  if (!unlock.unlocked) return;
  const node =
    subject === "personalized"
      ? "additional"
      : subject === "reading"
        ? null
        : subject;
  if (!node) return;
  completeNodeIfUnlocked(db, {
    userId,
    cycleId: enrollment.cycle_id,
    day,
    node,
    nowMs,
  });
}

function projectQuestion(q, eliminatedOptions = []) {
  if (!q) return null;
  const pub = publicQuestion(q);
  if (q.audioUrl) pub.audioUrl = q.audioUrl;
  if (q.subject) pub.subject = q.subject;
  if (eliminatedOptions.length) pub.eliminatedOptions = [...eliminatedOptions];
  return pub;
}

export function installQuizSession({ app, db, now, requireUser }) {
  const getSession = (userId, id) =>
    db
      .prepare("SELECT * FROM quiz_sessions WHERE id=? AND user_id=?")
      .get(id, userId) || fail(404, "Sesi quiz tidak ditemukan.");

  const projectSession = (row) => {
    const s = JSON.parse(row.state);
    const eliminated =
      s.eliminatedStep === s.cursor && Array.isArray(s.eliminatedOptions)
        ? s.eliminatedOptions
        : [];
    return {
      id: row.id,
      subject: s.subject || "all",
      day: s.day ?? null,
      total: s.questions.length,
      step: s.cursor,
      solved: s.solved.length,
      mistakes: s.mistakes,
      points: s.points ?? 0,
      streak: s.streak ?? 0,
      maxStreak: s.maxStreak ?? 0,
      powerups: s.powerups ?? { fifty: true, freeze: true },
      completed: row.status === "completed",
      result: s.result,
      question:
        row.status === "active"
          ? projectQuestion(s.questions[s.queue[s.cursor]], eliminated)
          : null,
    };
  };

  app.get("/api/quiz-sessions/summary", requireUser, (req, res) => {
    if (!isStudent(req)) fail(403, "Hanya murid yang mengerjakan quiz.");
    const bySubject = {
      listening: 0,
      structure: 0,
      written: 0,
      reading: 0,
    };
    let totalQuestions = 0;
    for (const row of db
      .prepare(
        "SELECT subject, COUNT(*) AS n FROM question_bank GROUP BY subject",
      )
      .all()) {
      if (row.subject in bySubject) bySubject[row.subject] = row.n;
      totalQuestions += row.n;
    }
    const activeRow = db
      .prepare(
        "SELECT * FROM quiz_sessions WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(req.user.id);
    const enrollment = activeEnrollment(db, req.user.id);
    const personalizedCount = enrollment
      ? db
          .prepare(
            "SELECT COUNT(*) AS n FROM personalized_items WHERE user_id=? AND cycle_id=?",
          )
          .get(req.user.id, enrollment.cycle_id).n
      : 0;
    let activeSession = null;
    if (activeRow) {
      const s = JSON.parse(activeRow.state);
      activeSession = {
        id: activeRow.id,
        subject: s.subject || "all",
        solved: s.solved.length,
        total: s.questions.length,
        step: s.cursor,
        points: s.points ?? 0,
        streak: s.streak ?? 0,
        createdAt: activeRow.created_at,
      };
    }
    res.json({
      totalQuestions,
      bySubject,
      personalizedCount,
      activeSession,
    });
  });

  app.post("/api/quiz-sessions", requireUser, (req, res) => {
    if (!isStudent(req)) fail(403, "Hanya murid yang mengerjakan quiz.");
    const requestedDay = Number(req.body?.day);
    const day =
      Number.isInteger(requestedDay) && requestedDay >= 2 && requestedDay <= 6
        ? requestedDay
        : null;
    const personalized = req.body?.personalized === true;
    const enrollmentForLock = activeEnrollment(db, req.user.id);
    const currentHariValue = enrollmentForLock
      ? currentHari(enrollmentForLock, wibDay(now()))
      : null;
    const lockDay =
      day ??
      (personalized &&
      currentHariValue !== null &&
      currentHariValue >= 2 &&
      currentHariValue <= 6
        ? currentHariValue
        : null);
    if (personalized && !lockDay)
      fail(400, "Hari Kurikulum 4 tidak valid.", "DAY_REQUIRED");
    if (lockDay) {
      if (!enrollmentForLock)
        fail(403, "Kamu belum terdaftar di cycle belajar.", "NOT_ENROLLED");
      const unlock = isDayUnlocked(db, {
        userId: req.user.id,
        cycleId: enrollmentForLock.cycle_id,
        enrollment: enrollmentForLock,
        day: lockDay,
        nowMs: now(),
      });
      if (!unlock.unlocked)
        fail(403, "Hari ini belum terbuka.", "LOCKED");
      const rawSubject =
        typeof req.body?.subject === "string" ? req.body.subject.trim() : "";
      const candidate = personalized
        ? "additional"
        : VALID_SUBJECTS.includes(rawSubject) && rawSubject !== "reading"
          ? rawSubject
          : null;
      if (candidate) {
        const done = new Set(
          db
            .prepare(
              "SELECT node FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND day=?",
            )
            .all(req.user.id, enrollmentForLock.cycle_id, lockDay)
            .map((row) => row.node),
        );
        if (curriculumStatus(done, candidate) === "locked")
          fail(
            403,
            "Selesaikan kurikulum sebelumnya terlebih dahulu.",
            "NODE_LOCKED",
          );
      }
    }
    let subjectFilter = "";
    let rows;
    if (personalized) {
      const enrollment = activeEnrollment(db, req.user.id);
      if (!enrollment)
        fail(403, "Kamu belum terdaftar di cycle belajar.", "NOT_ENROLLED");
      rows = db
        .prepare(
          "SELECT q.id, q.subject, q.payload FROM personalized_items p JOIN question_bank q ON q.id=p.question_id WHERE p.user_id=? AND p.cycle_id=? ORDER BY p.position, p.created_at, p.id",
        )
        .all(req.user.id, enrollment.cycle_id);
      if (!rows.length)
        fail(
          409,
          "Belum ada soal personalized untukmu. Hubungi guru.",
          "PERSONALIZED_EMPTY",
        );
    } else {
      const rawSubject =
        typeof req.body?.subject === "string" ? req.body.subject.trim() : "";
      subjectFilter = VALID_SUBJECTS.includes(rawSubject) ? rawSubject : "";
      rows = subjectFilter
        ? db
            .prepare(
              "SELECT id, subject, payload FROM question_bank WHERE subject=?",
            )
            .all(subjectFilter)
        : db.prepare("SELECT id, subject, payload FROM question_bank").all();
      if (rows.length < 10)
        fail(
          409,
          "Bank soal belum cukup untuk memulai sesi.",
          "BANK_INSUFFICIENT",
        );
      for (let i = rows.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rows[i], rows[j]] = [rows[j], rows[i]];
      }
    }
    const max = Math.min(20, rows.length);
    const requestedCount = Number(req.body?.count);
    const total = personalized
      ? max
      : Number.isInteger(requestedCount) && requestedCount >= 10
        ? Math.min(max, requestedCount)
        : 10 + Math.floor(Math.random() * (max - 10 + 1));
    const questions = rows.slice(0, total).map((row) => ({
      ...JSON.parse(row.payload),
      id: row.id,
      subject: row.subject,
    }));
    const id = newId();
    const state = {
      subject: personalized ? "personalized" : subjectFilter || "all",
      ...(day ? { day } : {}),
      queue: questions.map((_, i) => i),
      cursor: 0,
      solved: [],
      mistakes: 0,
      points: 0,
      streak: 0,
      maxStreak: 0,
      powerups: { fifty: true, freeze: true },
      eliminatedStep: -1,
      eliminatedOptions: [],
      answers: [],
      result: null,
      questions,
    };
    db.prepare(
      "INSERT INTO quiz_sessions(id,user_id,status,state,created_at) VALUES(?,?,'active',?,?)",
    ).run(id, req.user.id, JSON.stringify(state), now());
    res.status(201).json({
      id,
      subject: state.subject,
      total: questions.length,
      points: 0,
      streak: 0,
      maxStreak: 0,
      powerups: state.powerups,
      question: projectQuestion(questions[0]),
    });
  });

  app.get("/api/quiz-sessions/:id", requireUser, (req, res) =>
    res.json(projectSession(getSession(req.user.id, req.params.id))),
  );

  app.delete("/api/quiz-sessions/:id", requireUser, (req, res) => {
    const row = getSession(req.user.id, req.params.id);
    if (row.status === "active") {
      db.prepare("DELETE FROM quiz_sessions WHERE id=? AND user_id=?").run(
        row.id,
        req.user.id,
      );
    }
    res.json({ ok: true });
  });

  app.post("/api/quiz-sessions/:id/powerup", requireUser, (req, res) => {
    const type = req.body?.type;
    if (!["fifty", "freeze"].includes(type))
      fail(400, "Jenis power-up tidak valid.");
    const reply = transact(db, () => {
      const a = getSession(req.user.id, req.params.id);
      if (a.status !== "active")
        fail(409, "Sesi quiz sudah selesai.", "QUIZ_DONE");
      const s = JSON.parse(a.state);
      s.powerups = s.powerups ?? { fifty: true, freeze: true };
      if (!s.powerups[type])
        fail(409, "Power-up ini sudah dipakai di sesi ini.", "POWERUP_USED");
      const q = s.questions[s.queue[s.cursor]];
      if (!q) fail(409, "Tidak ada soal aktif.");
      s.powerups[type] = false;
      const out = { type, powerups: s.powerups };
      if (type === "fifty") {
        const opts = Array.isArray(q.options) ? q.options : [];
        const wrongs = opts.filter((o) => !gradeAnswer(q, o));
        for (let i = wrongs.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [wrongs[i], wrongs[j]] = [wrongs[j], wrongs[i]];
        }
        const removeCount = Math.min(2, Math.max(1, wrongs.length - 1));
        const eliminated =
          wrongs.length >= 2 ? wrongs.slice(0, removeCount) : [];
        s.eliminatedStep = s.cursor;
        s.eliminatedOptions = eliminated;
        out.eliminatedOptions = eliminated;
      } else if (type === "freeze") {
        out.bonusSeconds = 10;
      }
      db.prepare("UPDATE quiz_sessions SET state=? WHERE id=?").run(
        JSON.stringify(s),
        a.id,
      );
      return out;
    });
    res.json(reply);
  });

  app.post("/api/quiz-sessions/:id/answer", requireUser, (req, res) => {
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
      const a = getSession(req.user.id, req.params.id),
        fingerprint = tokenDigest(JSON.stringify({ step, answer })),
        old = db
          .prepare(
            "SELECT * FROM quiz_session_receipts WHERE attempt_id=? AND request_id=?",
          )
          .get(a.id, requestId);
      if (old) {
        if (old.fingerprint !== fingerprint)
          fail(409, "ID jawaban ini sudah dipakai untuk jawaban lain.");
        return JSON.parse(old.response);
      }
      if (a.status !== "active")
        fail(409, "Sesi quiz sudah selesai. Muat ulang.", "QUIZ_DONE");
      const s = JSON.parse(a.state);
      if (s.cursor !== step)
        fail(409, "Sesi sudah berubah. Muat ulang.", "STALE_STEP");
      s.points = s.points ?? 0;
      s.streak = s.streak ?? 0;
      s.maxStreak = s.maxStreak ?? 0;
      s.powerups = s.powerups ?? { fifty: true, freeze: true };
      const index = s.queue[s.cursor],
        q = s.questions[index],
        correct = gradeAnswer(q, answer);
      s.answers.push({ index, correct });
      let pointsEarned = 0;
      if (correct) {
        s.streak += 1;
        s.maxStreak = Math.max(s.maxStreak, s.streak);
        pointsEarned = 100 + Math.min(50, Math.max(0, s.streak - 1) * 10);
        s.points += pointsEarned;
        if (!s.solved.includes(index)) s.solved.push(index);
      } else {
        s.streak = 0;
        s.mistakes++;
        s.queue.push(index);
      }
      s.cursor++;
      const done = s.solved.length === s.questions.length;
      if (done) {
        const review = s.questions.map((question, i) => ({
          id: question.id,
          prompt: question.prompt ?? "",
          subject: question.subject ?? null,
          correct: s.answers.find((x) => x.index === i)?.correct === true,
          correctAnswer: answerLabel(question),
          explanation: question.explanation ?? null,
        }));
        const firstTryCorrect = review.filter((r) => r.correct).length;
        s.result = {
          score: s.solved.length,
          total: s.questions.length,
          accuracy: Math.round((s.solved.length / s.questions.length) * 100),
          firstTryCorrect,
          firstTryAccuracy: Math.round(
            (firstTryCorrect / Math.max(1, s.questions.length)) * 100,
          ),
          points: s.points,
          maxStreak: s.maxStreak,
          mistakes: s.mistakes,
          review,
        };
      }
      db.prepare("UPDATE quiz_sessions SET state=?,status=? WHERE id=?").run(
        JSON.stringify(s),
        done ? "completed" : "active",
        a.id,
      );
      if (done) markBlueprintProgress(db, req.user.id, s.subject, now(), s.day);
      const response = {
        correct,
        correctAnswer: answerLabel(q),
        explanation: q.explanation ?? null,
        solved: s.solved.length,
        total: s.questions.length,
        points: s.points,
        pointsEarned,
        streak: s.streak,
        maxStreak: s.maxStreak,
        completed: done,
        result: s.result,
      };
      db.prepare("INSERT INTO quiz_session_receipts VALUES(?,?,?,?)").run(
        a.id,
        requestId,
        fingerprint,
        JSON.stringify(response),
      );
      return response;
    });
    res.json(reply);
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.status || 500;
    if (status >= 500)
      console.error("quiz session failed", error.code || error.name);
    res.status(status).json({
      error:
        status >= 500
          ? "Terjadi kesalahan server. Coba lagi."
          : error.type === "entity.too.large"
            ? "Permintaan terlalu besar."
            : error.message,
      ...(error.code && status < 500 ? { code: error.code } : {}),
    });
  });
}
