import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Brand, Icon, Spinner, ErrorBox } from "../components/UI";
import "../program.css";

const LETTER = ["A", "B", "C", "D", "E", "F"];

export default function Quiz({ quizId, onExit, onFinished }) {
  const [state, setState] = useState("loading"),
    [attempt, setAttempt] = useState(null),
    [error, setError] = useState(null),
    [feedback, setFeedback] = useState(null),
    [submitting, setSubmitting] = useState(false),
    [remaining, setRemaining] = useState(null);
  const busy = useRef(false);

  const start = useCallback(async () => {
    setState("loading");
    try {
      setAttempt(
        await api(`/quizzes/${quizId}/start`, { method: "POST", body: {} }),
      );
      setState("ready");
    } catch (e) {
      setError(e);
      setState("error");
    }
  }, [quizId]);
  useEffect(() => {
    start();
  }, [start]);

  useEffect(() => {
    if (!attempt?.deadline || attempt.completed) return;
    const tick = () => {
      const left = Math.max(
        0,
        Math.round((attempt.deadline - Date.now()) / 1000),
      );
      setRemaining(left);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [attempt?.deadline, attempt?.completed]);

  const answer = async (value) => {
    if (busy.current || !attempt?.question) return;
    busy.current = true;
    setSubmitting(true);
    try {
      const r = await api(`/quiz-attempts/${attempt.id}/answer`, {
        method: "POST",
        body: {
          step: attempt.step,
          answer: value,
          requestId: crypto.randomUUID(),
        },
      });
      setFeedback(r);
    } catch (e) {
      setError(e);
      setState("error");
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  const next = async () => {
    try {
      const r = await api(`/quiz-attempts/${attempt.id}`);
      setAttempt(r);
      setFeedback(null);
      if (r.completed) {
        setState("done");
        onFinished?.();
      }
    } catch (e) {
      setError(e);
      setState("error");
    }
  };

  if (state === "loading")
    return (
      <div className="app-loading">
        <Brand />
        <Spinner label="Menyiapkan quiz…" />
      </div>
    );
  if (state === "error")
    return (
      <div className="app-loading">
        <Brand />
        <ErrorBox error={error} retry={start} />
        <button className="btn secondary" onClick={onExit}>
          Kembali
        </button>
      </div>
    );

  const result = feedback?.result ?? attempt?.result;
  if (state === "done" || attempt?.completed) {
    return (
      <div className="quiz-shell">
        <header className="quiz-top">
          <Brand />
          <button className="btn secondary small" onClick={onExit}>
            <Icon name="back" size={16} /> Roadmap
          </button>
        </header>
        <div className="quiz-done">
          <span className="eyebrow">SELESAI</span>
          <h1>{result?.title ?? "Quiz selesai"}</h1>
          <p className="quiz-score">
            Skor <strong>{result?.score ?? 0}</strong> /{" "}
            {result?.total ?? attempt?.total}
            {" · "}Akurasi {result?.accuracy ?? 0}%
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
          <button className="btn primary" onClick={onExit}>
            Selesai
          </button>
        </div>
      </div>
    );
  }

  const q = attempt?.question;
  return (
    <div className="quiz-shell">
      <header className="quiz-top">
        <Brand />
        <div className="quiz-progress">
          <span>
            {attempt.solved}/{`${attempt.total}`} benar
          </span>
          {remaining != null && (
            <span className={`quiz-timer ${remaining <= 10 ? "low" : ""}`}>
              <Icon name="flag" size={15} /> {remaining}s
            </span>
          )}
        </div>
      </header>
      <main className="quiz-main">
        <h2>{attempt.title}</h2>
        {q && (
          <>
            <p className="quiz-prompt">{q.prompt}</p>
            <div className="quiz-options">
              {q.options.map((opt, i) => {
                const revealed = Boolean(feedback);
                const isCorrect = revealed && opt === feedback.correctAnswer;
                const isWrong = revealed && !feedback.correct && opt;
                return (
                  <button
                    key={opt + i}
                    className={`quiz-option ${isCorrect ? "correct" : ""} ${isWrong && !isCorrect ? "dim" : ""}`}
                    disabled={submitting || revealed}
                    onClick={() => answer(opt)}
                  >
                    <span className="quiz-letter">{LETTER[i]}</span>
                    {opt}
                  </button>
                );
              })}
            </div>
          </>
        )}
        {feedback && (
          <div className={`quiz-feedback ${feedback.correct ? "ok" : "bad"}`}>
            <strong>{feedback.correct ? "Benar!" : "Belum tepat."}</strong>
            {!feedback.correct && <span> Kunci: {feedback.correctAnswer}</span>}
            {feedback.explanation && (
              <p className="muted-note">{feedback.explanation}</p>
            )}
            <button className="btn primary" onClick={next}>
              {feedback.completed ? "Lihat hasil" : "Soal berikutnya"}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
