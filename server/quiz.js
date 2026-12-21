import { readFileSync, existsSync } from "node:fs";
import { randomInt } from "node:crypto";
import { examCourses } from "./catalog.js";
import { newId } from "./auth.js";
import { transact } from "./db.js";
import { enrichUser, DEFAULT_AVATAR_ID } from "./profiles.js";
import { studyDay } from "./learning.js";

const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function loadBuiltinDecks() {
  const decks = [];
  const jsonPath = new URL(
    "../content/quiz/builtin-decks.json",
    import.meta.url,
  );
  if (existsSync(jsonPath)) {
    const parsed = JSON.parse(readFileSync(jsonPath, "utf8"));
    for (const d of parsed) {
      decks.push({
        id: d.id,
        title: d.title,
        description: d.description || "",
        category: d.category || "English",
        difficulty: d.difficulty || "Campuran",
        color: d.color || "#2563eb",
        timeLimit: Number(d.timeLimit) || 25,
        source: "osee-quiz",
        isBuiltin: true,
        createdBy: null,
        questions: d.questions.map((q, idx) => ({
          id: q.id || `${d.id}-q${idx + 1}`,
          question: String(q.question || "").trim(),
          options: q.options.map((o) => String(o)),
          correctIndex: Number(q.correctIndex),
          pronounce: String(q.pronounce || q.question || "").trim(),
          phonetic: String(q.phonetic || "").trim(),
          explanation: String(q.explanation || "").trim(),
          exampleSentence: String(q.exampleSentence || "").trim(),
          passage: "",
        })),
      });
    }
  }

  // Also synthesize playable 10-20 question quiz decks from Sinau's original exam packs
  const colorMap = {
    itp: "#1699cf",
    ibt: "#7c3aed",
    toeic: "#0891b2",
    ielts: "#16a34a",
  };
  const catMap = {
    itp: "TOEFL ITP",
    ibt: "TOEFL iBT",
    toeic: "TOEIC",
    ielts: "IELTS",
  };

  for (const c of examCourses) {
    if (c.availability !== "preview") continue;
    const choiceQs = [];
    for (const l of c.lessons) {
      for (const q of l.questions) {
        if (
          q.kind !== "choice" ||
          q.audio ||
          !Array.isArray(q.options) ||
          q.options.length < 2 ||
          !Array.isArray(q.accepted) ||
          !q.accepted.length
        ) {
          continue;
        }
        const correctIndex = q.options.findIndex(
          (opt) =>
            opt.trim().toLowerCase() === q.accepted[0].trim().toLowerCase(),
        );
        if (correctIndex === -1) continue;
        const passage = (q.stimuli || [])
          .map((s) => `${s.title ? `[${s.title}] ` : ""}${s.body || ""}`.trim())
          .filter(Boolean)
          .join("\n\n");
        choiceQs.push({
          id: `luma-${q.id}`,
          question: q.source ? `${q.prompt}: ${q.source}` : q.prompt,
          options: q.options.map((o) => String(o)),
          correctIndex,
          pronounce: q.source || q.prompt,
          phonetic: "",
          explanation:
            q.explanation || "Perhatikan konteks dan struktur kalimat.",
          exampleSentence: "",
          passage,
        });
      }
    }
    if (choiceQs.length >= 10) {
      decks.push({
        id: `luma-pack-${c.id}`,
        title: `Bank Sinau · ${c.name}`,
        description: `Soal pilihan ganda orisinal dari jalur ${c.name} (acak 10–20 soal per sesi).`,
        category: catMap[c.family] || "Exam Prep",
        difficulty: "Exam Prep",
        color: colorMap[c.family] || "#4aa729",
        timeLimit: 25,
        source: "luma-pack",
        isBuiltin: true,
        createdBy: null,
        questions: choiceQs,
      });
    }
  }

  return decks;
}

const BUILTIN_DECKS = loadBuiltinDecks();

function cleanQuestionInput(raw, idx) {
  if (!raw || typeof raw !== "object") {
    fail(400, `Soal #${idx + 1} tidak valid.`);
  }
  const question = String(raw.question ?? raw.pertanyaan ?? "").trim();
  if (question.length < 3 || question.length > 600) {
    fail(400, `Teks soal #${idx + 1} harus 3–600 karakter.`);
  }
  const rawOptions = Array.isArray(raw.options) ? raw.options : [];
  const options = rawOptions
    .map((o) => String(o ?? "").trim())
    .filter((o) => o.length > 0);
  if (options.length < 2 || options.length > 4) {
    fail(400, `Soal #${idx + 1} harus memiliki 2–4 pilihan jawaban.`);
  }
  let correctIndex = Number(raw.correctIndex);
  if (!Number.isInteger(correctIndex)) {
    const letter = String(raw.answer ?? raw.kunci ?? "")
      .trim()
      .toUpperCase();
    const map = { A: 0, B: 1, C: 2, D: 3 };
    if (letter in map) correctIndex = map[letter];
  }
  if (
    !Number.isInteger(correctIndex) ||
    correctIndex < 0 ||
    correctIndex >= options.length
  ) {
    fail(400, `Kunci jawaban soal #${idx + 1} tidak valid.`);
  }
  return {
    id: `cq-${newId().slice(0, 8)}-${idx + 1}`,
    question,
    options,
    correctIndex,
    pronounce:
      String(raw.pronounce ?? "")
        .trim()
        .slice(0, 300) || question.slice(0, 300),
    phonetic: String(raw.phonetic ?? "")
      .trim()
      .slice(0, 120),
    explanation: String(raw.explanation ?? raw.penjelasan ?? "")
      .trim()
      .slice(0, 600),
    exampleSentence: String(raw.exampleSentence ?? "")
      .trim()
      .slice(0, 300),
    passage: String(raw.passage ?? "")
      .trim()
      .slice(0, 1200),
  };
}

function publicDeckSummary(d) {
  return {
    id: d.id,
    title: d.title,
    description: d.description,
    category: d.category,
    difficulty: d.difficulty,
    color: d.color,
    timeLimit: d.timeLimit,
    questionCount: d.questions.length,
    recommendedCount: Math.min(
      d.questions.length,
      Math.max(10, Math.min(15, d.questions.length)),
    ),
    source: d.source,
    isBuiltin: Boolean(d.isBuiltin),
    createdBy: d.createdBy || null,
  };
}

function publicQuizQuestion(q, index, total, eliminated = []) {
  return {
    index,
    total,
    id: q.id,
    question: q.question,
    options: q.options,
    pronounce: q.pronounce || "",
    phonetic: q.phonetic || "",
    passage: q.passage || "",
    eliminatedIndices: eliminated,
  };
}

function projectQuizSession(row) {
  const s = JSON.parse(row.state_json);
  const completed = row.status === "completed";
  const currentQ =
    !completed && s.questions[s.cursor]
      ? publicQuizQuestion(
          s.questions[s.cursor],
          s.cursor,
          s.questions.length,
          s.eliminatedStep === s.cursor ? s.eliminatedIndices || [] : [],
        )
      : null;
  return {
    id: row.id,
    deckId: row.deck_id,
    deckTitle: s.deckTitle,
    category: s.category,
    roomCode: row.room_code || null,
    timeLimitSec: s.timeLimitSec,
    status: row.status,
    completed,
    step: s.cursor,
    total: s.questions.length,
    score: row.score,
    correctCount: row.correct_count,
    accuracy:
      s.questions.length > 0
        ? Math.round((row.correct_count / s.questions.length) * 100)
        : 0,
    streak: s.streak,
    maxStreak: row.max_streak,
    xpAwarded: s.xpAwarded || 0,
    powerups: s.powerups,
    doubleActive: s.doubleStep === s.cursor,
    question: currentQ,
    review: completed ? s.history : [],
  };
}

export function installQuiz({ app, db, now, requireUser }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS quiz_decks(
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Custom',
      difficulty TEXT NOT NULL DEFAULT 'Campuran',
      color TEXT NOT NULL DEFAULT '#2563eb',
      time_limit_sec INTEGER NOT NULL DEFAULT 25,
      questions_json TEXT NOT NULL,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS quiz_sessions(
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      deck_id TEXT NOT NULL,
      room_code TEXT,
      state_json TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      total_questions INTEGER NOT NULL DEFAULT 0,
      max_streak INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed')),
      created_at INTEGER NOT NULL,
      completed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS quiz_sessions_user ON quiz_sessions(user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS quiz_rooms(
      code TEXT PRIMARY KEY,
      host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      deck_id TEXT NOT NULL,
      deck_title TEXT NOT NULL,
      category TEXT NOT NULL,
      time_limit_sec INTEGER NOT NULL DEFAULT 25,
      questions_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS quiz_room_participants(
      room_code TEXT NOT NULL REFERENCES quiz_rooms(code) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      display_name TEXT NOT NULL,
      avatar_id TEXT NOT NULL DEFAULT 'kura-kura',
      role TEXT NOT NULL DEFAULT 'student',
      session_id TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      answered_count INTEGER NOT NULL DEFAULT 0,
      max_streak INTEGER NOT NULL DEFAULT 0,
      finished INTEGER NOT NULL DEFAULT 0,
      joined_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(room_code, user_id)
    );
  `);

  const listCustomDecks = () =>
    db
      .prepare("SELECT * FROM quiz_decks ORDER BY updated_at DESC")
      .all()
      .map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        category: r.category,
        difficulty: r.difficulty,
        color: r.color,
        timeLimit: r.time_limit_sec,
        source: "custom",
        isBuiltin: false,
        createdBy: r.created_by,
        questions: JSON.parse(r.questions_json),
      }));

  const findDeck = (id) => {
    const builtin = BUILTIN_DECKS.find((d) => d.id === id);
    if (builtin) return builtin;
    const row = db.prepare("SELECT * FROM quiz_decks WHERE id=?").get(id);
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      difficulty: row.difficulty,
      color: row.color,
      timeLimit: row.time_limit_sec,
      source: "custom",
      isBuiltin: false,
      createdBy: row.created_by,
      questions: JSON.parse(row.questions_json),
    };
  };

  const requireTeacher = (req) => {
    const u = enrichUser(db, req.user);
    if (u.role !== "teacher") {
      fail(
        403,
        "Hanya akun Guru yang dapat membuat atau mengimpor bank soal kuis.",
      );
    }
    return u;
  };

  const sampleQuestions = (deck, requestedCount) => {
    const total = deck.questions.length;
    if (total === 0) fail(400, "Deck kuis belum memiliki soal.");
    const desired = Number(requestedCount) || 15;
    let count;
    if (total >= 10) {
      count = Math.min(total, Math.max(10, Math.min(20, Math.round(desired))));
    } else {
      count = total;
    }
    return shuffle(deck.questions).slice(0, count);
  };

  // List available decks + user's recent quiz history
  app.get("/api/quizzes/decks", requireUser, (req, res) => {
    const allDecks = [...listCustomDecks(), ...BUILTIN_DECKS];
    const recent = db
      .prepare(
        `SELECT id, deck_id, room_code, score, correct_count, total_questions, max_streak, status, created_at, completed_at, state_json
         FROM quiz_sessions WHERE user_id=? ORDER BY created_at DESC LIMIT 8`,
      )
      .all(req.user.id)
      .map((r) => {
        const s = JSON.parse(r.state_json);
        return {
          id: r.id,
          deckId: r.deck_id,
          deckTitle: s.deckTitle,
          category: s.category,
          roomCode: r.room_code || null,
          score: r.score,
          correctCount: r.correct_count,
          totalQuestions: r.total_questions,
          accuracy:
            r.total_questions > 0
              ? Math.round((r.correct_count / r.total_questions) * 100)
              : 0,
          maxStreak: r.max_streak,
          status: r.status,
          createdAt: r.created_at,
          completedAt: r.completed_at,
        };
      });
    res.json({
      decks: allDecks.map(publicDeckSummary),
      recentSessions: recent,
    });
  });

  // Create custom quiz deck / import Om Leo's bank soal (Teacher only)
  app.post("/api/quizzes/decks", requireUser, (req, res) => {
    const teacher = requireTeacher(req);
    const {
      title,
      description = "",
      category = "Bank Soal Guru",
      difficulty = "Campuran",
      color = "#2563eb",
      timeLimit = 25,
      questions,
    } = req.body ?? {};

    if (
      typeof title !== "string" ||
      title.trim().length < 3 ||
      title.trim().length > 100
    ) {
      fail(400, "Judul bank soal harus 3–100 karakter.");
    }
    if (
      !Array.isArray(questions) ||
      questions.length < 1 ||
      questions.length > 200
    ) {
      fail(400, "Masukkan 1 sampai 200 soal dalam satu bank soal.");
    }
    const cleaned = questions.map((q, i) => cleanQuestionInput(q, i));
    const safeTime = Math.max(
      10,
      Math.min(90, Math.round(Number(timeLimit) || 25)),
    );
    const safeColor = /^#[0-9a-fA-F]{6}$/.test(String(color))
      ? String(color)
      : "#2563eb";
    const id = `custom-${newId().slice(0, 10)}`;
    const ts = now();

    db.prepare(
      `INSERT INTO quiz_decks(id, title, description, category, difficulty, color, time_limit_sec, questions_json, created_by, created_at, updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      title.trim(),
      String(description || "")
        .trim()
        .slice(0, 240),
      String(category || "Bank Soal Guru")
        .trim()
        .slice(0, 40) || "Bank Soal Guru",
      String(difficulty || "Campuran")
        .trim()
        .slice(0, 30) || "Campuran",
      safeColor,
      safeTime,
      JSON.stringify(cleaned),
      teacher.id,
      ts,
      ts,
    );

    res.status(201).json({ deck: publicDeckSummary(findDeck(id)) });
  });

  // Append questions to teacher's own custom deck
  app.post("/api/quizzes/decks/:id/append", requireUser, (req, res) => {
    const teacher = requireTeacher(req);
    const row = db
      .prepare("SELECT * FROM quiz_decks WHERE id=?")
      .get(req.params.id);
    if (!row) fail(404, "Bank soal kustom tidak ditemukan.");
    if (row.created_by !== teacher.id) {
      fail(403, "Kamu hanya bisa mengubah bank soal buatanmu sendiri.");
    }
    const { questions } = req.body ?? {};
    if (
      !Array.isArray(questions) ||
      questions.length < 1 ||
      questions.length > 200
    ) {
      fail(400, "Masukkan 1–200 soal untuk ditambahkan.");
    }
    const existing = JSON.parse(row.questions_json);
    const cleaned = questions.map((q, i) => cleanQuestionInput(q, i));
    const combined = [...existing, ...cleaned].slice(0, 400);
    db.prepare(
      "UPDATE quiz_decks SET questions_json=?, updated_at=? WHERE id=?",
    ).run(JSON.stringify(combined), now(), row.id);
    res.json({ deck: publicDeckSummary(findDeck(row.id)) });
  });

  // Delete teacher's own custom deck
  app.delete("/api/quizzes/decks/:id", requireUser, (req, res) => {
    const teacher = requireTeacher(req);
    const row = db
      .prepare("SELECT * FROM quiz_decks WHERE id=?")
      .get(req.params.id);
    if (!row) fail(404, "Bank soal kustom tidak ditemukan.");
    if (row.created_by !== teacher.id) {
      fail(403, "Kamu hanya bisa menghapus bank soal buatanmu sendiri.");
    }
    db.prepare("DELETE FROM quiz_decks WHERE id=?").run(row.id);
    res.json({ ok: true });
  });

  // Export deck JSON (Teacher only, useful as template for importing Om Leo's bank soal)
  app.get("/api/quizzes/decks/:id/export", requireUser, (req, res) => {
    requireTeacher(req);
    const deck = findDeck(req.params.id);
    if (!deck) fail(404, "Bank soal tidak ditemukan.");
    res.json({
      title: deck.title,
      description: deck.description,
      category: deck.category,
      difficulty: deck.difficulty,
      timeLimit: deck.timeLimit,
      questions: deck.questions,
    });
  });

  // Start a solo quiz session (10-20 questions per session)
  app.post("/api/quizzes/sessions", requireUser, (req, res) => {
    const { deckId, questionCount = 15, timeLimitSec } = req.body ?? {};
    const deck = findDeck(deckId);
    if (!deck) fail(404, "Materi kuis tidak ditemukan.");

    const picked = sampleQuestions(deck, questionCount);
    const safeTime = Math.max(
      10,
      Math.min(90, Math.round(Number(timeLimitSec) || deck.timeLimit || 25)),
    );
    const id = newId();
    const ts = now();
    const state = {
      deckTitle: deck.title,
      category: deck.category,
      timeLimitSec: safeTime,
      questions: picked,
      cursor: 0,
      streak: 0,
      powerups: { fifty: true, freeze: true, double: true },
      doubleStep: -1,
      eliminatedStep: -1,
      eliminatedIndices: [],
      history: [],
      xpAwarded: 0,
    };

    db.prepare(
      `INSERT INTO quiz_sessions(id, user_id, deck_id, room_code, state_json, score, correct_count, total_questions, max_streak, status, created_at, completed_at)
       VALUES(?,?,?,?,?,0,0,?,0,'active',?,NULL)`,
    ).run(
      id,
      req.user.id,
      deck.id,
      null,
      JSON.stringify(state),
      picked.length,
      ts,
    );

    const row = db.prepare("SELECT * FROM quiz_sessions WHERE id=?").get(id);
    res.status(201).json({ session: projectQuizSession(row) });
  });

  app.get("/api/quizzes/sessions/:id", requireUser, (req, res) => {
    const row = db
      .prepare("SELECT * FROM quiz_sessions WHERE id=? AND user_id=?")
      .get(req.params.id, req.user.id);
    if (!row) fail(404, "Sesi kuis tidak ditemukan.");
    res.json({ session: projectQuizSession(row) });
  });

  // Activate a gamified power-up (50:50, Time Freeze, 2x Boost)
  app.post("/api/quizzes/sessions/:id/powerup", requireUser, (req, res) => {
    const { type } = req.body ?? {};
    if (!["fifty", "freeze", "double"].includes(type)) {
      fail(400, "Jenis power-up tidak valid.");
    }
    const result = transact(db, () => {
      const row = db
        .prepare("SELECT * FROM quiz_sessions WHERE id=? AND user_id=?")
        .get(req.params.id, req.user.id);
      if (!row) fail(404, "Sesi kuis tidak ditemukan.");
      if (row.status !== "active") fail(409, "Sesi kuis sudah selesai.");
      const s = JSON.parse(row.state_json);
      if (!s.powerups[type])
        fail(409, "Power-up ini sudah dipakai di sesi ini.");
      const q = s.questions[s.cursor];
      if (!q) fail(409, "Tidak ada soal aktif.");

      s.powerups[type] = false;
      let payload = { type };
      if (type === "fifty") {
        const wrongs = q.options
          .map((_, idx) => idx)
          .filter((idx) => idx !== q.correctIndex);
        const eliminated = shuffle(wrongs).slice(
          0,
          Math.min(2, Math.max(1, wrongs.length - 1)),
        );
        s.eliminatedStep = s.cursor;
        s.eliminatedIndices = eliminated;
        payload.eliminatedIndices = eliminated;
      } else if (type === "freeze") {
        payload.bonusSeconds = 8;
      } else if (type === "double") {
        s.doubleStep = s.cursor;
        payload.doubleActive = true;
      }

      db.prepare("UPDATE quiz_sessions SET state_json=? WHERE id=?").run(
        JSON.stringify(s),
        row.id,
      );
      const updated = db
        .prepare("SELECT * FROM quiz_sessions WHERE id=?")
        .get(row.id);
      return { ...payload, session: projectQuizSession(updated) };
    });
    res.json(result);
  });

  // Submit answer for current quiz question (server-authoritative grading)
  app.post("/api/quizzes/sessions/:id/answer", requireUser, (req, res) => {
    const {
      step,
      choiceIndex,
      elapsedMs = 0,
      timedOut = false,
    } = req.body ?? {};
    if (!Number.isInteger(step) || step < 0) {
      fail(400, "Langkah soal tidak valid.");
    }

    const result = transact(db, () => {
      const row = db
        .prepare("SELECT * FROM quiz_sessions WHERE id=? AND user_id=?")
        .get(req.params.id, req.user.id);
      if (!row) fail(404, "Sesi kuis tidak ditemukan.");
      if (row.status !== "active") fail(409, "Sesi kuis sudah selesai.");

      const s = JSON.parse(row.state_json);
      if (step !== s.cursor) {
        fail(409, "Urutan soal tidak sinkron. Muat ulang sesi.");
      }
      const q = s.questions[s.cursor];
      if (!q) fail(409, "Soal tidak ditemukan.");

      const chosen = timedOut ? -1 : Number(choiceIndex);
      if (
        !timedOut &&
        (!Number.isInteger(chosen) || chosen < 0 || chosen >= q.options.length)
      ) {
        fail(400, "Pilihan jawaban tidak valid.");
      }

      const correct = !timedOut && chosen === q.correctIndex;
      let pointsEarned = 0;
      if (correct) {
        s.streak += 1;
        const limitMs = (s.timeLimitSec || 25) * 1000;
        const clampedElapsed = Math.max(
          0,
          Math.min(limitMs, Number(elapsedMs) || 0),
        );
        const speedRatio = Math.max(0, 1 - clampedElapsed / limitMs);
        const speedBonus = Math.round(speedRatio * 50);
        const streakBonus = Math.min(50, Math.max(0, s.streak - 1) * 10);
        pointsEarned = 100 + speedBonus + streakBonus;
        if (s.doubleStep === s.cursor) {
          pointsEarned *= 2;
        }
      } else {
        s.streak = 0;
      }

      const newScore = row.score + pointsEarned;
      const newCorrect = row.correct_count + (correct ? 1 : 0);
      const newMaxStreak = Math.max(row.max_streak, s.streak);

      s.history.push({
        index: s.cursor,
        question: q.question,
        options: q.options,
        chosenIndex: chosen,
        correctIndex: q.correctIndex,
        correct,
        timedOut: Boolean(timedOut),
        pointsEarned,
        explanation: q.explanation,
        exampleSentence: q.exampleSentence,
      });

      s.cursor += 1;
      const completed = s.cursor >= s.questions.length;
      const ts = now();
      let xpAwarded = 0;

      if (completed) {
        xpAwarded = Math.max(
          5,
          Math.min(
            30,
            Math.round((newCorrect / Math.max(1, s.questions.length)) * 20) + 5,
          ),
        );
        s.xpAwarded = xpAwarded;
        const day = studyDay(ts);
        db.prepare("UPDATE users SET xp = xp + ? WHERE id=?").run(
          xpAwarded,
          req.user.id,
        );
        db.prepare(
          `INSERT INTO daily_activity(user_id, day, xp, sessions) VALUES(?,?,?,1)
           ON CONFLICT(user_id, day) DO UPDATE SET xp = xp + excluded.xp, sessions = sessions + 1`,
        ).run(req.user.id, day, xpAwarded);
      }

      db.prepare(
        `UPDATE quiz_sessions
         SET state_json=?, score=?, correct_count=?, max_streak=?, status=?, completed_at=?
         WHERE id=?`,
      ).run(
        JSON.stringify(s),
        newScore,
        newCorrect,
        newMaxStreak,
        completed ? "completed" : "active",
        completed ? ts : null,
        row.id,
      );

      if (row.room_code) {
        db.prepare(
          `UPDATE quiz_room_participants
           SET score=?, correct_count=?, answered_count=?, max_streak=?, finished=?, updated_at=?
           WHERE room_code=? AND user_id=?`,
        ).run(
          newScore,
          newCorrect,
          s.cursor,
          newMaxStreak,
          completed ? 1 : 0,
          ts,
          row.room_code,
          req.user.id,
        );
      }

      const updated = db
        .prepare("SELECT * FROM quiz_sessions WHERE id=?")
        .get(row.id);
      return {
        correct,
        timedOut: Boolean(timedOut),
        correctIndex: q.correctIndex,
        correctAnswer: q.options[q.correctIndex],
        explanation: q.explanation,
        exampleSentence: q.exampleSentence,
        pointsEarned,
        streak: s.streak,
        xpAwarded,
        completed,
        session: projectQuizSession(updated),
      };
    });

    res.json(result);
  });

  // --- LIVE PIN ROOMS (Multiplayer / Class Party) ---
  app.post("/api/quizzes/rooms", requireUser, (req, res) => {
    const { deckId, questionCount = 15, timeLimitSec } = req.body ?? {};
    const deck = findDeck(deckId);
    if (!deck) fail(404, "Materi kuis tidak ditemukan.");
    const picked = sampleQuestions(deck, questionCount);
    const safeTime = Math.max(
      10,
      Math.min(90, Math.round(Number(timeLimitSec) || deck.timeLimit || 25)),
    );

    let code = "";
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = String(randomInt(100000, 999999));
      if (!db.prepare("SELECT 1 FROM quiz_rooms WHERE code=?").get(candidate)) {
        code = candidate;
        break;
      }
    }
    if (!code) fail(500, "Gagal membuat PIN room.");

    const ts = now();
    db.prepare(
      `INSERT INTO quiz_rooms(code, host_user_id, deck_id, deck_title, category, time_limit_sec, questions_json, status, created_at, updated_at)
       VALUES(?,?,?,?,?,?,?,'open',?,?)`,
    ).run(
      code,
      req.user.id,
      deck.id,
      deck.title,
      deck.category,
      safeTime,
      JSON.stringify(picked),
      ts,
      ts,
    );

    res.status(201).json({
      room: {
        code,
        hostUserId: req.user.id,
        deckId: deck.id,
        deckTitle: deck.title,
        category: deck.category,
        questionCount: picked.length,
        timeLimitSec: safeTime,
        status: "open",
        leaderboard: [],
      },
    });
  });

  app.post("/api/quizzes/rooms/:code/join", requireUser, (req, res) => {
    const code = String(req.params.code || "").replace(/\D/g, "");
    if (code.length !== 6) fail(400, "Masukkan 6 digit PIN room yang valid.");
    const user = enrichUser(db, req.user);

    const out = transact(db, () => {
      const room = db
        .prepare("SELECT * FROM quiz_rooms WHERE code=?")
        .get(code);
      if (!room) fail(404, "Room PIN tidak ditemukan.");
      if (room.status !== "open")
        fail(409, "Room kuis ini sudah ditutup oleh host.");

      const existingPart = db
        .prepare(
          "SELECT * FROM quiz_room_participants WHERE room_code=? AND user_id=?",
        )
        .get(code, user.id);
      if (existingPart) {
        const existingSess = db
          .prepare("SELECT * FROM quiz_sessions WHERE id=?")
          .get(existingPart.session_id);
        if (existingSess) {
          return {
            roomCode: code,
            session: projectQuizSession(existingSess),
          };
        }
      }

      const questions = JSON.parse(room.questions_json);
      const sessionId = newId();
      const ts = now();
      const state = {
        deckTitle: room.deck_title,
        category: room.category,
        timeLimitSec: room.time_limit_sec,
        questions,
        cursor: 0,
        streak: 0,
        powerups: { fifty: true, freeze: true, double: true },
        doubleStep: -1,
        eliminatedStep: -1,
        eliminatedIndices: [],
        history: [],
        xpAwarded: 0,
      };

      db.prepare(
        `INSERT INTO quiz_sessions(id, user_id, deck_id, room_code, state_json, score, correct_count, total_questions, max_streak, status, created_at, completed_at)
         VALUES(?,?,?,?,?,0,0,?,0,'active',?,NULL)`,
      ).run(
        sessionId,
        user.id,
        room.deck_id,
        code,
        JSON.stringify(state),
        questions.length,
        ts,
      );

      db.prepare(
        `INSERT OR REPLACE INTO quiz_room_participants(room_code, user_id, display_name, avatar_id, role, session_id, score, correct_count, answered_count, max_streak, finished, joined_at, updated_at)
         VALUES(?,?,?,?,?,?,0,0,0,0,0,?,?)`,
      ).run(
        code,
        user.id,
        user.name,
        user.avatar_id || DEFAULT_AVATAR_ID,
        user.role || "student",
        sessionId,
        ts,
        ts,
      );

      const sessRow = db
        .prepare("SELECT * FROM quiz_sessions WHERE id=?")
        .get(sessionId);
      return {
        roomCode: code,
        session: projectQuizSession(sessRow),
      };
    });

    res.status(201).json(out);
  });

  app.get("/api/quizzes/rooms/:code", requireUser, (req, res) => {
    const code = String(req.params.code || "").replace(/\D/g, "");
    const room = db.prepare("SELECT * FROM quiz_rooms WHERE code=?").get(code);
    if (!room) fail(404, "Room PIN tidak ditemukan.");

    const questions = JSON.parse(room.questions_json);
    const participants = db
      .prepare(
        `SELECT user_id, display_name, avatar_id, role, score, correct_count, answered_count, max_streak, finished, joined_at
         FROM quiz_room_participants
         WHERE room_code=?
         ORDER BY score DESC, correct_count DESC, updated_at ASC`,
      )
      .all(code)
      .map((p, idx) => ({
        rank: idx + 1,
        userId: p.user_id,
        name: p.display_name,
        avatarId: p.avatar_id || DEFAULT_AVATAR_ID,
        role: p.role,
        score: p.score,
        correctCount: p.correct_count,
        answeredCount: p.answered_count,
        totalQuestions: questions.length,
        maxStreak: p.max_streak,
        finished: Boolean(p.finished),
      }));

    res.json({
      room: {
        code: room.code,
        hostUserId: room.host_user_id,
        isHost: room.host_user_id === req.user.id,
        deckId: room.deck_id,
        deckTitle: room.deck_title,
        category: room.category,
        questionCount: questions.length,
        timeLimitSec: room.time_limit_sec,
        status: room.status,
        leaderboard: participants,
      },
    });
  });

  app.post("/api/quizzes/rooms/:code/close", requireUser, (req, res) => {
    const code = String(req.params.code || "").replace(/\D/g, "");
    const room = db.prepare("SELECT * FROM quiz_rooms WHERE code=?").get(code);
    if (!room) fail(404, "Room PIN tidak ditemukan.");
    if (room.host_user_id !== req.user.id) {
      fail(403, "Hanya pembuat room yang dapat menutup room.");
    }
    db.prepare(
      "UPDATE quiz_rooms SET status='closed', updated_at=? WHERE code=?",
    ).run(now(), code);
    res.json({ ok: true });
  });
}
