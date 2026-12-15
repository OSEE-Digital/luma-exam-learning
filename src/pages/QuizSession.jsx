import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Brand, Icon, Spinner, ErrorBox } from "../components/UI";
import "../program.css";
import "../features.css";

const LETTER = ["A", "B", "C", "D", "E", "F"];
const KIND_LABEL = {
  choice: "Pilihan ganda",
  evidence: "Bukti teks",
  word: "Melengkapi kata",
  text: "Isian singkat",
  arrange: "Menyusun kalimat",
};

export default function QuizSession({ onExit }) {
  const [status, setStatus] = useState("starting"),
    [session, setSession] = useState(null),
    [feedback, setFeedback] = useState(null),
    [lastAnswer, setLastAnswer] = useState(null),
    [textAnswer, setTextAnswer] = useState(""),
    [startError, setStartError] = useState(null),
    [actionError, setActionError] = useState(""),
    [submitting, setSubmitting] = useState(false);
  const busy = useRef(false),
    startedRef = useRef(false);

  const start = useCallback(async () => {
    setStatus("starting");
    setStartError(null);
    setActionError("");
    setFeedback(null);
    setLastAnswer(null);
    setTextAnswer("");
    busy.current = false;
    try {
      const r = await api("/quiz-sessions", { method: "POST", body: {} });
      setSession({
        id: r.id,
        total: r.total,
        step: 0,
        solved: 0,
        mistakes: 0,
        completed: false,
        result: null,
        question: r.question,
      });
      setStatus("playing");
    } catch (e) {
      setStartError(e);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    start();
  }, [start]);

  async function answer(value) {
    if (busy.current || !session?.question || feedback) return;
    if (typeof value !== "string" || !value.trim()) return;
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
      setSession((s) => (s ? { ...s, solved: r.solved, total: r.total } : s));
    } catch (e) {
      setActionError(e.message || "Jawaban belum terkirim. Coba lagi.");
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  async function advance() {
    if (!session?.id || busy.current) return;
    busy.current = true;
    setSubmitting(true);
    setActionError("");
    try {
      const r = await api(`/quiz-sessions/${session.id}`);
      setSession(r);
      setFeedback(null);
      setLastAnswer(null);
      setTextAnswer("");
      if (r.completed) setStatus("done");
    } catch (e) {
      setActionError(e.message || "Belum bisa memuat soal berikutnya.");
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  if (status === "starting")
    return (
      <div className="app-loading">
        <Brand />
        <Spinner label="Menyiapkan quiz…" />
      </div>
    );

  if (status === "error") {
    if (startError?.code === "BANK_INSUFFICIENT")
      return (
        <div className="app-loading">
          <Brand />
          <div className="quiz-empty" role="alert">
            <span className="eyebrow">BELUM BISA MULAI</span>
            <h1>Bank soal belum cukup</h1>
            <p className="muted-note">
              Bank soal belum cukup untuk memulai sesi. Tambahkan soal dulu,
              lalu coba lagi.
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
        <ErrorBox error={startError} retry={start} />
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

  if (!session)
    return (
      <div className="app-loading">
        <Brand />
        <Spinner label="Menyiapkan quiz…" />
      </div>
    );

  if (status === "done") {
    const result = session.result ?? feedback?.result;
    return (
      <div className="quiz-shell">
        <header className="quiz-top">
          <Brand />
          <button
            className="btn secondary small"
            type="button"
            onClick={() => onExit?.()}
          >
            <Icon name="close" size={16} /> Tutup
          </button>
        </header>
        <div className="quiz-done">
          <span className="eyebrow">SELESAI</span>
          <h1>Hasil quiz</h1>
          <p className="quiz-score">
            Skor <strong>{result?.score ?? session.solved}</strong> /{" "}
            {result?.total ?? session.total}
            {" · "}Akurasi <strong>{result?.accuracy ?? 0}%</strong>
          </p>
          {result?.review?.length > 0 && (
            <ol className="quiz-review">
              {result.review.map((r, i) => (
                <li key={r.id ?? i} className={r.correct ? "ok" : "bad"}>
                  <span>{r.correct ? "✓" : "✗"}</span>
                  <div>
                    <strong>Soal {i + 1}</strong>
                    <p>Kunci: {r.correctAnswer}</p>
                    {r.explanation && (
                      <p className="muted-note">{r.explanation}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
          <button
            className="btn primary"
            type="button"
            onClick={() => onExit?.()}
          >
            Selesai
          </button>
        </div>
      </div>
    );
  }

  const q = session.question;
  const options = Array.isArray(q?.options) ? q.options : [];
  const revealed = Boolean(feedback);
  const locked = submitting || revealed || Boolean(actionError);

  return (
    <div className="quiz-shell">
      <header className="quiz-top">
        <Brand />
        <div className="quiz-progress">
          <span className="quiz-session-count">
            {session.solved}/{session.total} benar
          </span>
          <button
            className="btn secondary small"
            type="button"
            onClick={() => onExit?.()}
          >
            <Icon name="close" size={16} /> Keluar
          </button>
        </div>
      </header>

      <main className="quiz-main">
        <div
          className="meter quiz-session-meter"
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

        <div className="quiz-session-head">
          {q?.kind && (
            <span className="quiz-kind">{KIND_LABEL[q.kind] || q.kind}</span>
          )}
        </div>

        {q?.audioUrl && (
          <audio
            className="quiz-audio"
            controls
            preload="none"
            src={q.audioUrl}
          />
        )}

        <p className="quiz-prompt">{q?.prompt}</p>
        {typeof q?.source === "string" && q.source && (
          <p className="quiz-source">{q.source}</p>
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
          <div className="quiz-options">
            {options.map((opt, i) => {
              const isCorrect = revealed && opt === feedback.correctAnswer;
              const isChosen = revealed && lastAnswer === opt;
              const isWrong = revealed && !feedback.correct && isChosen;
              return (
                <button
                  key={`${opt}-${i}`}
                  type="button"
                  className={`quiz-option ${isCorrect ? "correct" : ""} ${
                    isWrong ? "wrong" : ""
                  } ${revealed && !isCorrect && !isWrong ? "dim" : ""}`}
                  disabled={locked}
                  onClick={() => answer(opt)}
                >
                  <span className="quiz-letter">{LETTER[i] || i + 1}</span>
                  {opt}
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
            className={`quiz-feedback ${feedback.correct ? "ok" : "bad"}`}
            role="status"
          >
            <strong>{feedback.correct ? "Benar!" : "Belum tepat."}</strong>
            {!feedback.correct && feedback.correctAnswer && (
              <p className="quiz-feedback-key">
                Kunci: <strong>{feedback.correctAnswer}</strong>
              </p>
            )}
            {feedback.explanation && (
              <p className="muted-note">{feedback.explanation}</p>
            )}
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
        )}
      </main>
    </div>
  );
}
