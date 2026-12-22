import { newId, tokenDigest } from "./auth.js";
import { transact } from "./db.js";
import { gradeAnswer, publicQuestion, answerLabel } from "./grading.js";
import { feedbackForUser } from "./feedback.js";
import { personalizedForUser } from "./personalized.js";
import { mediaDirectory, parseMultipart, readRawBody } from "./media.js";
import { parseTabularFile, rowsToObjects } from "./tabular.js";
import { existsSync, unlinkSync } from "node:fs";
import path from "node:path";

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
    description: m.description ?? null,
    curriculum: m.curriculum ?? null,
    mediaId: m.media_id ?? null,
    position: m.position ?? 0,
    completed: Boolean(done),
  });
  app.get("/api/materials", requireUser, staff, (req, res) => {
    const type =
      typeof req.query.type === "string" && req.query.type
        ? req.query.type
        : "";
    const curriculum = Number(req.query.curriculum);
    let rows;
    if (type && [1, 2, 3, 4].includes(curriculum)) {
      rows = db
        .prepare(
          "SELECT * FROM materials WHERE type=? AND curriculum=? ORDER BY position, created_at DESC",
        )
        .all(type, curriculum);
    } else if (type) {
      rows = db
        .prepare(
          "SELECT * FROM materials WHERE type=? ORDER BY position, created_at DESC",
        )
        .all(type);
    } else if ([1, 2, 3, 4].includes(curriculum)) {
      rows = db
        .prepare(
          "SELECT * FROM materials WHERE curriculum=? ORDER BY position, created_at DESC",
        )
        .all(curriculum);
    } else {
      rows = db
        .prepare("SELECT * FROM materials ORDER BY created_at DESC")
        .all();
    }
    res.json({ materials: rows.map((m) => projectMaterial(m)) });
  });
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
  const parseCurriculum = (value) => {
    if (value === undefined || value === null || value === "") return null;
    const curriculum = Number(value);
    if (![1, 2, 3, 4].includes(curriculum)) fail(400, "Kurikulum harus 1–4.");
    return curriculum;
  };
  const validateMaterial = (body) => {
    const { type, title, section, body: text, url, description } = body ?? {};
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
      (typeof url !== "string" || !/^(https?:\/\/|\/api\/media\/)/.test(url))
    )
      fail(400, "Materi video/audio butuh URL http(s) yang valid.");
    const curriculum = parseCurriculum(body?.curriculum);
    if (
      description !== undefined &&
      description !== null &&
      (typeof description !== "string" || description.length > 2000)
    )
      fail(400, "Deskripsi maksimal 2000 karakter.");
    return {
      type,
      title: title.trim(),
      section,
      body: type === "text" ? text : null,
      url: type === "text" ? null : url,
      description:
        typeof description === "string" ? description.trim() || null : null,
      curriculum,
    };
  };
  app.post("/api/materials", requireUser, staff, (req, res) => {
    const data = validateMaterial(req.body);
    const id = newId();
    db.prepare(
      "INSERT INTO materials(id,type,title,section,body,url,created_by,created_at,curriculum,description,position) VALUES(?,?,?,?,?,?,?,?,?,?,0)",
    ).run(
      id,
      data.type,
      data.title,
      data.section,
      data.body,
      data.url,
      req.user.id,
      now(),
      data.curriculum,
      data.description,
    );
    res.status(201).json({
      material: projectMaterial(
        db.prepare("SELECT * FROM materials WHERE id=?").get(id),
      ),
    });
  });
  app.patch("/api/materials/:id", requireUser, staff, (req, res) => {
    const m = db
      .prepare("SELECT * FROM materials WHERE id=?")
      .get(req.params.id);
    if (!m) fail(404, "Materi tidak ditemukan.");
    const payload = req.body ?? {};
    const merged = {
      type: payload.type ?? m.type,
      title: payload.title ?? m.title,
      section: payload.section ?? m.section,
      body: payload.body ?? m.body,
      url: payload.url ?? m.url,
      description:
        payload.description !== undefined
          ? payload.description
          : (m.description ?? null),
      curriculum:
        payload.curriculum !== undefined
          ? payload.curriculum
          : (m.curriculum ?? null),
    };
    const data = validateMaterial(merged);
    db.prepare(
      "UPDATE materials SET type=?,title=?,section=?,body=?,url=?,description=?,curriculum=? WHERE id=?",
    ).run(
      data.type,
      data.title,
      data.section,
      data.body,
      data.url,
      data.description,
      data.curriculum,
      m.id,
    );
    res.json({
      material: projectMaterial(
        db.prepare("SELECT * FROM materials WHERE id=?").get(m.id),
      ),
    });
  });
  app.delete("/api/materials/:id", requireUser, staff, (req, res) => {
    const m = db
      .prepare("SELECT * FROM materials WHERE id=?")
      .get(req.params.id);
    if (!m) fail(404, "Materi tidak ditemukan.");
    const media = m.media_id
      ? db.prepare("SELECT * FROM media_assets WHERE id=?").get(m.media_id)
      : null;
    db.prepare("DELETE FROM materials WHERE id=?").run(m.id);
    if (m.media_id) {
      db.prepare("DELETE FROM media_assets WHERE id=?").run(m.media_id);
      if (media) {
        try {
          const abs = path.join(mediaDirectory(), media.filename);
          if (existsSync(abs)) unlinkSync(abs);
        } catch {
          // File may already be missing; database cleanup still applies.
        }
      }
    }
    res.json({ ok: true });
  });

  app.post(
    "/api/materials/bulk",
    requireUser,
    staff,
    async (req, res, next) => {
      try {
        let rowsRaw;
        let filename = req.body?.filename ?? "";
        if (
          String(req.headers["content-type"] || "")
            .toLowerCase()
            .startsWith("multipart/form-data")
        ) {
          const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(
            req.headers["content-type"],
          );
          if (!boundaryMatch) fail(400, "Boundary upload tidak valid.");
          const buffer = await readRawBody(req, 8 * 1024 * 1024);
          const { fields, files } = parseMultipart(
            buffer,
            boundaryMatch[1] || boundaryMatch[2],
          );
          const file = files.file;
          if (!file || !file.data?.length)
            fail(400, "File impor wajib dipilih.");
          filename = file.filename || filename || "import.csv";
          rowsRaw = parseTabularFile({ filename, content: file.data });
          if (
            fields.format === "csv" &&
            !filename.toLowerCase().endsWith(".csv")
          )
            rowsRaw = parseTabularFile({
              filename: "import.csv",
              content: file.data,
            });
        } else {
          if (typeof req.body?.csv === "string" && req.body.csv.trim()) {
            rowsRaw = parseTabularFile({
              filename: filename || "import.csv",
              content: req.body.csv,
            });
          } else if (typeof req.body?.base64 === "string" && req.body.base64) {
            rowsRaw = parseTabularFile({
              filename: filename || "import.xlsx",
              content: Buffer.from(req.body.base64, "base64"),
            });
          } else fail(400, "Kirim csv atau file CSV/XLSX.");
        }
        const rows = rowsToObjects(rowsRaw);
        const existing = new Set(
          db
            .prepare("SELECT title,type,section FROM materials")
            .all()
            .map(
              (row) =>
                `${row.title.trim().toLowerCase()}|${row.type}|${row.section}`,
            ),
        );
        const seen = new Set();
        const report = [];
        let created = 0;
        let skipped = 0;
        let failed = 0;
        const insert = db.prepare(
          "INSERT INTO materials(id,type,title,section,body,url,created_by,created_at,curriculum,description,position) VALUES(?,?,?,?,?,?,?,?,?,?,0)",
        );
        transact(db, () => {
          rows.forEach((row, index) => {
            const line = index + 2;
            const rawTitle =
              row.title ?? row.judul ?? row.nama ?? row.name ?? "";
            const title = String(rawTitle).trim();
            const rawType = String(row.type ?? row.tipe ?? "text")
              .trim()
              .toLowerCase();
            const typeMap = {
              teks: "text",
              video: "video",
              audio: "audio",
              text: "text",
            };
            const type = typeMap[rawType] ?? rawType;
            const section = String(
              row.section ?? row.mapel ?? row.subject ?? "",
            )
              .trim()
              .toLowerCase();
            const body = String(
              row.body ?? row.isi ?? row.content ?? row.materi ?? "",
            ).trim();
            const url = String(row.url ?? row.link ?? "").trim();
            const description = String(
              row.description ?? row.deskripsi ?? row.ringkasan ?? "",
            ).trim();
            if (description.length > 2000)
              throw new Error("Deskripsi maksimal 2000 karakter.");
            const rawCurriculum =
              row.curriculum ?? row.kurikulum ?? row.curriculum_no ?? "";
            try {
              if (title.length < 2 || title.length > 120)
                throw Object.assign(new Error("Judul harus 2–120 karakter."), {
                  line,
                });
              if (!["text", "video", "audio"].includes(type))
                throw new Error("Tipe harus text/video/audio.");
              if (!SECTIONS.includes(section))
                throw new Error(
                  "Mapel harus listening/structure/written/reading.",
                );
              if (type === "text" && !body)
                throw new Error("Materi teks butuh isi (body).");
              if (type !== "text" && !/^(https?:\/\/|\/api\/media\/)/.test(url))
                throw new Error("Materi video/audio butuh URL valid.");
              const curriculum = parseCurriculum(rawCurriculum);
              const key = `${title.toLowerCase()}|${type}|${section}`;
              if (existing.has(key) || seen.has(key)) {
                skipped += 1;
                report.push({
                  line,
                  title,
                  status: "duplicate",
                  message: "Duplikat, dilewati.",
                });
                return;
              }
              seen.add(key);
              insert.run(
                newId(),
                type,
                title,
                section,
                type === "text" ? body : null,
                type === "text" ? null : url,
                req.user.id,
                now(),
                curriculum,
                description || null,
              );
              created += 1;
              report.push({
                line,
                title,
                status: "created",
                message: "Berhasil.",
              });
            } catch (error) {
              failed += 1;
              report.push({
                line,
                title: title || "(tanpa judul)",
                status: "failed",
                message: error.message,
              });
            }
          });
        });
        res
          .status(201)
          .json({ created, skipped, failed, total: rows.length, report });
      } catch (error) {
        next(error);
      }
    },
  );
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

  // ---------- assignments & cycles ----------
  const validDate = (value) =>
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`));
  const parseDate = (value, label) => {
    if (!validDate(value))
      fail(400, `${label} tidak valid (format YYYY-MM-DD).`);
    return value;
  };
  const nextMonday = (day) => {
    const date = new Date(`${day}T00:00:00.000Z`);
    const weekday = date.getUTCDay();
    date.setUTCDate(date.getUTCDate() + (weekday === 0 ? 1 : 8 - weekday));
    return date.toISOString().slice(0, 10);
  };
  const projectCycle = (row) => {
    const today = wibDay(now());
    const periodEnd =
      row.end_date ||
      (row.day1_date
        ? new Date(
            Date.parse(`${row.day1_date}T00:00:00.000Z`) + 6 * DAY,
          )
            .toISOString()
            .slice(0, 10)
        : null);
    const effectiveStatus =
      row.status === "closed"
        ? "closed"
        : row.day1_date && today < row.day1_date
          ? "upcoming"
          : periodEnd && today > periodEnd
            ? "expired"
            : "active";
    return {
      ...row,
      name: row.label ?? `Cycle ${row.day1_date}`,
      endDate: row.end_date ?? null,
      periodEndDate: periodEnd,
      effectiveStatus,
      ownerId: row.owner_id ?? null,
    };
  };
  const canManageCycle = (req, cycle) => {
    const role = req.user.role ?? "murid";
    if (role === "admin") return true;
    if (role !== "guru") return false;
    if (cycle.owner_id && cycle.owner_id !== req.user.id) return false;
    return true;
  };
  const cycleEndDate = (cycle) => {
    if (!cycle) return null;
    if (cycle.end_date) return cycle.end_date;
    if (!cycle.day1_date) return null;
    const start = Date.parse(`${cycle.day1_date}T00:00:00.000Z`);
    if (Number.isNaN(start)) return null;
    return new Date(start + 6 * DAY).toISOString().slice(0, 10);
  };
  const isCycleFinished = (cycle, today) =>
    cycle?.status === "closed" ||
    Boolean(cycleEndDate(cycle) && today > cycleEndDate(cycle));
  const enrollStudent = ({ cycle, userId, teacherId, actor }) => {
    if (cycle.status && cycle.status !== "active")
      fail(409, "Cycle sudah ditutup untuk enrollment baru.", "CYCLE_CLOSED");
    if (isCycleFinished(cycle, wibDay(now())))
      fail(
        409,
        "Periode cycle sudah berakhir. Pilih atau buat cycle baru untuk mendaftarkan murid.",
        "CYCLE_FINISHED",
      );
    const user = db.prepare("SELECT * FROM users WHERE id=?").get(userId);
    if (!user) fail(404, "Murid tidak ditemukan.");
    if ((user.role ?? "murid") !== "murid")
      fail(400, "Hanya akun murid yang dapat didaftarkan ke cycle.");
    const existing = activeEnrollment(userId);
    if (existing) {
      const oldCycle = db
        .prepare("SELECT * FROM cycles WHERE id=?")
        .get(existing.cycle_id);
      const finished = isCycleFinished(oldCycle, wibDay(now()));
      if (!finished)
        fail(
          409,
          "Murid sudah terdaftar di cycle aktif. Selesaikan/tutup cycle lamanya terlebih dahulu.",
          "ALREADY_ENROLLED",
        );
      db.prepare("UPDATE enrollments SET status='completed' WHERE id=?").run(
        existing.id,
      );
    }
    let teacher = teacherId ?? null;
    if ((actor.role ?? "murid") === "guru") {
      teacher = actor.id;
    } else if (teacher !== null) {
      const teacherRow = db
        .prepare("SELECT * FROM users WHERE id=?")
        .get(teacher);
      if (!teacherRow || (teacherRow.role ?? "murid") !== "guru")
        fail(400, "Guru tidak ditemukan.");
    }
    const id = newId();
    db.prepare(
      "INSERT INTO enrollments(id,user_id,cycle_id,teacher_id,day1_date,status,created_at) VALUES(?,?,?,?,?, 'active', ?)",
    ).run(id, userId, cycle.id, teacher, cycle.day1_date, now());
    return db.prepare("SELECT * FROM enrollments WHERE id=?").get(id);
  };

  app.get("/api/cycles", requireUser, staff, (req, res) => {
    const role = req.user.role ?? "murid";
    const rows =
      role === "guru"
        ? db
            .prepare(
              "SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.cycle_id=c.id AND e.status='active') AS students FROM cycles c WHERE c.owner_id=? OR c.owner_id IS NULL OR EXISTS(SELECT 1 FROM enrollments e2 WHERE e2.cycle_id=c.id AND e2.teacher_id=?) ORDER BY c.day1_date DESC",
            )
            .all(req.user.id, req.user.id)
        : db
            .prepare(
              "SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.cycle_id=c.id AND e.status='active') AS students FROM cycles c ORDER BY c.day1_date DESC",
            )
            .all();
    res.json({ cycles: rows.map(projectCycle) });
  });

  app.post("/api/cycles", requireUser, staff, (req, res) => {
    const body = req.body ?? {};
    const name =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim().slice(0, 120)
        : null;
    const day1 = parseDate(
      body.day1Date || body.startDate || nextMonday(wibDay(now())),
      "Tanggal mulai",
    );
    const endDate =
      body.endDate !== undefined && body.endDate !== null && body.endDate !== ""
        ? parseDate(body.endDate, "Tanggal selesai")
        : new Date(Date.parse(`${day1}T00:00:00.000Z`) + 6 * DAY)
            .toISOString()
            .slice(0, 10);
    if (endDate < day1) fail(400, "Tanggal selesai harus setelah mulai.");
    let cycle;
    transact(db, () => {
      const existing = db
        .prepare("SELECT * FROM cycles WHERE day1_date=?")
        .get(day1);
      if (existing) {
        if (!canManageCycle(req, existing))
          fail(403, "Cycle ini bukan milikmu.", "FORBIDDEN");
        db.prepare(
          "UPDATE cycles SET label=?, end_date=?, owner_id=COALESCE(owner_id, ?) WHERE id=?",
        ).run(
          name ?? existing.label,
          endDate,
          req.user.role === "guru" ? req.user.id : null,
          existing.id,
        );
        cycle = db.prepare("SELECT * FROM cycles WHERE id=?").get(existing.id);
      } else {
        const id = newId();
        db.prepare(
          "INSERT INTO cycles(id,day1_date,label,status,created_at,end_date,owner_id) VALUES(?,?,?,'active',?,?,?)",
        ).run(
          id,
          day1,
          name ?? `Cycle ${day1}`,
          now(),
          endDate,
          req.user.role === "guru" ? req.user.id : null,
        );
        cycle = db.prepare("SELECT * FROM cycles WHERE id=?").get(id);
      }
    });
    const enrolled = [];
    const skipped = [];
    if (Array.isArray(body.studentIds)) {
      for (const rawId of body.studentIds) {
        if (typeof rawId !== "string" || !rawId) continue;
        try {
          const enrollment = transact(db, () =>
            enrollStudent({
              cycle,
              userId: rawId,
              teacherId: body.teacherId ?? null,
              actor: req.user,
            }),
          );
          enrolled.push(enrollment.user_id);
        } catch (error) {
          skipped.push({ userId: rawId, reason: error.message });
        }
      }
    }
    res.status(201).json({
      cycle: projectCycle(cycle),
      enrolledCount: enrolled.length,
      skipped,
    });
  });

  app.patch("/api/cycles/:id", requireUser, staff, (req, res) => {
    const cycle = db
      .prepare("SELECT * FROM cycles WHERE id=?")
      .get(req.params.id);
    if (!cycle) fail(404, "Cycle tidak ditemukan.");
    if (!canManageCycle(req, cycle))
      fail(403, "Cycle ini bukan milikmu.", "FORBIDDEN");
    const body = req.body ?? {};
    const name =
      body.name !== undefined
        ? String(body.name).trim().slice(0, 120) || cycle.label
        : cycle.label;
    const endDate =
      body.endDate !== undefined && body.endDate !== null && body.endDate !== ""
        ? parseDate(body.endDate, "Tanggal selesai")
        : cycle.end_date;
    if (endDate && endDate < cycle.day1_date)
      fail(400, "Tanggal selesai harus setelah mulai.");
    const status =
      body.status !== undefined ? body.status : (cycle.status ?? "active");
    if (!["active", "closed"].includes(status))
      fail(400, "Status cycle tidak valid.");
    db.prepare(
      "UPDATE cycles SET label=?, end_date=?, status=? WHERE id=?",
    ).run(name, endDate, status, cycle.id);
    res.json({
      cycle: projectCycle(
        db.prepare("SELECT * FROM cycles WHERE id=?").get(cycle.id),
      ),
    });
  });

  app.post("/api/cycles/:id/enroll", requireUser, staff, (req, res) => {
    const cycle = db
      .prepare("SELECT * FROM cycles WHERE id=?")
      .get(req.params.id);
    if (!cycle) fail(404, "Cycle tidak ditemukan.");
    if (!canManageCycle(req, cycle))
      fail(403, "Cycle ini bukan milikmu.", "FORBIDDEN");
    const { userId, teacherId } = req.body ?? {};
    if (typeof userId !== "string" || !userId)
      fail(400, "Murid wajib dipilih.");
    const enrollment = transact(db, () =>
      enrollStudent({
        cycle,
        userId,
        teacherId: teacherId ?? null,
        actor: req.user,
      }),
    );
    res.status(201).json({ enrollment });
  });

  app.get("/api/cycles/:id/students", requireUser, staff, (req, res) => {
    const cycle = db
      .prepare("SELECT * FROM cycles WHERE id=?")
      .get(req.params.id);
    if (!cycle) fail(404, "Cycle tidak ditemukan.");
    if (!canManageCycle(req, cycle))
      fail(403, "Cycle ini bukan milikmu.", "FORBIDDEN");
    const rows = db
      .prepare(
        "SELECT e.*, u.name, u.email, u.avatar_id FROM enrollments e JOIN users u ON u.id=e.user_id WHERE e.cycle_id=? AND e.status='active' ORDER BY e.created_at",
      )
      .all(cycle.id);
    res.json({
      cycle: projectCycle(cycle),
      students: rows.map((row) => {
        const done = db
          .prepare(
            "SELECT COUNT(*) AS n FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? AND node<>'roblox'",
          )
          .get(row.user_id, cycle.id).n;
        return {
          enrollmentId: row.id,
          userId: row.user_id,
          name: row.name,
          email: row.email,
          avatarId: row.avatar_id ?? null,
          teacherId: row.teacher_id ?? null,
          day1Date: row.day1_date,
          completedCurricula: done,
        };
      }),
    });
  });

  app.get("/api/assignments", requireUser, staff, (req, res) => {
    const rows = req.query.cycleId
      ? db
          .prepare(
            "SELECT * FROM assignments WHERE cycle_id=? ORDER BY day, curriculum, position, created_at",
          )
          .all(req.query.cycleId)
      : db.prepare("SELECT * FROM assignments ORDER BY created_at DESC").all();
    res.json({ assignments: rows });
  });
  app.post("/api/assignments", requireUser, staff, (req, res) => {
    const { cycleId, day, kind, refId, userId, curriculum, position } =
      req.body ?? {};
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
    let curriculumValue = null;
    if (curriculum !== undefined && curriculum !== null && curriculum !== "") {
      curriculumValue = Number(curriculum);
      if (![1, 2, 3, 4].includes(curriculumValue))
        fail(400, "Kurikulum harus 1–4.");
    }
    const pos = Number.isSafeInteger(position) ? position : 0;
    const id = newId();
    db.prepare(
      "INSERT INTO assignments(id,cycle_id,day,kind,ref_id,user_id,created_by,created_at,curriculum,position) VALUES(?,?,?,?,?,?,?,?,?,?)",
    ).run(
      id,
      cycleId,
      day,
      kind,
      refId,
      userId ?? null,
      req.user.id,
      now(),
      curriculumValue,
      pos,
    );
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
  app.get("/api/students", requireUser, staff, (req, res) => {
    const rows = db
      .prepare(
        "SELECT id, name, email, avatar_id FROM users WHERE role='murid' ORDER BY name COLLATE NOCASE",
      )
      .all();
    const active = db
      .prepare(
        "SELECT user_id, cycle_id, teacher_id FROM enrollments WHERE status='active'",
      )
      .all();
    const byUser = new Map(active.map((e) => [e.user_id, e]));
    res.json({
      students: rows.map((row) => ({
        userId: row.id,
        name: row.name,
        email: row.email,
        avatarId: row.avatar_id ?? null,
        cycleId: byUser.get(row.id)?.cycle_id ?? null,
        teacherId: byUser.get(row.id)?.teacher_id ?? null,
      })),
    });
  });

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
      const nodeRows = db
        .prepare(
          "SELECT day, node FROM blueprint_node_progress WHERE user_id=? AND cycle_id=? ORDER BY day, node",
        )
        .all(e.user_id, e.cycle_id);
      const nodeProgress = {};
      for (const row of nodeRows) {
        nodeProgress[row.day] = nodeProgress[row.day] || {};
        nodeProgress[row.day][row.node] = true;
      }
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
        feedback: feedbackForUser(db, e.user_id),
        personalized: personalizedForUser(db, e.user_id, e.cycle_id),
        nodeProgress,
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
