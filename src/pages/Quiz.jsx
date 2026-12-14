import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon, Spinner } from "../components/UI";
import { CharacterAvatar } from "../components/Avatar";
import { quizSound } from "../utils/quizSound";

const OPTION_STYLES = [
  { key: "blue", shape: "▲", shortcut: "1" },
  { key: "green", shape: "◆", shortcut: "2" },
  { key: "amber", shape: "●", shortcut: "3" },
  { key: "coral", shape: "■", shortcut: "4" },
];

const SAMPLE_BANK_JSON = JSON.stringify(
  {
    title: "Bank Soal TOEFL ITP — Sesi Latihan",
    description: "Impor dari bank soal grup (10–20 soal per sesi kuis).",
    category: "TOEFL ITP",
    timeLimit: 25,
    questions: [
      {
        question: "The committee members ___ waiting for the final report since morning.",
        options: ["has been", "have been", "is", "was"],
        answer: "B",
        explanation: "Subjek 'committee members' jamak sehingga membutuhkan 'have been'.",
      },
      {
        question: "Neither the manager nor the assistants ___ aware of the schedule change.",
        options: ["was", "is", "were", "has been"],
        answer: "C",
        explanation: "Pada 'neither ... nor ...', kata kerja mengikuti subjek terdekat ('assistants' = jamak → 'were').",
      },
    ],
  },
  null,
  2,
);

function parseCsvBank(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) throw new Error("CSV minimal berisi baris header dan 1 soal.");
  const splitCsvLine = (line) => {
    const out = [];
    let cur = "",
      inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQ = !inQ;
      } else if (ch === "," && !inQ) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader =
    header[0].includes("question") || header[0].includes("pertanyaan");
  const startIdx = hasHeader ? 1 : 0;
  const qs = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 6) continue;
    const [question, a, b, c, d, ans, explanation = ""] = cols;
    const options = [a, b, c, d].filter((x) => x && x.length > 0);
    qs.push({
      question,
      options,
      answer: String(ans || "A").trim().toUpperCase(),
      explanation,
    });
  }
  if (!qs.length) {
    throw new Error(
      "Format CSV tidak terbaca. Kolom: pertanyaan,opsiA,opsiB,opsiC,opsiD,kunci(A/B/C/D),penjelasan",
    );
  }
  return qs;
}

export default function Quiz({ user, onRefresh, onNavigate }) {
  const [tab, setTab] = useState("browse"); // browse | live | studio
  const [decks, setDecks] = useState([]);
  const [recentSessions, setRecentSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [category, setCategory] = useState("Semua");
  const [questionCount, setQuestionCount] = useState(15);
  const [timeLimitSec, setTimeLimitSec] = useState(25);
  const [muted, setMuted] = useState(false);

  // Active gameplay state
  const [session, setSession] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [timeLeft, setTimeLeft] = useState(25);
  const [frozenBonus, setFrozenBonus] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const questionStartedAt = useRef(Date.now());
  const timeoutSubmitted = useRef(false);

  // Live PIN Room state
  const [joinPin, setJoinPin] = useState("");
  const [activeRoom, setActiveRoom] = useState(null);
  const [roomDeckId, setRoomDeckId] = useState("");
  const [roomNotice, setRoomNotice] = useState("");

  // Teacher Bank Soal Studio state
  const [studioTitle, setStudioTitle] = useState("");
  const [studioCategory, setStudioCategory] = useState("TOEFL ITP");
  const [studioDesc, setStudioDesc] = useState("");
  const [studioTime, setStudioTime] = useState(25);
  const [importText, setImportText] = useState("");
  const [studioMsg, setStudioMsg] = useState("");
  const [studioErr, setStudioErr] = useState("");
  const [manualQ, setManualQ] = useState({
    question: "",
    a: "",
    b: "",
    c: "",
    d: "",
    answer: "A",
    explanation: "",
  });
  const [draftQuestions, setDraftQuestions] = useState([]);

  const loadDecks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await api("/quizzes/decks");
      setDecks(r.decks || []);
      setRecentSessions(r.recentSessions || []);
      if (r.decks?.length && !roomDeckId) setRoomDeckId(r.decks[0].id);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [roomDeckId]);

  useEffect(() => {
    loadDecks();
  }, [loadDecks]);

  useEffect(() => {
    quizSound.muted = muted;
  }, [muted]);

  // Poll live room leaderboard while hosting or playing in a PIN room
  const roomCodeToPoll = activeRoom?.code || session?.roomCode || null;
  useEffect(() => {
    if (!roomCodeToPoll) return;
    let active = true;
    const poll = async () => {
      try {
        const r = await api(`/quizzes/rooms/${roomCodeToPoll}`);
        if (active) setActiveRoom(r.room);
      } catch {
        // Ignore transient poll errors
      }
    };
    poll();
    const id = setInterval(poll, 3000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [roomCodeToPoll]);

  const submitAnswer = useCallback(
    async (choiceIndex, timedOut = false) => {
      if (!session || session.completed || feedback || busyAction) return;
      setBusyAction(true);
      setError("");
      const elapsedMs = Math.max(0, Date.now() - questionStartedAt.current);
      try {
        const r = await api(`/quizzes/sessions/${session.id}/answer`, {
          method: "POST",
          body: {
            step: session.step,
            choiceIndex: timedOut ? -1 : choiceIndex,
            elapsedMs,
            timedOut,
          },
        });
        if (r.correct) quizSound.playCorrect();
        else quizSound.playWrong();
        if (r.completed) {
          quizSound.playVictory();
          onRefresh?.();
        }
        setFeedback({
          ...r,
          chosenIndex: timedOut ? -1 : choiceIndex,
          questionSnapshot: session.question,
        });
      } catch (e) {
        setError(e.message);
      } finally {
        setBusyAction(false);
      }
    },
    [session, feedback, busyAction, onRefresh],
  );

  // Countdown timer per active question
  useEffect(() => {
    if (!session || session.completed || feedback) return;
    const initial = session.timeLimitSec || 25;
    setTimeLeft(initial);
    setFrozenBonus(false);
    questionStartedAt.current = Date.now();
    timeoutSubmitted.current = false;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        if (next > 0 && next <= 5) quizSound.playTick();
        if (next <= 0) {
          clearInterval(timer);
          if (!timeoutSubmitted.current) {
            timeoutSubmitted.current = true;
            submitAnswer(-1, true);
          }
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [session?.id, session?.step, session?.completed, Boolean(feedback)]);

  // Keyboard shortcuts 1-4 for options and Enter for Next
  useEffect(() => {
    if (!session || session.completed) return;
    const onKey = (e) => {
      if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (feedback) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          advanceAfterFeedback();
        }
        return;
      }
      const idx = ["1", "2", "3", "4"].indexOf(e.key);
      if (
        idx !== -1 &&
        session.question &&
        idx < session.question.options.length &&
        !(session.question.eliminatedIndices || []).includes(idx)
      ) {
        submitAnswer(idx, false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function advanceAfterFeedback() {
    if (!feedback) return;
    const nextSession = feedback.session;
    setFeedback(null);
    setSession(nextSession);
    if (nextSession.completed) {
      loadDecks();
    }
  }

  async function startSoloQuiz(deckId) {
    setBusyAction(true);
    setError("");
    try {
      const r = await api("/quizzes/sessions", {
        method: "POST",
        body: { deckId, questionCount, timeLimitSec },
      });
      setFeedback(null);
      setSession(r.session);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function activatePowerup(type) {
    if (!session || feedback || busyAction) return;
    setBusyAction(true);
    setError("");
    try {
      const r = await api(`/quizzes/sessions/${session.id}/powerup`, {
        method: "POST",
        body: { type },
      });
      quizSound.playPowerup();
      setSession(r.session);
      if (type === "freeze" && r.bonusSeconds) {
        setTimeLeft((t) => t + r.bonusSeconds);
        setFrozenBonus(true);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function hostLiveRoom(deckId) {
    setBusyAction(true);
    setError("");
    setRoomNotice("");
    try {
      const r = await api("/quizzes/rooms", {
        method: "POST",
        body: {
          deckId: deckId || roomDeckId || decks[0]?.id,
          questionCount,
          timeLimitSec,
        },
      });
      setActiveRoom(r.room);
      setTab("live");
      setRoomNotice(
        `Room PIN ${r.room.code} aktif (${r.room.questionCount} soal). Bagikan PIN ke murid untuk mulai!`,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function joinLiveRoom(e) {
    e?.preventDefault();
    const cleanPin = joinPin.replace(/\D/g, "");
    if (cleanPin.length !== 6) {
      setError("Masukkan 6 digit PIN room.");
      return;
    }
    setBusyAction(true);
    setError("");
    try {
      const r = await api(`/quizzes/rooms/${cleanPin}/join`, {
        method: "POST",
        body: {},
      });
      setFeedback(null);
      setSession(r.session);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function closeRoom() {
    if (!activeRoom) return;
    try {
      await api(`/quizzes/rooms/${activeRoom.code}/close`, {
        method: "POST",
        body: {},
      });
      setActiveRoom({ ...activeRoom, status: "closed" });
    } catch (e) {
      setError(e.message);
    }
  }

  function addManualQuestion() {
    setStudioErr("");
    const options = [manualQ.a, manualQ.b, manualQ.c, manualQ.d]
      .map((s) => s.trim())
      .filter(Boolean);
    if (manualQ.question.trim().length < 3 || options.length < 2) {
      setStudioErr("Isi pertanyaan dan minimal 2 pilihan jawaban (A & B).");
      return;
    }
    setDraftQuestions((prev) => [
      ...prev,
      {
        question: manualQ.question.trim(),
        options,
        answer: manualQ.answer,
        explanation: manualQ.explanation.trim(),
      },
    ]);
    setManualQ({
      question: "",
      a: "",
      b: "",
      c: "",
      d: "",
      answer: "A",
      explanation: "",
    });
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setStudioErr("");
    try {
      const text = await file.text();
      setImportText(text);
      if (!studioTitle) {
        setStudioTitle(file.name.replace(/\.(json|csv|txt)$/i, "").slice(0, 80));
      }
    } catch {
      setStudioErr("Gagal membaca file.");
    }
  }

  async function saveCustomDeck(e) {
    e.preventDefault();
    setStudioErr("");
    setStudioMsg("");
    let questionsToSave = [...draftQuestions];
    let title = studioTitle.trim();
    let description = studioDesc.trim();
    let categoryVal = studioCategory.trim() || "Bank Soal Guru";
    let timeVal = Number(studioTime) || 25;

    if (importText.trim()) {
      try {
        const raw = importText.trim();
        if (raw.startsWith("{") || raw.startsWith("[")) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            questionsToSave = [...questionsToSave, ...parsed];
          } else if (Array.isArray(parsed.questions)) {
            if (!title && parsed.title) title = String(parsed.title);
            if (!description && parsed.description) description = String(parsed.description);
            if (parsed.category) categoryVal = String(parsed.category);
            if (parsed.timeLimit) timeVal = Number(parsed.timeLimit);
            questionsToSave = [...questionsToSave, ...parsed.questions];
          } else {
            throw new Error("JSON harus berupa array soal atau objek dengan properti 'questions'.");
          }
        } else {
          questionsToSave = [...questionsToSave, ...parseCsvBank(raw)];
        }
      } catch (err) {
        setStudioErr(err.message);
        return;
      }
    }

    if (title.length < 3) {
      setStudioErr("Judul bank soal minimal 3 karakter.");
      return;
    }
    if (!questionsToSave.length) {
      setStudioErr("Tambahkan minimal 1 soal (manual atau tempel JSON/CSV).");
      return;
    }

    setBusyAction(true);
    try {
      const r = await api("/quizzes/decks", {
        method: "POST",
        body: {
          title,
          description,
          category: categoryVal,
          timeLimit: timeVal,
          questions: questionsToSave,
        },
      });
      setStudioMsg(
        `Bank soal "${r.deck.title}" (${r.deck.questionCount} soal) tersimpan dan siap dimainkan!`,
      );
      setStudioTitle("");
      setStudioDesc("");
      setImportText("");
      setDraftQuestions([]);
      await loadDecks();
    } catch (err) {
      setStudioErr(err.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function deleteCustomDeck(deckId) {
    setBusyAction(true);
    try {
      await api(`/quizzes/decks/${deckId}`, { method: "DELETE" });
      await loadDecks();
    } catch (err) {
      setStudioErr(err.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function exportDeck(deckId) {
    try {
      const data = await api(`/quizzes/decks/${deckId}/export`);
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${deckId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setStudioErr(err.message);
    }
  }

  // ==================== VIEW: ACTIVE QUIZ GAMEPLAY ====================
  if (session && !session.completed) {
    const q = feedback ? feedback.questionSnapshot : session.question;
    const eliminated = q?.eliminatedIndices || [];
    const totalLimit = session.timeLimitSec || 25;
    const pctTime = Math.min(100, Math.max(0, (timeLeft / totalLimit) * 100));

    return (
      <div className="quiz-arena" data-testid="quiz-arena">
        <div className="quiz-hud">
          <button
            className="btn ghost quiz-exit-btn"
            onClick={() => {
              setSession(null);
              setFeedback(null);
            }}
          >
            <Icon name="back" size={18} /> Keluar
          </button>
          <div className="quiz-hud-meta">
            <span className="quiz-chip">
              Soal <strong>{Math.min(session.step + 1, session.total)}</strong> / {session.total}
            </span>
            {session.roomCode && (
              <span className="quiz-chip pin">PIN {session.roomCode}</span>
            )}
            <span className="quiz-chip score">
              <Icon name="trophy" size={16} /> {session.score}
            </span>
            <span className={`quiz-chip streak ${session.streak >= 2 ? "hot" : ""}`}>
              <Icon name="flame" size={16} filled /> {session.streak}x
            </span>
            <button
              type="button"
              className="icon-button"
              aria-label={muted ? "Aktifkan suara" : "Bisukan suara"}
              onClick={() => setMuted((m) => !m)}
            >
              <Icon name={muted ? "mute" : "volume"} size={20} />
            </button>
          </div>
        </div>

        <div className="quiz-timer-row">
          <div className="quiz-timer-bar">
            <span
              className={timeLeft <= 5 ? "danger" : frozenBonus ? "frozen" : ""}
              style={{ width: `${pctTime}%` }}
            />
          </div>
          <strong className={timeLeft <= 5 ? "quiz-time danger" : "quiz-time"}>
            {timeLeft}d
          </strong>
        </div>

        <div className="quiz-powerups" role="group" aria-label="Power-up kuis">
          <button
            type="button"
            className="powerup-btn"
            disabled={!session.powerups?.fifty || Boolean(feedback) || busyAction}
            onClick={() => activatePowerup("fifty")}
          >
            <span>50:50</span>
            <small>Hapus 2 salah</small>
          </button>
          <button
            type="button"
            className="powerup-btn"
            disabled={!session.powerups?.freeze || Boolean(feedback) || busyAction}
            onClick={() => activatePowerup("freeze")}
          >
            <span>+8 Detik</span>
            <small>Bekukan waktu</small>
          </button>
          <button
            type="button"
            className={`powerup-btn ${session.doubleActive ? "active" : ""}`}
            disabled={!session.powerups?.double || Boolean(feedback) || busyAction}
            onClick={() => activatePowerup("double")}
          >
            <span>2x Poin</span>
            <small>{session.doubleActive ? "Aktif!" : "Gandakan skor"}</small>
          </button>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="quiz-question-card">
          <div className="quiz-q-top">
            <span className="eyebrow">{session.deckTitle}</span>
            {q?.pronounce && (
              <button
                type="button"
                className="quiz-speak-btn"
                onClick={() => quizSound.speak(q.pronounce)}
                aria-label="Dengarkan pelafalan"
              >
                <Icon name="volume" size={17} /> Dengarkan
              </button>
            )}
          </div>
          {q?.passage && <div className="quiz-passage">{q.passage}</div>}
          <h2>{q?.question}</h2>
          {q?.phonetic && <span className="quiz-phonetic">{q.phonetic}</span>}
        </div>

        <div className="quiz-options-grid">
          {(q?.options || []).map((opt, idx) => {
            const st = OPTION_STYLES[idx % OPTION_STYLES.length];
            const isEliminated = eliminated.includes(idx);
            let stateClass = "";
            if (feedback) {
              if (idx === feedback.correctIndex) stateClass = "correct";
              else if (idx === feedback.chosenIndex) stateClass = "wrong";
              else stateClass = "dim";
            } else if (isEliminated) {
              stateClass = "eliminated";
            }
            return (
              <button
                key={idx}
                type="button"
                className={`quiz-opt-btn opt-${st.key} ${stateClass}`.trim()}
                disabled={Boolean(feedback) || isEliminated || busyAction}
                onClick={() => submitAnswer(idx, false)}
              >
                <span className="quiz-opt-shape" aria-hidden="true">
                  {st.shape}
                </span>
                <span className="quiz-opt-text">{opt}</span>
                <span className="quiz-opt-key">{st.shortcut}</span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`quiz-reaction ${feedback.correct ? "ok" : "bad"}`}
            role="status"
            data-testid="quiz-feedback"
          >
            <div className="quiz-reaction-head">
              <strong>
                {feedback.correct
                  ? `Tepat sekali! +${feedback.pointsEarned} poin`
                  : feedback.timedOut
                    ? "Waktu habis!"
                    : "Belum tepat — pelajari pembahasannya!"}
              </strong>
              {feedback.streak >= 2 && (
                <span className="quiz-streak-pill">🔥 {feedback.streak}x Streak!</span>
              )}
            </div>
            {!feedback.correct && (
              <p className="quiz-correct-line">
                Jawaban benar: <strong>{feedback.correctAnswer}</strong>
              </p>
            )}
            {feedback.explanation && <p>{feedback.explanation}</p>}
            {feedback.exampleSentence && (
              <p className="quiz-example">Contoh: “{feedback.exampleSentence}”</p>
            )}
            <button
              type="button"
              className="btn primary full"
              onClick={advanceAfterFeedback}
            >
              {feedback.completed ? "LIHAT HASIL KUIS" : "SOAL BERIKUTNYA"}
              <Icon name="arrow" size={18} />
            </button>
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW: COMPLETED QUIZ SUMMARY ====================
  if (session && session.completed) {
    return (
      <div className="quiz-result" data-testid="quiz-result">
        <div className="quiz-result-hero">
          <CharacterAvatar avatarId={user?.avatarId} size={86} />
          <span className="eyebrow">KUIS SELESAI · {session.deckTitle}</span>
          <h1>
            {session.accuracy >= 80
              ? `Keren banget, ${user?.name}!`
              : session.accuracy >= 50
                ? `Progres mantap, ${user?.name}!`
                : `Terus berlatih, ${user?.name}!`}
          </h1>
          <div className="quiz-result-grid">
            <div>
              <strong>{session.score}</strong>
              <span>Total Poin</span>
            </div>
            <div>
              <strong>{session.accuracy}%</strong>
              <span>
                Akurasi ({session.correctCount}/{session.total})
              </span>
            </div>
            <div>
              <strong>{session.maxStreak}x</strong>
              <span>Streak Terbaik</span>
            </div>
            <div>
              <strong>+{session.xpAwarded} XP</strong>
              <span>Masuk ke Luma</span>
            </div>
          </div>
          <div className="quiz-result-actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => startSoloQuiz(session.deckId)}
            >
              MAIN LAGI ({questionCount} SOAL)
            </button>
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                setSession(null);
                setFeedback(null);
              }}
            >
              PILIH MATERI LAIN
            </button>
          </div>
        </div>

        {activeRoom && activeRoom.code === session.roomCode && (
          <section className="quiz-card">
            <h2>Papan Peringkat Live Room · PIN {activeRoom.code}</h2>
            <div className="leaderboard-list">
              {activeRoom.leaderboard.map((p) => (
                <div
                  key={p.userId}
                  className={`leaderboard-row ${p.userId === user?.id ? "me" : ""}`}
                >
                  <span className="lb-rank">#{p.rank}</span>
                  <CharacterAvatar avatarId={p.avatarId} size={36} />
                  <div className="lb-info">
                    <strong>{p.name}</strong>
                    <small>
                      {p.correctCount}/{p.totalQuestions} benar · Streak {p.maxStreak}x
                    </small>
                  </div>
                  <strong className="lb-score">{p.score} pts</strong>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="quiz-card">
          <h2>Pembahasan Soal ({session.review.length})</h2>
          <div className="quiz-review-list">
            {session.review.map((item, i) => (
              <div
                key={i}
                className={`quiz-review-item ${item.correct ? "ok" : "bad"}`}
              >
                <div className="quiz-review-head">
                  <strong>
                    Soal #{i + 1} · {item.correct ? "Benar" : item.timedOut ? "Waktu Habis" : "Salah"}
                  </strong>
                  <span>+{item.pointsEarned} pts</span>
                </div>
                <p className="quiz-review-q">{item.question}</p>
                <p className="quiz-review-ans">
                  Kunci: <strong>{item.options[item.correctIndex]}</strong>
                  {!item.correct && item.chosenIndex >= 0 && (
                    <> · Pilihanmu: {item.options[item.chosenIndex]}</>
                  )}
                </p>
                {item.explanation && (
                  <p className="quiz-review-exp">{item.explanation}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // ==================== VIEW: QUIZ HUB (BROWSE / LIVE ROOM / STUDIO) ====================
  const categories = [
    "Semua",
    ...Array.from(new Set(decks.map((d) => d.category))),
  ];
  const visibleDecks =
    category === "Semua"
      ? decks
      : decks.filter((d) => d.category === category);

  return (
    <div className="quiz-hub">
      <div className="page-heading">
        <div>
          <span className="eyebrow">BELAJAR SOAL INTERAKTIF · 10–20 SOAL PER SESI</span>
          <h1>Arena Kuis Luma</h1>
        </div>
      </div>

      <div className="quiz-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "browse"}
          className={tab === "browse" ? "quiz-tab active" : "quiz-tab"}
          onClick={() => setTab("browse")}
        >
          <Icon name="trophy" size={18} /> Pilih Materi
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "live"}
          className={tab === "live" ? "quiz-tab active" : "quiz-tab"}
          onClick={() => setTab("live")}
        >
          <Icon name="users" size={18} /> Live Room (PIN)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "studio"}
          className={tab === "studio" ? "quiz-tab active" : "quiz-tab"}
          onClick={() => setTab("studio")}
        >
          <Icon name="upload" size={18} /> Studio Bank Soal
        </button>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <Spinner label="Menyiapkan bank soal kuis…" />
      ) : tab === "browse" ? (
        <>
          <div className="quiz-config-bar">
            <div>
              <span className="quiz-config-label">Jumlah soal per sesi</span>
              <div className="pill-row">
                {[10, 15, 20].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={questionCount === n ? "pill active" : "pill"}
                    aria-pressed={questionCount === n}
                    onClick={() => setQuestionCount(n)}
                  >
                    {n} Soal
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="quiz-config-label">Timer per soal</span>
              <div className="pill-row">
                {[15, 25, 40].map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={timeLimitSec === t ? "pill active" : "pill"}
                    aria-pressed={timeLimitSec === t}
                    onClick={() => setTimeLimitSec(t)}
                  >
                    {t} dtk
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="quiz-cat-row" role="group" aria-label="Filter kategori kuis">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={category === cat ? "pill active" : "pill"}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="quiz-deck-grid">
            {visibleDecks.map((d) => {
              const sessionSize =
                d.questionCount >= 10
                  ? Math.min(d.questionCount, questionCount)
                  : d.questionCount;
              return (
                <article key={d.id} className="quiz-deck-card">
                  <div
                    className="quiz-deck-accent"
                    style={{ background: d.color }}
                  />
                  <div className="quiz-deck-body">
                    <div className="quiz-deck-badges">
                      <span className="quiz-cat-tag">{d.category}</span>
                      <span className="quiz-count-tag">
                        {d.questionCount} soal · sesi {sessionSize} soal
                      </span>
                    </div>
                    <h3>{d.title}</h3>
                    <p>{d.description}</p>
                    <div className="quiz-deck-actions">
                      <button
                        type="button"
                        className="btn primary"
                        disabled={busyAction}
                        onClick={() => startSoloQuiz(d.id)}
                      >
                        MULAI KUIS
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={busyAction}
                        onClick={() => hostLiveRoom(d.id)}
                      >
                        HOST PIN
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {recentSessions.length > 0 && (
            <section className="quiz-card">
              <h2>Riwayat Kuis Terakhir</h2>
              <div className="recent-quiz-list">
                {recentSessions.map((rs) => (
                  <div key={rs.id} className="recent-quiz-row">
                    <div>
                      <strong>{rs.deckTitle}</strong>
                      <small>
                        {rs.correctCount}/{rs.totalQuestions} benar ({rs.accuracy}%) · Streak{" "}
                        {rs.maxStreak}x
                      </small>
                    </div>
                    <strong className="lb-score">{rs.score} pts</strong>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : tab === "live" ? (
        <div className="quiz-live-grid">
          <section className="quiz-card">
            <h2>Gabung Room dengan PIN</h2>
            <p className="muted-note">
              Masukkan 6 digit PIN dari guru untuk main bareng dengan karakter avatar &amp; nama panggilanmu.
            </p>
            <form onSubmit={joinLiveRoom} className="pin-join-form">
              <input
                value={joinPin}
                onChange={(e) => setJoinPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="Contoh: 482910"
                inputMode="numeric"
                maxLength={6}
                aria-label="PIN Room Kuis"
              />
              <button
                type="submit"
                className="btn primary"
                disabled={busyAction || joinPin.length !== 6}
              >
                GABUNG ROOM
              </button>
            </form>
          </section>

          <section className="quiz-card">
            <h2>Host Live Room Baru</h2>
            <p className="muted-note">
              Pilih bank soal (10–20 soal per sesi), lalu bagikan 6 digit PIN ke murid.
            </p>
            <label className="studio-field">
              Pilih Bank Soal
              <select
                value={roomDeckId}
                onChange={(e) => setRoomDeckId(e.target.value)}
              >
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.questionCount} soal)
                  </option>
                ))}
              </select>
            </label>
            <div className="pill-row" style={{ marginBottom: 14 }}>
              {[10, 15, 20].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={questionCount === n ? "pill active" : "pill"}
                  onClick={() => setQuestionCount(n)}
                >
                  {n} Soal
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn secondary full"
              disabled={busyAction || !decks.length}
              onClick={() => hostLiveRoom(roomDeckId)}
            >
              BUAT PIN LIVE ROOM
            </button>
          </section>

          {activeRoom && (
            <section className="quiz-card full-span">
              <div className="room-banner">
                <div>
                  <span className="eyebrow">
                    LIVE ROOM · {activeRoom.status === "open" ? "AKTIF" : "DITUTUP"}
                  </span>
                  <h2>PIN: {activeRoom.code}</h2>
                  <p>
                    {activeRoom.deckTitle} · {activeRoom.questionCount} soal ·{" "}
                    {activeRoom.timeLimitSec} dtk/soal
                  </p>
                </div>
                <div className="room-banner-actions">
                  {activeRoom.status === "open" && (
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => {
                        setJoinPin(activeRoom.code);
                        api(`/quizzes/rooms/${activeRoom.code}/join`, {
                          method: "POST",
                          body: {},
                        }).then((r) => setSession(r.session));
                      }}
                    >
                      IKUT MAIN
                    </button>
                  )}
                  {activeRoom.isHost && activeRoom.status === "open" && (
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={closeRoom}
                    >
                      Tutup Room
                    </button>
                  )}
                </div>
              </div>
              {roomNotice && <p className="save-success">{roomNotice}</p>}
              <h3>Papan Peringkat Live ({activeRoom.leaderboard.length} peserta)</h3>
              {activeRoom.leaderboard.length === 0 ? (
                <p className="muted-note">
                  Menunggu peserta bergabung memakai PIN <strong>{activeRoom.code}</strong>…
                </p>
              ) : (
                <div className="leaderboard-list">
                  {activeRoom.leaderboard.map((p) => (
                    <div key={p.userId} className="leaderboard-row">
                      <span className="lb-rank">#{p.rank}</span>
                      <CharacterAvatar avatarId={p.avatarId} size={38} />
                      <div className="lb-info">
                        <strong>
                          {p.name}{" "}
                          <span className={`role-pill mini ${p.role}`}>
                            {p.role === "teacher" ? "Guru" : "Murid"}
                          </span>
                        </strong>
                        <small>
                          Progres {p.answeredCount}/{p.totalQuestions} · Benar {p.correctCount}
                        </small>
                      </div>
                      <strong className="lb-score">{p.score} pts</strong>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      ) : (
        /* STUDIO BANK SOAL (GURU) */
        <div className="quiz-studio">
          {user?.role !== "teacher" ? (
            <section className="quiz-card">
              <h2>Khusus Akun Guru</h2>
              <p className="muted-note">
                Studio Bank Soal dipakai Guru untuk mengimpor bank soal (JSON/CSV) seperti bank soal grup Om Leo atau membuat deck kuis baru. Kalau kamu seorang Guru, ubah peran akunmu ke <strong>Guru</strong> di halaman Profil.
              </p>
              <button
                type="button"
                className="btn primary"
                onClick={() => onNavigate?.("profile")}
              >
                BUKA PENGATURAN PROFIL
              </button>
            </section>
          ) : (
            <>
              <form className="quiz-card" onSubmit={saveCustomDeck}>
                <h2>Buat / Impor Bank Soal Kuis</h2>
                <p className="muted-note">
                  Mendukung impor file <strong>JSON</strong> (format Quizizz OSEE) maupun <strong>CSV</strong> (<code>pertanyaan,opsiA,opsiB,opsiC,opsiD,kunci,penjelasan</code>). Saat dimainkan, Luma otomatis mengacak 10–20 soal per sesi.
                </p>
                <div className="studio-row">
                  <label className="studio-field">
                    Judul Bank Soal
                    <input
                      value={studioTitle}
                      onChange={(e) => setStudioTitle(e.target.value)}
                      placeholder="Misal: Bank Soal TOEFL ITP Om Leo — Batch 1"
                    />
                  </label>
                  <label className="studio-field">
                    Kategori
                    <input
                      value={studioCategory}
                      onChange={(e) => setStudioCategory(e.target.value)}
                      placeholder="TOEFL ITP / IELTS / Grammar"
                    />
                  </label>
                </div>
                <div className="studio-row">
                  <label className="studio-field">
                    Deskripsi singkat
                    <input
                      value={studioDesc}
                      onChange={(e) => setStudioDesc(e.target.value)}
                      placeholder="Materi latihan struktur & reading"
                    />
                  </label>
                  <label className="studio-field">
                    Timer default (detik)
                    <input
                      type="number"
                      min={10}
                      max={90}
                      value={studioTime}
                      onChange={(e) => setStudioTime(e.target.value)}
                    />
                  </label>
                </div>

                <div className="studio-import-box">
                  <div className="studio-import-head">
                    <strong>Impor Massal JSON / CSV</strong>
                    <div className="studio-import-tools">
                      <label className="btn ghost small-btn">
                        Unggah File (.json / .csv)
                        <input
                          type="file"
                          accept=".json,.csv,.txt"
                          onChange={handleFileUpload}
                          hidden
                        />
                      </label>
                      <button
                        type="button"
                        className="btn ghost small-btn"
                        onClick={() => setImportText(SAMPLE_BANK_JSON)}
                      >
                        Muat Contoh JSON
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={6}
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder="Tempel JSON bank soal atau CSV di sini…"
                  />
                </div>

                <div className="studio-manual-box">
                  <strong>Atau Tambah Soal Manual ({draftQuestions.length} tersimpan di draft)</strong>
                  <input
                    value={manualQ.question}
                    onChange={(e) =>
                      setManualQ({ ...manualQ, question: e.target.value })
                    }
                    placeholder="Tulis pertanyaan soal…"
                  />
                  <div className="studio-opts-grid">
                    {["a", "b", "c", "d"].map((k) => (
                      <input
                        key={k}
                        value={manualQ[k]}
                        onChange={(e) =>
                          setManualQ({ ...manualQ, [k]: e.target.value })
                        }
                        placeholder={`Opsi ${k.toUpperCase()}`}
                      />
                    ))}
                  </div>
                  <div className="studio-row">
                    <label className="studio-field">
                      Kunci Jawaban
                      <select
                        value={manualQ.answer}
                        onChange={(e) =>
                          setManualQ({ ...manualQ, answer: e.target.value })
                        }
                      >
                        <option value="A">A</option>
                        <option value="B">B</option>
                        <option value="C">C</option>
                        <option value="D">D</option>
                      </select>
                    </label>
                    <label className="studio-field">
                      Penjelasan singkat
                      <input
                        value={manualQ.explanation}
                        onChange={(e) =>
                          setManualQ({ ...manualQ, explanation: e.target.value })
                        }
                        placeholder="Kenapa jawaban ini benar?"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={addManualQuestion}
                  >
                    + TAMBAH KE DRAFT SOAL
                  </button>
                </div>

                {studioErr && (
                  <p className="form-error" role="alert">
                    {studioErr}
                  </p>
                )}
                {studioMsg && (
                  <p className="save-success" role="status">
                    {studioMsg}
                  </p>
                )}
                <button
                  type="submit"
                  className="btn primary full"
                  disabled={busyAction}
                >
                  SIMPAN BANK SOAL KE LUMA
                </button>
              </form>

              <section className="quiz-card">
                <h2>Bank Soal Kustom Tersimpan</h2>
                {decks.filter((d) => !d.isBuiltin).length === 0 ? (
                  <p className="muted-note">
                    Belum ada bank soal kustom. Unggah file JSON/CSV di atas untuk menambahkannya.
                  </p>
                ) : (
                  <div className="recent-quiz-list">
                    {decks
                      .filter((d) => !d.isBuiltin)
                      .map((d) => (
                        <div key={d.id} className="recent-quiz-row">
                          <div>
                            <strong>{d.title}</strong>
                            <small>
                              {d.category} · {d.questionCount} soal
                            </small>
                          </div>
                          <div className="pill-row">
                            <button
                              type="button"
                              className="pill"
                              onClick={() => exportDeck(d.id)}
                            >
                              Ekspor JSON
                            </button>
                            {d.createdBy === user?.id && (
                              <button
                                type="button"
                                className="pill danger"
                                onClick={() => deleteCustomDeck(d.id)}
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
