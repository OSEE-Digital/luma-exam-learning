import { newId, tokenDigest } from "./auth.js";
import { transact } from "./db.js";
import { gradeAnswer, publicQuestion, answerLabel } from "./grading.js";

const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};
const isStudent = (req) => (req.user.role ?? "murid") === "murid";

export function installQuizSession({ app, db, now, requireUser }) {
  const getSession = (userId, id) =>
    db
      .prepare("SELECT * FROM quiz_sessions WHERE id=? AND user_id=?")
      .get(id, userId) || fail(404, "Sesi quiz tidak ditemukan.");
  const projectSession = (row) => {
    const s = JSON.parse(row.state);
    const projectQuestion = (q) => {
      const pub = publicQuestion(q);
      if (q?.audioUrl) pub.audioUrl = q.audioUrl;
      return pub;
    };
    return {
      id: row.id,
      total: s.questions.length,
      step: s.cursor,
      solved: s.solved.length,
      mistakes: s.mistakes,
      completed: row.status === "completed",
      result: s.result,
      question:
        row.status === "active"
          ? projectQuestion(s.questions[s.queue[s.cursor]])
          : null,
    };
  };

  app.post("/api/quiz-sessions", requireUser, (req, res) => {
    if (!isStudent(req)) fail(403, "Hanya murid yang mengerjakan quiz.");
    const rows = db.prepare("SELECT id, payload FROM question_bank").all();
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
    const max = Math.min(20, rows.length),
      total = 10 + Math.floor(Math.random() * (max - 10 + 1)),
      questions = rows.slice(0, total).map((row) => ({
        ...JSON.parse(row.payload),
        id: row.id,
      })),
      id = newId();
    const state = {
      queue: questions.map((_, i) => i),
      cursor: 0,
      solved: [],
      mistakes: 0,
      answers: [],
      result: null,
      questions,
    };
    db.prepare(
      "INSERT INTO quiz_sessions(id,user_id,status,state,created_at) VALUES(?,?,'active',?,?)",
    ).run(id, req.user.id, JSON.stringify(state), now());
    res.status(201).json({
      id,
      total: questions.length,
      question: (() => {
        const pub = publicQuestion(questions[0]);
        if (questions[0]?.audioUrl) pub.audioUrl = questions[0].audioUrl;
        return pub;
      })(),
    });
  });

  app.get("/api/quiz-sessions/:id", requireUser, (req, res) =>
    res.json(projectSession(getSession(req.user.id, req.params.id))),
  );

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
      const index = s.queue[s.cursor],
        q = s.questions[index],
        correct = gradeAnswer(q, answer);
      s.answers.push({ index, correct });
      if (correct) {
        if (!s.solved.includes(index)) s.solved.push(index);
      } else {
        s.mistakes++;
        s.queue.push(index);
      }
      s.cursor++;
      const done = s.solved.length === s.questions.length;
      if (done)
        s.result = {
          score: s.solved.length,
          total: s.questions.length,
          accuracy: Math.round((s.solved.length / s.questions.length) * 100),
          review: s.questions.map((question, i) => ({
            id: question.id,
            correct: s.answers.find((x) => x.index === i)?.correct === true,
            correctAnswer: answerLabel(question),
            explanation: question.explanation ?? null,
          })),
        };
      db.prepare("UPDATE quiz_sessions SET state=?,status=? WHERE id=?").run(
        JSON.stringify(s),
        done ? "completed" : "active",
        a.id,
      );
      const response = {
        correct,
        correctAnswer: answerLabel(q),
        explanation: q.explanation ?? null,
        solved: s.solved.length,
        total: s.questions.length,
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
