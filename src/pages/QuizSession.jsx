import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Brand, Icon, Spinner, ErrorBox } from "../components/UI";
import { CharacterAvatar } from "../components/Avatar";
import { quizSound } from "../utils/quizSound";
import { SafeAudio } from "../components/SafeMedia";
import "../program.css";
import "../features.css";
import "../quiz-session.css";

const LETTER = ["A", "B", "C", "D", "E", "F"];
const OPTION_COLORS = [
  "q-blue",
  "q-teal",
  "q-amber",
  "q-pink",
  "q-violet",
  "q-green",
];

const KIND_LABEL = {
  choice: "Pilihan ganda",
  evidence: "Bukti teks",
  word: "Melengkapi kata",
  text: "Isian singkat",
  arrange: "Menyusun kalimat",
};

const SUBJECTS = [
  {
    id: "all",
    label: "Semua Materi",
    desc: "Campuran Listening, Structure, Written & Reading",
  },
  {
    id: "listening",
    label: "Listening",
    desc: "Pemahaman percakapan & audio TOEFL ITP",
  },
  {
    id: "structure",
    label: "Structure",
    desc: "Tata bahasa & pelengkapan kalimat",
  },
  {
    id: "written",
    label: "Written Expression",
    desc: "Identifikasi kesalahan struktur bahasa",
  },
  {
    id: "reading",
    label: "Reading",
    desc: "Pemahaman bacaan & ide pokok teks",
  },
  {
    id: "personalized",
    label: "Kurikulum 4 · Personalized",
    desc: "Soal pilihan guru sesuai kebutuhanmu",
  },
];

const SUBJECT_NAME = Object.fromEntries(SUBJECTS.map((s) => [s.id, s.label]));
const COUNT_OPTIONS = [10, 15, 20];
const TIMER_OPTIONS = [
  { seconds: 25, label: "25 detik" },
  { seconds: 40, label: "40 detik" },
  { seconds: 0, label: "Santai" },
];

export default function QuizSession({
  user,
  onExit,
  initialSubject = null,
  initialDay = null,
  initialSessionId = null,
  autoStart = false,
}) {
  const validInitialSubject =
    initialSubject && SUBJECTS.some((s) => s.id === initialSubject)
      ? initialSubject
      : "all";
  const [status, setStatus] = useState("loading"),
    [summary, setSummary] = useState(null),
    [subject, setSubject] = useState(validInitialSubject),
    [count, setCount] = useState(15),
    [timerDuration, setTimerDuration] = useState(25),
    [timerMax, setTimerMax] = useState(25),
    [timeLeft, setTimeLeft] = useState(25),
    [muted, setMuted] = useState(() => quizSound.muted),
    [session, setSession] = useState(null),
    [feedback, setFeedback] = useState(null),
    [lastAnswer, setLastAnswer] = useState(null),
    [textAnswer, setTextAnswer] = useState(""),
    [eliminated, setEliminated] = useState([]),
    [powerups, setPowerups] = useState({ fifty: true, freeze: true }),
    [startError, setStartError] = useState(null),
    [actionError, setActionError] = useState(""),
    [submitting, setSubmitting] = useState(false);

  const busy = useRef(false);
  const autoStartedRef = useRef(false);

  const loadSummary = useCallback(async () => {
    setStatus("loading");
    setStartError(null);
    setActionError("");
    try {
      const r = await api("/quiz-sessions/summary");
      setSummary(r);
      if (
        validInitialSubject === "personalized" &&
        autoStart &&
        !(r?.personalizedCount > 0)
      ) {
        setStartError({
          code: "PERSONALIZED_EMPTY",
          message: "Belum ada soal personalized untukmu. Hubungi guru.",
        });
        setStatus("error");
      } else if ((r?.totalQuestions ?? 0) < 10 && !r?.activeSession) {
        setStartError({
          code: "BANK_INSUFFICIENT",
          message: "Bank soal belum cukup untuk memulai sesi.",
        });
        setStatus("error");
      } else {
        setStatus("lobby");
      }
    } catch (e) {
      setStartError(e);
      setStatus("error");
    }
  }, [validInitialSubject, autoStart]);

  useEffect(() => {
    if (initialSessionId) {
      resumeActiveRef.current?.(initialSessionId);
    } else {
      loadSummary();
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [loadSummary, initialSessionId]);

  const toggleMute = () => {
    const next = !muted;
    quizSound.muted = next;
    setMuted(next);
  };

  const applySessionPayload = useCallback(
    (payload) => {
      setSession({
        id: payload.id,
        subject: payload.subject || "all",
        total: payload.total,
        step: payload.step ?? 0,
        solved: payload.solved ?? 0,
        mistakes: payload.mistakes ?? 0,
        points: payload.points ?? 0,
        streak: payload.streak ?? 0,
        maxStreak: payload.maxStreak ?? 0,
        completed: Boolean(payload.completed),
        result: payload.result ?? null,
        question: payload.question ?? null,
      });
      setPowerups(payload.powerups ?? { fifty: true, freeze: true });
      setEliminated(
        Array.isArray(payload.question?.eliminatedOptions)
          ? payload.question.eliminatedOptions
          : [],
      );
      setFeedback(null);
      setLastAnswer(null);
      setTextAnswer("");
      setActionError("");
      setTimerMax(timerDuration);
      setTimeLeft(timerDuration);
      setStatus(payload.completed ? "done" : "playing");
    },
    [timerDuration],
  );

  const startNew = useCallback(async () => {
    const personalized = subject === "personalized";
    const available = personalized
      ? (summary?.personalizedCount ?? 0)
      : subject === "all"
        ? (summary?.totalQuestions ?? 20)
        : (summary?.bySubject?.[subject] ?? 0);
    const effectiveCount = personalized
      ? Math.min(20, available)
      : Math.max(10, Math.min(20, count, available || 20));
    setStatus("starting");
    setStartError(null);
    setActionError("");
    busy.current = false;
    try {
      const r = await api("/quiz-sessions", {
        method: "POST",
        body: {
          ...(personalized
            ? { personalized: true }
            : subject !== "all"
              ? { subject }
              : {}),
          ...(personalized ? {} : { count: effectiveCount }),
          ...(initialDay ? { day: initialDay } : {}),
        },
      });
      applySessionPayload({
        ...r,
        step: 0,
        solved: 0,
        mistakes: 0,
        completed: false,
        result: null,
      });
    } catch (e) {
      setStartError(e);
      setStatus("error");
    }
  }, [subject, count, summary, applySessionPayload, initialDay]);

  const resumeActive = useCallback(
    async (sessionId) => {
      setStatus("starting");
      setStartError(null);
      setActionError("");
      busy.current = false;
      try {
        const r = await api(`/quiz-sessions/${sessionId}`);
        applySessionPayload(r);
      } catch (e) {
        setStartError(e);
        setStatus("error");
      }
    },
    [applySessionPayload],
  );
  const resumeActiveRef = useRef(resumeActive);
  resumeActiveRef.current = resumeActive;

  useEffect(() => {
    if (
      status === "lobby" &&
      autoStart &&
      validInitialSubject !== "all" &&
      !autoStartedRef.current
    ) {
      autoStartedRef.current = true;
      startNew();
    }
  }, [status, autoStart, validInitialSubject, startNew]);

  const discardActive = useCallback(
    async (sessionId) => {
      setActionError("");
      try {
        await api(`/quiz-sessions/${sessionId}`, {
          method: "DELETE",
          body: {},
        });
        await loadSummary();
      } catch (e) {
        setActionError(e.message || "Belum bisa menghapus sesi lama.");
      }
    },
    [loadSummary],
  );

  // Per-question countdown timer
  useEffect(() => {
    if (status !== "playing" || timerDuration <= 0 || feedback || submitting)
      return;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) return 0;
        const next = prev - 1;
        if (next > 0 && next <= 5) quizSound.playTick();
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [status, timerDuration, feedback, submitting, session?.step]);

  const answer = useCallback(
    async (value) => {
      if (busy.current || !session?.question || feedback) return;
      if (typeof value !== "string" || !value.trim()) return;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      busy.current = true;
      setSubmitting(true);
      setActionError("");
      try {
        const r = await api(`/quiz-sessions/${session.id}/answer`, {
          method: "POST",
          body: {
            step: session.step,
            answer: value,
            requestId: crypto.randomUUID(),
          },
        });
        setLastAnswer(value);
        setFeedback(r);
        if (r.correct) quizSound.playCorrect();
        else quizSound.playWrong();
        setSession((s) =>
          s
            ? {
                ...s,
                solved: r.solved,
                total: r.total,
                points: r.points ?? s.points,
                streak: r.streak ?? 0,
                maxStreak: r.maxStreak ?? s.maxStreak,
              }
            : s,
        );
      } catch (e) {
        setActionError(e.message || "Jawaban belum terkirim. Coba lagi.");
      } finally {
        busy.current = false;
        setSubmitting(false);
      }
    },
    [session, feedback],
  );

  const advance = useCallback(async () => {
    if (!session?.id || busy.current) return;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    busy.current = true;
    setSubmitting(true);
    setActionError("");
    try {
      const r = await api(`/quiz-sessions/${session.id}`);
      applySessionPayload(r);
      if (r.completed) quizSound.playVictory();
    } catch (e) {
      setActionError(e.message || "Belum bisa memuat soal berikutnya.");
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }, [session?.id, applySessionPayload]);

  const triggerPowerup = useCallback(
    async (type) => {
      if (busy.current || !session?.id || feedback || !powerups?.[type]) return;
      busy.current = true;
      setActionError("");
      try {
        const r = await api(`/quiz-sessions/${session.id}/powerup`, {
          method: "POST",
          body: { type },
        });
        quizSound.playPowerup();
        if (r.powerups) setPowerups(r.powerups);
        if (type === "fifty" && Array.isArray(r.eliminatedOptions)) {
          setEliminated(r.eliminatedOptions);
        }
        if (type === "freeze" && Number(r.bonusSeconds) > 0) {
          const bonus = Number(r.bonusSeconds);
          setTimeLeft((prev) => {
            const next = prev + bonus;
            setTimerMax((m) => Math.max(m, next));
            return next;
          });
        }
      } catch (e) {
        setActionError(e.message || "Power-up belum bisa digunakan.");
      } finally {
        busy.current = false;
      }
    },
    [session?.id, feedback, powerups],
  );

  // Keyboard shortcuts: 1-4 to pick answer, Enter/Space to advance after feedback
  useEffect(() => {
    if (status !== "playing") return;
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (feedback) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          advance();
        }
        return;
      }
      const opts = Array.isArray(session?.question?.options)
        ? session.question.options
        : [];
      if (!opts.length) return;
      const idx = Number(e.key) - 1;
      if (
        Number.isInteger(idx) &&
        idx >= 0 &&
        idx < opts.length &&
        !eliminated.includes(opts[idx])
      ) {
        e.preventDefault();
        answer(opts[idx]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    status,
    feedback,
    session?.question?.options,
    eliminated,
    answer,
    advance,
  ]);

  if (status === "loading" || status === "starting")
    return (
      <div className="app-loading">
        <Brand />
        <Spinner
          label={
            status === "loading"
              ? "Memuat bank soal quiz…"
              : "Menyiapkan sesi quiz…"
          }
        />
      </div>
    );

  if (status === "error") {
    if (startError?.code === "PERSONALIZED_EMPTY")
      return (
        <div className="app-loading">
          <Brand />
          <div className="quiz-empty" role="alert">
            <span className="eyebrow">KURIKULUM 4</span>
            <h1>Belum ada soal personalized</h1>
            <p className="muted-note">
              Guru belum menambahkan soal Kurikulum 4 untukmu. Kembali ke
              Padepokan dan cek lagi nanti.
            </p>
            <button
              className="btn primary"
              type="button"
              onClick={() => onExit?.()}
            >
              Kembali
            </button>
          </div>
        </div>
      );
    if (startError?.code === "BANK_INSUFFICIENT")
      return (
        <div className="app-loading">
          <Brand />
          <div className="quiz-empty" role="alert">
            <span className="eyebrow">BELUM BISA MULAI</span>
            <h1>Bank soal belum cukup</h1>
            <p className="muted-note">
              Bank soal minimal berisi 10 soal untuk memulai sesi quiz. Hubungi
              admin atau impor bank soal terlebih dahulu.
            </p>
            <button
              className="btn primary"
              type="button"
              onClick={() => onExit?.()}
            >
              Kembali
            </button>
          </div>
        </div>
      );
    return (
      <div className="app-loading">
        <Brand />
        <ErrorBox error={startError} retry={loadSummary} />
        <button
          className="btn secondary"
          type="button"
          onClick={() => onExit?.()}
        >
          Kembali
        </button>
      </div>
    );
  }

  if (status === "lobby") {
    const bySubject = summary?.bySubject ?? {};
    const totalQuestions = summary?.totalQuestions ?? 0;
    const availableForSubject =
      subject === "personalized"
        ? (summary?.personalizedCount ?? 0)
        : subject === "all"
          ? totalQuestions
          : (bySubject[subject] ?? 0);
    const effectiveCount =
      subject === "personalized"
        ? Math.min(20, availableForSubject)
        : Math.max(10, Math.min(20, count, availableForSubject || 10));
    const active = summary?.activeSession ?? null;

    return (
      <div className="qs-shell">
        <header className="qs-top">
          <Brand />
          <div className="qs-top-right">
            <button
              type="button"
              className="qs-mute-btn"
              onClick={toggleMute}
              aria-label={muted ? "Aktifkan efek suara" : "Matikan efek suara"}
              title={muted ? "Suara mati" : "Suara aktif"}
            >
              {muted ? "🔇" : "🔊"}
            </button>
            <button
              className="btn secondary small"
              type="button"
              onClick={() => onExit?.()}
            >
              <Icon name="close" size={16} /> Kembali
            </button>
          </div>
        </header>

        <main className="qs-lobby">
          <section className="qs-hero">
            <div className="qs-hero-text">
              <span className="eyebrow">KUIS INTERAKTIF · BANK SOAL ITP</span>
              <h1>Belajar soal lebih seru lewat kuis cepat!</h1>
              <p>
                Setiap sesi berisi 10–20 soal acak dari bank soal OSEE dengan
                poin streak, power-up 50:50 &amp; +10 detik, serta pembahasan
                lengkap.
              </p>
            </div>
            <div className="qs-hero-badge">
              <strong>{totalQuestions.toLocaleString("id-ID")}</strong>
              <span>Soal siap pakai</span>
            </div>
          </section>

          {active && (
            <section className="qs-resume-card" aria-label="Sesi aktif">
              <div>
                <span className="eyebrow">SESI BELUM SELESAI</span>
                <h2>
                  Lanjutkan kuis {SUBJECT_NAME[active.subject] || "Campuran"}
                </h2>
                <p>
                  Progres {active.solved}/{active.total} tuntas ·{" "}
                  {active.points} poin · streak {active.streak}x
                </p>
              </div>
              <div className="qs-resume-actions">
                <button
                  type="button"
                  className="btn primary small"
                  onClick={() => resumeActive(active.id)}
                >
                  Lanjutkan Kuis
                </button>
                <button
                  type="button"
                  className="btn secondary small"
                  onClick={() => discardActive(active.id)}
                >
                  Hapus Sesi
                </button>
              </div>
            </section>
          )}

          {actionError && (
            <div className="inline-error" role="alert">
              {actionError}
            </div>
          )}

          <section className="qs-card">
            <div>
              <span className="qs-section-label">1. Pilih Materi</span>
              <div className="qs-subject-grid">
                {SUBJECTS.map((s) => {
                  const avail =
                    s.id === "all"
                      ? totalQuestions
                      : s.id === "personalized"
                        ? (summary?.personalizedCount ?? 0)
                        : (bySubject[s.id] ?? 0);
                  const disabled =
                    s.id === "personalized" ? avail < 1 : avail < 10;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={
                        subject === s.id
                          ? "qs-subject-card selected"
                          : "qs-subject-card"
                      }
                      aria-pressed={subject === s.id}
                      disabled={disabled}
                      onClick={() => setSubject(s.id)}
                    >
                      <span className="qs-subject-head">
                        <strong>{s.label}</strong>
                        <span className="qs-subject-count">
                          {avail.toLocaleString("id-ID")} soal
                        </span>
                      </span>
                      <small>{s.desc}</small>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="qs-config-row">
              <div>
                <span className="qs-section-label">2. Jumlah Soal (10–20)</span>
                <div className="qs-pill-group">
                  {COUNT_OPTIONS.map((n) => {
                    const disabled =
                      subject === "personalized" || availableForSubject < n;
                    return (
                      <button
                        key={n}
                        type="button"
                        className={
                          effectiveCount === n
                            ? "qs-pill-btn active"
                            : "qs-pill-btn"
                        }
                        aria-pressed={effectiveCount === n}
                        disabled={disabled}
                        onClick={() => setCount(n)}
                      >
                        {n} Soal
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="qs-section-label">3. Timer per Soal</span>
                <div className="qs-pill-group">
                  {TIMER_OPTIONS.map((t) => (
                    <button
                      key={t.seconds}
                      type="button"
                      className={
                        timerDuration === t.seconds
                          ? "qs-pill-btn active"
                          : "qs-pill-btn"
                      }
                      aria-pressed={timerDuration === t.seconds}
                      onClick={() => setTimerDuration(t.seconds)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="qs-start-bar">
              <p className="qs-start-hint">
                Soal yang dijawab salah akan otomatis diulang di akhir sesi agar
                benar-benar paham.
              </p>
              <button
                type="button"
                className="btn primary"
                disabled={
                  subject === "personalized"
                    ? availableForSubject < 1
                    : availableForSubject < 10
                }
                onClick={startNew}
              >
                {subject === "personalized"
                  ? `MULAI KURIKULUM 4 (${effectiveCount} SOAL)`
                  : `MULAI KUIS (${effectiveCount} SOAL)`}
              </button>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (!session)
    return (
      <div className="app-loading">
        <Brand />
        <Spinner label="Menyiapkan quiz…" />
      </div>
    );

  if (status === "done") {
    const result = session.result ?? feedback?.result;
    const firstAcc = result?.firstTryAccuracy ?? result?.accuracy ?? 0;
    const headline =
      firstAcc >= 90
        ? "Luar biasa! Kamu menguasai sesi ini!"
        : firstAcc >= 70
          ? "Kerja bagus! Terus pertahankan ritmemu."
          : "Sesi tuntas! Cek pembahasan untuk makin paham.";

    return (
      <div className="qs-shell">
        <header className="qs-top">
          <Brand />
          <button
            className="btn secondary small"
            type="button"
            onClick={() => onExit?.()}
          >
            <Icon name="close" size={16} /> Tutup
          </button>
        </header>
        <main className="qs-done">
          <section className="qs-done-hero">
            <CharacterAvatar
              avatarId={user?.avatarId || "kura-kura"}
              size={76}
              label={user?.name ? `Avatar ${user.name}` : undefined}
            />
            <span className="eyebrow">KUIS SELESAI</span>
            <h1>{headline}</h1>
            <p className="muted-note" style={{ margin: 0 }}>
              {SUBJECT_NAME[session.subject] || "Semua Materi"} ·{" "}
              {result?.total ?? session.total} soal tuntas
            </p>
          </section>

          <section className="qs-done-stats" aria-label="Ringkasan hasil kuis">
            <div className="qs-stat-box">
              <strong>
                {(result?.points ?? session.points).toLocaleString("id-ID")}
              </strong>
              <span>Total Poin</span>
            </div>
            <div className="qs-stat-box">
              <strong>
                {result?.score ?? session.solved}/
                {result?.total ?? session.total}
              </strong>
              <span>Soal Tuntas</span>
            </div>
            <div className="qs-stat-box">
              <strong>{firstAcc}%</strong>
              <span>Akurasi Awal</span>
            </div>
            <div className="qs-stat-box">
              <strong>{result?.maxStreak ?? session.maxStreak}x</strong>
              <span>Streak Terbaik</span>
            </div>
          </section>

          <div className="qs-done-actions">
            <button className="btn primary" type="button" onClick={loadSummary}>
              Main Kuis Lagi
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => onExit?.()}
            >
              Selesai
            </button>
          </div>

          {result?.review?.length > 0 && (
            <section>
              <span className="qs-section-label">Pembahasan Soal</span>
              <ol className="qs-review-list">
                {result.review.map((r, i) => (
                  <li
                    key={r.id ?? i}
                    className={`qs-review-item ${r.correct ? "ok" : "bad"}`}
                  >
                    <span className="qs-review-mark">
                      {r.correct ? "✓" : "↻"}
                    </span>
                    <div className="qs-review-body">
                      <strong>
                        Soal {i + 1}
                        {r.subject
                          ? ` · ${SUBJECT_NAME[r.subject] || r.subject}`
                          : ""}
                      </strong>
                      {r.prompt && <p>{r.prompt}</p>}
                      <p>
                        <strong>Kunci:</strong> {r.correctAnswer}
                      </p>
                      {r.explanation && (
                        <p className="muted-note" style={{ margin: "4px 0 0" }}>
                          {r.explanation}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </main>
      </div>
    );
  }

  const q = session.question;
  const options = Array.isArray(q?.options) ? q.options : [];
  const revealed = Boolean(feedback);
  const locked = submitting || revealed || Boolean(actionError);
  const timerPct =
    timerDuration > 0 && timerMax > 0
      ? Math.max(0, Math.min(100, (timeLeft / timerMax) * 100))
      : 100;
  const timerTone = timeLeft <= 5 ? "danger" : timeLeft <= 10 ? "warn" : "ok";
  const canUseFifty =
    !locked &&
    Boolean(powerups?.fifty) &&
    options.length >= 3 &&
    eliminated.length === 0;
  const canUseFreeze =
    !locked && Boolean(powerups?.freeze) && timerDuration > 0;

  return (
    <div className="qs-shell">
      <header className="qs-top">
        <Brand />
        <div className="qs-hud">
          <span className="qs-pill-stat points" aria-label="Skor poin">
            ⭐ {(session.points ?? 0).toLocaleString("id-ID")}
          </span>
          <span
            className={`qs-pill-stat streak ${(session.streak ?? 0) >= 2 ? "hot" : ""}`}
            aria-label="Streak jawaban benar"
          >
            🔥 {session.streak ?? 0}x
          </span>
          <span className="qs-pill-stat">
            {session.solved}/{session.total} tuntas
          </span>
          <button
            type="button"
            className="qs-mute-btn"
            onClick={toggleMute}
            aria-label={muted ? "Aktifkan efek suara" : "Matikan efek suara"}
            title={muted ? "Suara mati" : "Suara aktif"}
          >
            {muted ? "🔇" : "🔊"}
          </button>
          <button
            className="btn secondary small"
            type="button"
            onClick={() => onExit?.()}
          >
            <Icon name="close" size={16} /> Keluar
          </button>
        </div>
      </header>

      <main className="qs-arena">
        <div className="qs-bars">
          <div
            className="meter quiz-session-meter"
            style={{ margin: 0 }}
            role="progressbar"
            aria-label="Progres jawaban benar"
            aria-valuemin={0}
            aria-valuemax={session.total}
            aria-valuenow={session.solved}
          >
            <span
              style={{
                width: `${
                  session.total ? (session.solved / session.total) * 100 : 0
                }%`,
              }}
            />
          </div>

          {timerDuration > 0 && (
            <div className="qs-timer-row">
              <div className="qs-timer-track" aria-hidden="true">
                <div
                  className={`qs-timer-fill ${timerTone}`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>
              <span className={`qs-timer-text ${timerTone}`}>
                {timeLeft} dtk
              </span>
            </div>
          )}

          {timerDuration > 0 && timeLeft === 0 && !revealed && (
            <p className="qs-timeup-note" role="status">
              Waktu habis! Tetap pilih jawabanmu untuk lanjut ke soal
              berikutnya.
            </p>
          )}
        </div>

        <section className="qs-question-card">
          <div className="qs-question-meta">
            <div className="qs-badges">
              {q?.subject && (
                <span className="qs-subject-pill">
                  {SUBJECT_NAME[q.subject] || q.subject}
                </span>
              )}
              {q?.kind && (
                <span className="quiz-kind">
                  {KIND_LABEL[q.kind] || q.kind}
                </span>
              )}
              <span className="qs-step-label">Soal #{session.step + 1}</span>
            </div>
            {!q?.audioUrl && (q?.source || q?.prompt) && (
              <button
                type="button"
                className="qs-speak-btn"
                onClick={() => quizSound.speak(q.source || q.prompt)}
              >
                🔊 Bacakan
              </button>
            )}
          </div>

          {q?.audioUrl && (
            <SafeAudio
              className="quiz-audio"
              src={q.audioUrl}
              title="Audio soal"
            />
          )}

          {typeof q?.source === "string" && q.source && (
            <p className="qs-source-box">{q.source}</p>
          )}

          <p className="qs-prompt">{q?.prompt}</p>
        </section>

        {!revealed && (options.length >= 3 || timerDuration > 0) && (
          <div className="qs-powerups" aria-label="Power-up sesi">
            {options.length >= 3 && (
              <button
                type="button"
                className="qs-powerup-btn"
                disabled={!canUseFifty}
                onClick={() => triggerPowerup("fifty")}
              >
                ✂️ 50:50 {powerups?.fifty ? "(1x)" : "(Terpakai)"}
              </button>
            )}
            {timerDuration > 0 && (
              <button
                type="button"
                className="qs-powerup-btn"
                disabled={!canUseFreeze}
                onClick={() => triggerPowerup("freeze")}
              >
                ❄️ +10 Detik {powerups?.freeze ? "(1x)" : "(Terpakai)"}
              </button>
            )}
          </div>
        )}

        {actionError && (
          <div className="inline-error quiz-inline-error" role="alert">
            {actionError}
            <button type="button" onClick={advance} disabled={submitting}>
              Muat ulang sesi
            </button>
          </div>
        )}

        {options.length > 0 ? (
          <div className="qs-options-grid">
            {options.map((opt, i) => {
              const isEliminated = !revealed && eliminated.includes(opt);
              const isCorrect = revealed && opt === feedback.correctAnswer;
              const isChosen = revealed && lastAnswer === opt;
              const isWrong = revealed && !feedback.correct && isChosen;
              const colorClass = OPTION_COLORS[i % OPTION_COLORS.length];
              return (
                <button
                  key={`${opt}-${i}`}
                  type="button"
                  className={`qs-option ${colorClass} ${
                    isEliminated ? "eliminated" : ""
                  } ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""} ${
                    revealed && !isCorrect && !isWrong ? "dim" : ""
                  }`}
                  disabled={locked || isEliminated}
                  onClick={() => answer(opt)}
                >
                  <span className="qs-option-badge" aria-hidden="true">
                    {LETTER[i] || i + 1}
                  </span>
                  <span className="qs-option-text">{opt}</span>
                  {i < 4 && !revealed && !isEliminated && (
                    <kbd className="qs-option-key" aria-hidden="true">
                      {i + 1}
                    </kbd>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <form
            className="quiz-text-answer"
            onSubmit={(e) => {
              e.preventDefault();
              answer(textAnswer.trim());
            }}
          >
            {q?.completion?.prefix && (
              <p className="quiz-hint">
                Petunjuk: diawali “<strong>{q.completion.prefix}</strong>” ·{" "}
                {q.completion.missingLetters} huruf lagi.
              </p>
            )}
            <input
              value={textAnswer}
              onChange={(e) => setTextAnswer(e.target.value)}
              placeholder="Tulis jawabanmu…"
              maxLength={200}
              disabled={locked}
              aria-label="Jawabanmu"
            />
            <button
              className="btn primary"
              type="submit"
              disabled={locked || !textAnswer.trim()}
            >
              KIRIM JAWABAN
            </button>
          </form>
        )}

        {feedback && (
          <div
            className={`qs-feedback ${feedback.correct ? "ok" : "bad"}`}
            role="status"
          >
            <div className="qs-feedback-head">
              <strong>
                {feedback.correct
                  ? "Benar! Mantap!"
                  : "Belum tepat — soal ini akan diulang lagi."}
              </strong>
              {feedback.correct && (feedback.pointsEarned ?? 0) > 0 && (
                <span className="qs-points-pop">
                  +{feedback.pointsEarned} poin
                </span>
              )}
            </div>
            {!feedback.correct && feedback.correctAnswer && (
              <p className="quiz-feedback-key" style={{ margin: 0 }}>
                Kunci: <strong>{feedback.correctAnswer}</strong>
              </p>
            )}
            {feedback.explanation && (
              <p className="muted-note" style={{ margin: 0 }}>
                {feedback.explanation}
              </p>
            )}
            <div className="qs-feedback-foot">
              <button
                className="btn primary"
                type="button"
                onClick={advance}
                disabled={submitting}
              >
                {submitting
                  ? "MEMUAT…"
                  : feedback.completed
                    ? "Lihat hasil"
                    : "Soal berikutnya"}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
