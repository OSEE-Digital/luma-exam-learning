import {
  examCourses,
  legacyCourse,
  findCourse,
  findLesson,
  publicCourse,
} from "./catalog.js";
import { gradeAnswer, publicQuestion, answerLabel } from "./grading.js";
import { newId, safeUser, tokenDigest } from "./auth.js";
import { enrichUser } from "./profiles.js";
import { transact } from "./db.js";
import { recordReview, reviewSummary } from "./review.js";
import { defaultAudioStore } from "./audio.js";
import { basename, dirname } from "node:path";
const DAY = 86400000;
export const studyDay = (ms) =>
  new Date(ms + 7 * 3600000).toISOString().slice(0, 10);
const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};

export function installLearning({
  app,
  db,
  now,
  requireUser,
  audioStore = defaultAudioStore,
}) {
  const requireAudio = (audio) => {
    try {
      return audioStore.fileFor(audio);
    } catch {
      fail(503, "Audio tidak tersedia. Coba lagi.", "AUDIO_UNAVAILABLE");
    }
  };
  db.exec(`CREATE TABLE IF NOT EXISTS lesson_progress(user_id TEXT REFERENCES users(id) ON DELETE CASCADE,lesson_id TEXT NOT NULL,completed_at INTEGER NOT NULL,PRIMARY KEY(user_id,lesson_id));
 CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,lesson_id TEXT NOT NULL,mode TEXT NOT NULL CHECK(mode IN ('learn','practice')),status TEXT NOT NULL DEFAULT 'active',state TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS attempt_active ON attempts(user_id,lesson_id,mode) WHERE status='active';
 CREATE TABLE IF NOT EXISTS answer_receipts(attempt_id TEXT REFERENCES attempts(id) ON DELETE CASCADE,request_id TEXT NOT NULL,fingerprint TEXT NOT NULL,response TEXT NOT NULL,PRIMARY KEY(attempt_id,request_id));
 CREATE TABLE IF NOT EXISTS reward_days(user_id TEXT REFERENCES users(id) ON DELETE CASCADE,lesson_id TEXT NOT NULL,day TEXT NOT NULL,xp INTEGER NOT NULL,PRIMARY KEY(user_id,lesson_id,day));
 CREATE TABLE IF NOT EXISTS daily_activity(user_id TEXT REFERENCES users(id) ON DELETE CASCADE,day TEXT NOT NULL,xp INTEGER NOT NULL DEFAULT 0,sessions INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,day));
 CREATE TABLE IF NOT EXISTS lesson_reviews(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,lesson_id TEXT NOT NULL,course_id TEXT NOT NULL,stage INTEGER NOT NULL CHECK(stage BETWEEN 0 AND 4),due_day TEXT NOT NULL,last_advanced_day TEXT,last_completed_day TEXT NOT NULL,last_completed_at INTEGER NOT NULL,last_mistakes INTEGER NOT NULL CHECK(last_mistakes>=0),PRIMARY KEY(user_id,lesson_id));
 CREATE INDEX IF NOT EXISTS lesson_reviews_user_course ON lesson_reviews(user_id,course_id);`);
  const getUser = (id) =>
    enrichUser(db, db.prepare("SELECT * FROM users WHERE id=?").get(id));
  const getLesson = (id) =>
    findLesson(id) || fail(404, "Pelajaran tidak ditemukan.");
  const completed = (uid, lid) =>
    Boolean(
      db
        .prepare(
          "SELECT 1 FROM lesson_progress WHERE user_id=? AND lesson_id=?",
        )
        .get(uid, lid),
    );
  const unlocked = (uid, l) =>
    l.index === 0 ||
    completed(uid, findCourse(l.courseId).lessons[l.index - 1].id);
  const effectiveStreak = (u) =>
    u.last_study_day === studyDay(now()) ||
    u.last_study_day === studyDay(now() - DAY)
      ? u.streak
      : 0;
  const getAttempt = (uid, id) =>
    db
      .prepare("SELECT * FROM attempts WHERE id=? AND user_id=?")
      .get(id, uid) || fail(404, "Sesi tidak ditemukan.");
  const projectAttempt = (a) => {
    const s = JSON.parse(a.state),
      l = s.lessonSnapshot ?? getLesson(a.lesson_id),
      u = getUser(a.user_id);
    return {
      id: a.id,
      lessonId: l.id,
      courseId: l.courseId,
      contentRevision: l.revision,
      title: l.title,
      mode: a.mode,
      completed: a.status === "completed",
      step: s.cursor,
      solved: s.solved.length,
      total: l.questions.length,
      mistakes: s.mistakes,
      hearts: u.hearts,
      result: s.result,
      question:
        a.status === "active"
          ? publicQuestion(l.questions[s.queue[s.cursor]])
          : null,
    };
  };
  app.get("/api/courses", requireUser, (req, res) => {
    const u = getUser(req.user.id),
      done = new Set(
        db
          .prepare("SELECT lesson_id FROM lesson_progress WHERE user_id=?")
          .all(u.id)
          .map((r) => r.lesson_id),
      );
    res.json({
      selectedCourseId: u.active_course_id ?? null,
      courses: examCourses.map((c) => publicCourse(c, done)),
      legacy: publicCourse(legacyCourse, done),
    });
  });
  app.post("/api/courses/:id/select", requireUser, (req, res) => {
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length
    )
      fail(400, "Format pilihan jalur tidak valid.");
    const c = findCourse(req.params.id);
    if (!c) fail(404, "Jalur tidak ditemukan.");
    if (c.availability === "planned" || !c.lessons.length)
      fail(
        409,
        "Jalur ini belum tersedia untuk belajar. Lihat rencana materinya dahulu.",
        "COURSE_NOT_READY",
      );
    db.prepare("UPDATE users SET active_course_id=? WHERE id=?").run(
      c.id,
      req.user.id,
    );
    res.json({ user: safeUser(getUser(req.user.id)), course: publicCourse(c) });
  });
  app.get("/api/dashboard", requireUser, (req, res) => {
    const u = getUser(req.user.id),
      day = studyDay(now());
    const course = findCourse(u.active_course_id) || legacyCourse,
      lessons = course.lessons,
      units = course.units;
    const history = db
      .prepare(
        "SELECT * FROM daily_activity WHERE user_id=? AND day>=? ORDER BY day",
      )
      .all(u.id, studyDay(now() - 6 * DAY));
    const done = db
      .prepare("SELECT lesson_id FROM lesson_progress WHERE user_id=?")
      .all(u.id)
      .map((x) => x.lesson_id);
    const daily = history.find((x) => x.day === day);
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = studyDay(now() - (6 - i) * DAY),
        r = history.find((x) => x.day === d);
      return { day: d, xp: r?.xp ?? 0, active: Boolean(r?.sessions) };
    });
    const active = db
      .prepare(
        "SELECT id,lesson_id,mode FROM attempts WHERE user_id=? AND status='active' ORDER BY created_at DESC",
      )
      .all(u.id);
    res.json({
      user: { ...safeUser(u), streak: effectiveStreak(u) },
      todayXp: daily?.xp ?? 0,
      todaySessions: daily?.sessions ?? 0,
      week,
      course: publicCourse(course, new Set(done)),
      completedLessons: lessons.filter((l) => done.includes(l.id)).length,
      allCompletedLessons: done.length,
      totalLessons: lessons.length,
      activeAttempts: active.filter((a) =>
        lessons.some((l) => l.id === a.lesson_id),
      ),
      timezone: "Asia/Jakarta",
      review: reviewSummary(db, u.id, course, new Set(done), day),
      units: units.map((unit) => ({
        ...unit,
        lessons: lessons
          .filter((l) => l.unitId === unit.id)
          .map((l) => ({
            id: l.id,
            title: l.title,
            description: l.description,
            number: l.number,
            questions: l.questions.length,
            status: done.includes(l.id)
              ? "done"
              : unlocked(u.id, l)
                ? "current"
                : "locked",
          })),
      })),
    });
  });
  app.post("/api/lessons/:id/start", requireUser, (req, res) => {
    const mode = req.body?.mode ?? "learn";
    if (!["learn", "practice"].includes(mode))
      fail(400, "Mode latihan tidak valid.");
    const l = getLesson(req.params.id);
    if (!unlocked(req.user.id, l))
      fail(403, "Selesaikan pelajaran sebelumnya terlebih dahulu.");
    const data = transact(db, () => {
      let a = db
        .prepare(
          "SELECT * FROM attempts WHERE user_id=? AND lesson_id=? AND mode=? AND status='active'",
        )
        .get(req.user.id, l.id, mode);
      if (!a) {
        const id = newId();
        db.prepare(
          "INSERT INTO attempts(id,user_id,lesson_id,mode,state,created_at) VALUES(?,?,?,?,?,?)",
        ).run(
          id,
          req.user.id,
          l.id,
          mode,
          JSON.stringify({
            queue: l.questions.map((_, i) => i),
            cursor: 0,
            solved: [],
            mistakes: 0,
            result: null,
            lessonSnapshot: l,
          }),
          now(),
        );
        a = getAttempt(req.user.id, id);
      }
      return projectAttempt(a);
    });
    res.status(201).json(data);
  });
  app.get("/api/attempts/:id", requireUser, (req, res) =>
    res.json(projectAttempt(getAttempt(req.user.id, req.params.id))),
  );
  app.get(
    "/api/attempts/:id/audio/:questionId",
    requireUser,
    (req, res, next) => {
      const attempt = getAttempt(req.user.id, req.params.id),
        state = JSON.parse(attempt.state),
        lesson = state.lessonSnapshot ?? getLesson(attempt.lesson_id),
        question = lesson.questions.find((q) => q.id === req.params.questionId);
      if (!question?.audio) fail(404, "Audio tidak ditemukan.");
      const file = requireAudio(question.audio);
      res.set({
        "Content-Type": "audio/wav",
        "Cache-Control": "private, no-store",
      });
      res.sendFile(
        basename(file),
        {
          root: dirname(file),
          cacheControl: false,
          acceptRanges: true,
          dotfiles: "deny",
        },
        (error) => {
          if (!error) return;
          if (error.status === 416) {
            if (error.headers?.["Content-Range"])
              res.set("Content-Range", error.headers["Content-Range"]);
            return res.status(416).end();
          }
          next(
            Object.assign(new Error("Audio unavailable"), {
              status: 503,
              code: "AUDIO_UNAVAILABLE",
            }),
          );
        },
      );
    },
  );
  app.post("/api/attempts/:id/answer", requireUser, (req, res) => {
    const { step, answer, requestId } = req.body ?? {};
    if (
      !Number.isSafeInteger(step) ||
      step < 0 ||
      typeof requestId !== "string" ||
      !/^[-\w]{8,100}$/.test(requestId) ||
      Object.keys(req.body).some(
        (k) => !["step", "answer", "requestId"].includes(k),
      )
    )
      fail(400, "Format jawaban tidak valid.");
    if (
      !(typeof answer === "string" && answer.length <= 200) &&
      !(
        Array.isArray(answer) &&
        answer.length <= 30 &&
        answer.every((x) => typeof x === "string" && x.length <= 60)
      )
    )
      fail(400, "Jawaban tidak valid.");
    const reply = transact(db, () => {
      const a = getAttempt(req.user.id, req.params.id),
        fingerprint = tokenDigest(JSON.stringify({ step, answer }));
      const old = db
        .prepare(
          "SELECT * FROM answer_receipts WHERE attempt_id=? AND request_id=?",
        )
        .get(a.id, requestId);
      if (old) {
        if (old.fingerprint !== fingerprint)
          fail(409, "ID jawaban ini sudah dipakai untuk jawaban lain.");
        return JSON.parse(old.response);
      }
      const s = JSON.parse(a.state),
        l = s.lessonSnapshot ?? getLesson(a.lesson_id),
        u = getUser(a.user_id);
      if (a.status !== "active" || s.cursor !== step)
        fail(
          409,
          "Sesi sudah berubah. Muat ulang untuk melanjutkan.",
          "STALE_STEP",
        );
      if (a.mode === "learn" && u.hearts <= 0)
        fail(
          409,
          "Hatimu habis. Pulihkan lewat latihan tanpa batas hati.",
          "NO_HEARTS",
        );
      const index = s.queue[s.cursor],
        q = l.questions[index];
      if (q.audio) requireAudio(q.audio);
      const correct = gradeAnswer(q, answer);
      if (correct) {
        if (!s.solved.includes(index)) s.solved.push(index);
      } else {
        s.mistakes++;
        s.queue.push(index);
        if (a.mode === "learn")
          db.prepare("UPDATE users SET hearts=MAX(0,hearts-1) WHERE id=?").run(
            u.id,
          );
      }
      s.cursor++;
      let done = s.solved.length === l.questions.length;
      if (done) {
        const finishedAt = now(),
          day = studyDay(finishedAt),
          first = !completed(u.id, l.id);
        let xp = 0;
        if (a.mode === "learn") {
          if (first)
            db.prepare("INSERT INTO lesson_progress VALUES(?,?,?)").run(
              u.id,
              l.id,
              finishedAt,
            );
          if (
            !db
              .prepare(
                "SELECT 1 FROM reward_days WHERE user_id=? AND lesson_id=? AND day=?",
              )
              .get(u.id, l.id, day)
          ) {
            xp = first ? 20 : 5;
            db.prepare("INSERT INTO reward_days VALUES(?,?,?,?)").run(
              u.id,
              l.id,
              day,
              xp,
            );
          }
        } else
          db.prepare("UPDATE users SET hearts=MIN(5,hearts+1) WHERE id=?").run(
            u.id,
          );
        const streak =
          u.last_study_day === day
            ? u.streak
            : u.last_study_day === studyDay(finishedAt - DAY)
              ? u.streak + 1
              : 1;
        db.prepare(
          "UPDATE users SET xp=xp+?,streak=?,last_study_day=? WHERE id=?",
        ).run(xp, streak, day, u.id);
        db.prepare(
          "INSERT INTO daily_activity(user_id,day,xp,sessions) VALUES(?,?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET xp=xp+excluded.xp,sessions=sessions+1",
        ).run(u.id, day, xp);
        if (completed(u.id, l.id))
          recordReview(db, u.id, l, {
            day,
            at: finishedAt,
            mistakes: s.mistakes,
          });
        const current = getUser(u.id);
        s.result = {
          xpAwarded: xp,
          firstCompletion: a.mode === "learn" && first,
          accuracy: Math.round((l.questions.length / s.cursor) * 100),
          hearts: current.hearts,
          streak,
          mode: a.mode,
          title: l.title,
          answers: s.cursor,
          mistakes: s.mistakes,
        };
      }
      db.prepare("UPDATE attempts SET state=?,status=? WHERE id=?").run(
        JSON.stringify(s),
        done ? "completed" : "active",
        a.id,
      );
      const result = {
        correct,
        correctAnswer: answerLabel(q),
        explanation: q.explanation,
        ...(q.audio
          ? {
              audioTranscript: q.audio.transcript.map(({ speaker, text }) => ({
                speaker,
                text,
              })),
            }
          : {}),
        hearts: getUser(u.id).hearts,
        solved: s.solved.length,
        total: l.questions.length,
        completed: done,
        result: s.result,
      };
      db.prepare("INSERT INTO answer_receipts VALUES(?,?,?,?)").run(
        a.id,
        requestId,
        fingerprint,
        JSON.stringify(result),
      );
      return result;
    });
    res.json(reply);
  });
}
